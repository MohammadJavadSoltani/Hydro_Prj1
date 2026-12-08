import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildResultsCsv,
  convertProblemUnits,
  normalizeRainfallDepths,
  parseTabularImport,
  solveHydrologyProblem,
} from './hydrology';
import { PRESET_PROBLEMS } from '../data/presets';

test('Example 5.3.1 (Shoal Creek) reproduces exact textbook Table 5.3.1 results', () => {
  const shoalCreek = PRESET_PROBLEMS[0];
  const res = solveHydrologyProblem(shoalCreek);

  assert.equal(res.warnings.length, 0, 'Expected no warnings for valid benchmark');
  assert.equal(res.sumDirectRunoff, 43550, 'Total DRH must equal 43,550 cfs');
  assert.equal(res.directRunoffVolume, 78390000, 'Direct runoff volume must equal 78,390,000 ft³');
  assert.ok(Math.abs(res.directRunoffDepth - 4.80) < 0.005, `Expected ~4.80 in, got ${res.directRunoffDepth}`);
  assert.ok(Math.abs(res.phiPerStep - 0.27) < 0.005, `Expected ~0.27 in/half-hour, got ${res.phiPerStep}`);
  assert.ok(Math.abs(res.phiIndexRate - 0.54) < 0.005, `Expected ~0.54 in/h, got ${res.phiIndexRate}`);
  assert.equal(res.effectivePulseCount, 3, 'Exactly 3 rainfall pulses must exceed φ·Δt');
  assert.equal(res.phiIterations.length, 3, 'Should converge in 3 iterations');
  assert.equal(res.phiIterations[2].converged, true);

  // Verify exact ERH pulses at 10:00, 10:30, 11:00 PM (indices 3, 4, 5)
  assert.ok(Math.abs(res.rows[3].excessRainfall - 1.06) < 0.005);
  assert.ok(Math.abs(res.rows[4].excessRainfall - 1.93) < 0.005);
  assert.ok(Math.abs(res.rows[5].excessRainfall - 1.81) < 0.005);
  assert.equal(res.rows[2].excessRainfall, 0, '9:30 PM pulse (0.26 in) must be excluded');
  assert.equal(res.rows[6].excessRainfall, 0, '11:30 PM pulse (0.20 in) must be excluded');

  // Verify exact DRH peak and step indices
  assert.equal(res.peakDirectRunoff, 10625);
  assert.equal(res.rows[3].drhStepNumber, 1);
  assert.equal(res.rows[13].drhStepNumber, 11);
  assert.equal(res.rows[14].directRunoff, 0);
});

test('SI Metric preset (Karaj Basin) computes physically consistent depth, volume, and φ-index', () => {
  const karaj = PRESET_PROBLEMS[1];
  const res = solveHydrologyProblem(karaj);

  assert.equal(res.warnings.length, 0);
  assert.equal(res.units.depth, 'mm');
  assert.equal(res.units.flow, 'm³/s');
  assert.ok(res.directRunoffDepth > 10 && res.directRunoffDepth < res.totalObservedRainfall);
  assert.ok(Math.abs(res.totalExcessRainfall - res.directRunoffDepth) < 1e-6);
  assert.ok(res.phiIndexRate > 0);
  assert.ok(res.phiIterations[res.phiIterations.length - 1].converged);
});

test('Intensity and Cumulative rainfall normalization modes produce accurate incremental depths', () => {
  const rows = [
    { id: '1', timeLabel: '0:00', rainfallInput: 10, streamflow: 5 },
    { id: '2', timeLabel: '0:30', rainfallInput: 30, streamflow: 20 },
    { id: '3', timeLabel: '1:00', rainfallInput: 30, streamflow: 10 },
  ];

  const intDepths = normalizeRainfallDepths(rows, 'intensity', 0.5);
  assert.deepEqual(intDepths, [5, 15, 15]);

  const cumDepths = normalizeRainfallDepths(rows, 'cumulative', 0.5);
  assert.deepEqual(cumDepths, [10, 20, 0]);
});

test('All baseflow separation variants produce non-negative DRH and valid mass balance', () => {
  const methods = ['constant', 'straight-line', 'fixed-base', 'variable-slope', 'custom'] as const;
  for (const method of methods) {
    const res = solveHydrologyProblem({
      ...PRESET_PROBLEMS[0],
      baseflowMethod: method,
    });
    assert.ok(res.sumDirectRunoff > 0, `Method ${method} should produce positive direct runoff`);
    assert.ok(
      res.rows.every((r) => r.directRunoff >= 0 && r.baseflow <= r.observedStreamflow + 1e-6),
      `Method ${method} violated baseflow <= streamflow`
    );
    assert.ok(
      Math.abs(res.totalExcessRainfall - res.directRunoffDepth) < 1e-5,
      `Method ${method} excess rainfall must match direct runoff depth`
    );
  }
});

test('Unit conversion US -> SI preserves physical equivalence of runoff coefficient and convergence', () => {
  const usConfig = PRESET_PROBLEMS[0];
  const usRes = solveHydrologyProblem(usConfig);
  const siConfig = convertProblemUnits(usConfig, 'SI');
  const siRes = solveHydrologyProblem(siConfig);

  assert.equal(siConfig.unitSystem, 'SI');
  assert.ok(Math.abs(usRes.runoffCoefficient - siRes.runoffCoefficient) < 0.005);
  assert.ok(Math.abs(usRes.directRunoffDepth * 25.4 - siRes.directRunoffDepth) < 0.3);
  assert.ok(Math.abs(usRes.phiIndexRate * 25.4 - siRes.phiIndexRate) < 0.3);
});

test('Infeasible problem (runoff depth exceeds observed rainfall) raises explicit warning', () => {
  const infeasible = {
    ...PRESET_PROBLEMS[0],
    watershedArea: 0.5, // artificially tiny area => huge runoff depth > total rainfall
  };
  const res = solveHydrologyProblem(infeasible);
  assert.ok(res.warnings.some((w) => w.code === 'EXCESS_EXCEEDS_RAINFALL'));
});

test('CSV/TSV tabular parser extracts columns and handles headers', () => {
  const raw = `Time\tRainfall\tStreamflow
8:30\t-\t203
9:00\t0.15\t246
9:30\t0.26\t283`;
  const { rows, error } = parseTabularImport(raw);
  assert.equal(error, null);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].rainfallInput, null);
  assert.equal(rows[1].rainfallInput, 0.15);
  assert.equal(rows[2].streamflow, 283);
});

test('CSV export generator includes KNTU header and exact totals', () => {
  const shoal = PRESET_PROBLEMS[0];
  const res = solveHydrologyProblem(shoal);
  const csv = buildResultsCsv(shoal, res);
  assert.ok(csv.includes('K. N. Toosi University of Technology (KNTU)'));
  assert.ok(csv.includes('43550.00'));
  assert.ok(csv.includes('4.800'));
});
