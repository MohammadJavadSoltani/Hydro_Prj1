import assert from 'node:assert/strict';
import test from 'node:test';
import { SOIL_PRESETS, solveGreenAmptCumulative, solveInfiltrationModels } from './infiltration.ts';
import { DEFAULT_SCS_CONFIG, adjustCurveNumberForAmc, solveScsConvolution } from './scsConvolution.ts';
import {
  DEFAULT_MUSKINGUM_CONFIG,
  MUSKINGUM_CALIBRATION_PRESETS,
  calibrateMuskingumReach,
  solveMuskingumRouting,
} from './routing.ts';
import { DEFAULT_CHANNEL_CONFIG, computeSectionGeometry, solveOpenChannelHydraulics } from './hydraulics.ts';
import { UNIT_HYDROGRAPH_PRESETS, solveUnitHydrograph } from './unitHydrograph.ts';

test('Green-Ampt Newton-Raphson solver satisfies implicit residual F - M ln(1 + F/M) = K*t', () => {
  const K = 10.9;
  const psiDeltaTheta = 110.1 * (0.412 - 0.18);
  const t = 2.5;
  const F = solveGreenAmptCumulative(t, K, psiDeltaTheta);
  const residual = F - psiDeltaTheta * Math.log(1 + F / psiDeltaTheta) - K * t;
  assert.ok(Math.abs(residual) < 1e-6, `Expected residual < 1e-6, got ${residual}`);
});

test('Infiltration models compute exact Horton integral, Philip two-term, and Green-Ampt ponding', () => {
  const preset = SOIL_PRESETS[1]; // Silt Loam
  const res = solveInfiltrationModels({
    durationHours: 4,
    timeStepHours: 0.25,
    stormIntensity: 24,
    f0: preset.f0,
    fc: preset.fc,
    k: preset.k,
    K: preset.K,
    psi: preset.psi,
    thetaS: preset.thetaS,
    thetaI: preset.thetaI,
    sorptivity: preset.sorptivity,
    transmissivityA: preset.transmissivityA,
  });

  // Check Horton analytical cumulative at t = 4h
  const expectedHortonCum = preset.fc * 4 + ((preset.f0 - preset.fc) / preset.k) * (1 - Math.exp(-preset.k * 4));
  assert.ok(Math.abs(res.hortonTotalInfilMm - expectedHortonCum) < 1e-5);

  // Check Philip analytical cumulative at t = 4h: S*sqrt(4) + A*4
  const expectedPhilipCum = preset.sorptivity * 2 + preset.transmissivityA * 4;
  assert.ok(Math.abs(res.philipTotalInfilMm - expectedPhilipCum) < 1e-5);

  // Ponding occurs when i > K (24 > 6.5)
  assert.ok(res.greenAmptPondingTimeHours !== null && res.greenAmptPondingTimeHours > 0);
  assert.ok(res.greenAmptExcessMm > 0);
});

test('SCS-CN adjusts AMC I < AMC II < AMC III and conserves excess rainfall volume in discrete convolution', () => {
  const cnII = 75;
  const cnI = adjustCurveNumberForAmc(cnII, 'I');
  const cnIII = adjustCurveNumberForAmc(cnII, 'III');
  assert.ok(cnI < cnII && cnII < cnIII, `Expected AMC ordering: ${cnI} < ${cnII} < ${cnIII}`);

  const res = solveScsConvolution(DEFAULT_SCS_CONFIG);
  assert.ok(res.totalRunoffDepthMm > 0 && res.totalRunoffDepthMm < res.totalRainfallMm);

  // Verify discrete convolution conserves total direct runoff volume:
  // Sum(Q_n * dt * 3600) should match A(km²) * 1e6 * (totalRunoffDepthMm / 1000)
  const dtSec = DEFAULT_SCS_CONFIG.timeStepHours * 3600;
  const hydrographVolumeM3 = res.steps.reduce((acc, s) => acc + s.totalDirectRunoffCms * dtSec, 0);
  const expectedVolumeM3 = DEFAULT_SCS_CONFIG.watershedAreaKm2 * 1e6 * (res.totalRunoffDepthMm / 1000);
  const relError = Math.abs(hydrographVolumeM3 - expectedVolumeM3) / expectedVolumeM3;
  assert.ok(relError < 1e-4, `Expected volume conservation within 0.01%, got ${(relError * 100).toFixed(4)}%`);
});

