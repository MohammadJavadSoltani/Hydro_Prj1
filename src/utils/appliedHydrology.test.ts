import assert from 'node:assert/strict';
import test from 'node:test';
import { SOIL_PRESETS, solveGreenAmptCumulative, solveInfiltrationModels } from './infiltration.ts';
import { DEFAULT_SCS_CONFIG, adjustCurveNumberForAmc, solveScsConvolution } from './scsConvolution.ts';
import { DEFAULT_MUSKINGUM_CONFIG, solveMuskingumRouting } from './routing.ts';
import { DEFAULT_CHANNEL_CONFIG, computeSectionGeometry, solveOpenChannelHydraulics } from './hydraulics.ts';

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