test('Muskingum routing coefficients sum to 1, satisfy stability window, and attenuate/lag peak flow', () => {
  const res = solveMuskingumRouting(DEFAULT_MUSKINGUM_CONFIG);
  assert.ok(Math.abs(res.coefficientSum - 1.0) < 1e-9);
  assert.equal(res.isStable, true);
  assert.ok(res.peakOutflow < res.peakInflow, 'Outflow peak must attenuate below inflow peak');
  assert.ok(res.peakOutflowTimeHours > res.peakInflowTimeHours, 'Outflow peak must lag inflow peak');

  // Verify unstable detection when dt < 2KX
  const unstable = solveMuskingumRouting({
    ...DEFAULT_MUSKINGUM_CONFIG,
    kHours: 20,
    xWeight: 0.35,
    timeStepHours: 2, // 2*K*X = 14 > 2
  });
  assert.equal(unstable.isStable, false);
  assert.ok(unstable.c0 < 0);
});

test('Open-channel hydraulics satisfies Manning equation at y_n, Fr=1 at y_c, and Belanger hydraulic jump', () => {
  const res = solveOpenChannelHydraulics(DEFAULT_CHANNEL_CONFIG);
  const { normalGeom, normalDepthM, criticalDepthM } = res;

  // Check Manning discharge back-calculation at y_n matches Q
  const qCheck =
    (1 / DEFAULT_CHANNEL_CONFIG.manningN) *
    normalGeom.areaM2 *
    Math.pow(normalGeom.hydraulicRadiusM, 2 / 3) *
    Math.sqrt(DEFAULT_CHANNEL_CONFIG.bedSlope);
  assert.ok(Math.abs(qCheck - DEFAULT_CHANNEL_CONFIG.dischargeCms) < 1e-4);

  // Check Froude number at critical depth equals 1.0
  const critGeom = computeSectionGeometry(criticalDepthM, DEFAULT_CHANNEL_CONFIG);
  const vCrit = DEFAULT_CHANNEL_CONFIG.dischargeCms / critGeom.areaM2;
  const frCrit = vCrit / Math.sqrt(9.80665 * critGeom.hydraulicDepthM);
  assert.ok(Math.abs(frCrit - 1.0) < 1e-4, `Expected Fr(y_c)=1, got ${frCrit}`);
  assert.ok(normalDepthM > 0 && criticalDepthM > 0);

  // Steep rectangular channel produces supercritical flow and a valid Belanger hydraulic jump
  const steepRes = solveOpenChannelHydraulics({
    shape: 'rectangular',
    dischargeCms: 24,
    bottomWidthM: 3,
    sideSlopeZ: 0,
    diameterM: 2,
    manningN: 0.013,
    bedSlope: 0.025,
  });
  assert.equal(steepRes.flowRegime, 'Supercritical');
  assert.ok(steepRes.froudeNumber > 1.05);
  assert.ok(steepRes.sequentDepthM !== null && steepRes.sequentDepthM > steepRes.normalDepthM);
  assert.ok(steepRes.jumpEnergyLossM !== null && steepRes.jumpEnergyLossM > 0);

  // Circular pipe solver works cleanly
  const circRes = solveOpenChannelHydraulics({
    shape: 'circular',
    dischargeCms: 3.2,
    bottomWidthM: 2,
    sideSlopeZ: 1,
    diameterM: 2.0,
    manningN: 0.013,
    bedSlope: 0.002,
  });
  assert.equal(circRes.exceedsCircularCapacity, false);
  assert.ok(circRes.normalDepthM > 0 && circRes.normalDepthM < 2.0);
});

test('KNTU Unit Hydrograph Project reproduces exact deconvolved ordinates, basin area, and [15, 20] mm forecast', () => {
  const kntuPreset = UNIT_HYDROGRAPH_PRESETS[0];
  const res = solveUnitHydrograph(kntuPreset);

  // Exact analytical solution for P_e = [10, 30, 20] mm (unit 10 mm) & observed Q_d
  const expectedU = [10, 40, 60, 200, 1060, 300, 140, 100, 40, 20, 10];
  assert.equal(res.numRainPulses, 3);
  assert.equal(res.numUhOrdinates, 11);
  assert.equal(res.unitHydrograph.length, expectedU.length);
  expectedU.forEach((val, idx) => {
    assert.ok(
      Math.abs(res.unitHydrograph[idx].ordinateCms - val) < 1e-6,
      `U[${idx + 1}] expected ${val}, got ${res.unitHydrograph[idx].ordinateCms}`
    );
  });

  // Zero reconstruction error & exact watershed area (356.4 km²)
  assert.ok(res.calibrationRmse < 1e-6);
  assert.ok(Math.abs(res.calibrationNse - 1.0) < 1e-9);
  assert.ok(Math.abs(res.impliedAreaKm2 - 356.4) < 1e-6);

  // Exact direct runoff forecast for excess rainfall [15 mm, 20 mm] in 1st & 2nd half-hours
  const expectedForecast = [15, 80, 170, 420, 1990, 2570, 810, 430, 260, 110, 55, 20];
  assert.equal(res.designForecast.length, expectedForecast.length);
  expectedForecast.forEach((val, idx) => {
    assert.ok(
      Math.abs(res.designForecast[idx].totalDirectRunoffCms - val) < 1e-6,
      `Forecast[${idx + 1}] expected ${val}, got ${res.designForecast[idx].totalDirectRunoffCms}`
    );
  });
  assert.ok(Math.abs(res.designPeakCms - 2570) < 1e-6);
  assert.equal(res.designPeakTimeHours, 3.0);

  // Unit depth convention invariance (1 mm vs 10 mm must produce identical forecast)
  const res1mm = solveUnitHydrograph({ ...kntuPreset, unitDepthMm: 1 });
  assert.ok(Math.abs(res1mm.uhPeakCms - 106) < 1e-6);
  assert.ok(Math.abs(res1mm.designPeakCms - 2570) < 1e-6);
  assert.ok(Math.abs(res1mm.impliedAreaKm2 - 356.4) < 1e-6);

  // S-Hydrograph duration conversion (0.5h -> 1.0h) strictly conserves total UH volume
  const convertedSum = res.convertedUh.reduce((acc, s) => acc + s.convertedUhCms, 0);
  assert.ok(Math.abs(convertedSum - res.sumUhCms) < 1e-6);

  // Forward substitution also matches exact noiseless data, and NNLS enforces non-negativity on noisy events
  const fwdRes = solveUnitHydrograph({ ...kntuPreset, solver: 'forward-substitution' });
  assert.ok(fwdRes.calibrationRmse < 1e-6);

  const nnlsRes = solveUnitHydrograph(UNIT_HYDROGRAPH_PRESETS[1]);
  assert.equal(nnlsRes.hasNegativeOrdinates, false);
  assert.ok(nnlsRes.calibrationNse > 0.99);
});

test('Muskingum calibration recovers exact synthetic (K, X) and fits KNTU Wilson Ex. 8.1 & 8.2 benchmark', () => {
  // 1. Exact recovery test on synthetic noiseless reach (K = 18 h, X = 0.25, Δt = 6 h)
  const syntheticInflow = [15, 25, 65, 130, 185, 200, 175, 135, 95, 65, 45, 32, 24, 19, 16, 15];
  const truth = solveMuskingumRouting({
    kHours: 18,
    xWeight: 0.25,
    timeStepHours: 6,
    inflowSeries: syntheticInflow,
  });
  const syntheticCal = calibrateMuskingumReach(
    {
      id: 'synth',
      name: 'Synthetic Reach',
      reference: 'Unit Test',
      timeStepHours: 6,
      hypotheticalInitialOutflow: 15,
      rows: truth.steps.map((s) => ({
        timeHours: s.timeHours,
        observedInflow: s.inflow,
        observedOutflow: s.outflow,
        hypotheticalInflow: s.inflow * 1.25,
      })),
    },
    'loop-regression'
  );
  assert.ok(Math.abs(syntheticCal.loopOptimalK - 18) < 0.08, `Expected K≈18, got ${syntheticCal.loopOptimalK}`);
  assert.ok(Math.abs(syntheticCal.loopOptimalX - 0.25) < 0.01, `Expected X≈0.25, got ${syntheticCal.loopOptimalX}`);
  assert.ok(syntheticCal.loopOptimalR2 > 0.9999);
  assert.ok(syntheticCal.calibrationNse > 0.999);

  // 2. KNTU Wilson Ex. 8.1 & 8.2 benchmark calibration & hypothetical flood routing
  const wilsonLoop = calibrateMuskingumReach(MUSKINGUM_CALIBRATION_PRESETS[0], 'loop-regression');
  assert.ok(wilsonLoop.loopOptimalR2 > 0.95, `Expected loop R² > 0.95, got ${wilsonLoop.loopOptimalR2}`);
  assert.ok(wilsonLoop.calibrationNse > 0.94, `Expected NSE > 0.94, got ${wilsonLoop.calibrationNse}`);
  assert.ok(wilsonLoop.hypPeakOutflow < wilsonLoop.hypPeakInflow, 'Hypothetical flood peak must attenuate');
  assert.ok(wilsonLoop.hypPeakLagHours >= 18, 'Hypothetical flood peak must lag significantly');

  const wilsonDirect = calibrateMuskingumReach(MUSKINGUM_CALIBRATION_PRESETS[0], 'outflow-nse');
  assert.ok(wilsonDirect.directOptimalNse >= wilsonLoop.calibrationNse);
});
