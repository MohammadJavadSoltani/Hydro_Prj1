export interface MuskingumConfig {
  kHours: number; // Storage-time constant K (h)
  xWeight: number; // Weighting factor X (0 <= X <= 0.5)
  timeStepHours: number; // Routing interval Δt (h)
  inflowSeries: number[]; // Inflow hydrograph I_j (m³/s)
}

export interface MuskingumStep {
  index: number;
  timeHours: number;
  inflow: number;
  outflow: number;
  weightedFlow: number; // X*I + (1-X)*O
  storageM3: number; // S = K * [X*I + (1-X)*O] * 3600
}

export interface MuskingumResult {
  c0: number;
  c1: number;
  c2: number;
  coefficientSum: number;
  isStable: boolean;
  stabilityMessage: string;
  peakInflow: number;
  peakInflowTimeHours: number;
  peakOutflow: number;
  peakOutflowTimeHours: number;
  attenuationCms: number;
  attenuationPercent: number;
  peakLagHours: number;
  maxStorageMcm: number;
  steps: MuskingumStep[];
}

export const DEFAULT_MUSKINGUM_CONFIG: MuskingumConfig = {
  kHours: 12,
  xWeight: 0.2,
  timeStepHours: 6,
  inflowSeries: [10, 22, 58, 128, 195, 224, 198, 152, 108, 76, 52, 36, 25, 18, 14, 12, 10, 10],
};

/**
 * Solves the linear Muskingum Channel Flood Routing equation:
 *   O_{j+1} = C0 * I_{j+1} + C1 * I_j + C2 * O_j
 * where:
 *   D = K - K*X + 0.5*Δt
 *   C0 = (-K*X + 0.5*Δt) / D
 *   C1 = ( K*X + 0.5*Δt) / D
 *   C2 = ( K - K*X - 0.5*Δt) / D
 */
export function solveMuskingumRouting(config: MuskingumConfig): MuskingumResult {
  const K = Math.max(0.1, config.kHours);
  const X = Math.max(0, Math.min(0.5, config.xWeight));
  const dt = Math.max(0.1, config.timeStepHours);
  const inflows = config.inflowSeries.map((q) => Math.max(0, Number.isFinite(q) ? q : 0));

  const denom = K - K * X + 0.5 * dt;
  const c0 = (-K * X + 0.5 * dt) / denom;
  const c1 = (K * X + 0.5 * dt) / denom;
  const c2 = (K - K * X - 0.5 * dt) / denom;

  const lowerBound = 2 * K * X;
  const upperBound = 2 * K * (1 - X);
  const isStable = dt >= lowerBound - 1e-6 && dt <= upperBound + 1e-6 && c0 >= -1e-6 && c2 >= -1e-6;

  const stabilityMessage = isStable
    ? `Stable routing window satisfied: ${lowerBound.toFixed(1)} h ≤ Δt (${dt} h) ≤ ${upperBound.toFixed(1)} h.`
    : dt < lowerBound
    ? `Warning: Δt (${dt} h) < 2KX (${lowerBound.toFixed(1)} h) causes negative C₀ (${c0.toFixed(3)}) and numerical dips.`
    : `Warning: Δt (${dt} h) > 2K(1−X) (${upperBound.toFixed(1)} h) causes negative C₂ (${c2.toFixed(3)}) and oscillation.`;

  const steps: MuskingumStep[] = [];
  let peakInflow = 0;
  let peakInflowTimeHours = 0;
  let peakOutflow = 0;
  let peakOutflowTimeHours = 0;
  let maxStorageM3 = 0;

  for (let i = 0; i < inflows.length; i++) {
    const t = Number((i * dt).toFixed(2));
    const I = inflows[i];
    const O =
      i === 0
        ? I
        : Math.max(0, c0 * I + c1 * inflows[i - 1] + c2 * steps[i - 1].outflow);

    const weightedFlow = X * I + (1 - X) * O;
    const storageM3 = K * weightedFlow * 3600;

    if (I > peakInflow) {
      peakInflow = I;
      peakInflowTimeHours = t;
    }
    if (O > peakOutflow) {
      peakOutflow = O;
      peakOutflowTimeHours = t;
    }
    if (storageM3 > maxStorageM3) {
      maxStorageM3 = storageM3;
    }

    steps.push({
      index: i,
      timeHours: t,
      inflow: I,
      outflow: O,
      weightedFlow,
      storageM3,
    });
  }

  const attenuationCms = Math.max(0, peakInflow - peakOutflow);
  const attenuationPercent = peakInflow > 0 ? (attenuationCms / peakInflow) * 100 : 0;
  const peakLagHours = Math.max(0, peakOutflowTimeHours - peakInflowTimeHours);

  return {
    c0,
    c1,
    c2,
    coefficientSum: c0 + c1 + c2,
    isStable,
    stabilityMessage,
    peakInflow,
    peakInflowTimeHours,
    peakOutflow,
    peakOutflowTimeHours,
    attenuationCms,
    attenuationPercent,
    peakLagHours,
    maxStorageMcm: maxStorageM3 / 1e6,
    steps,
  };
}

// ============================================================================
// MUSKINGUM PARAMETER CALIBRATION (K, X) & HYPOTHETICAL FLOOD ROUTING
// ============================================================================

export type MuskingumCalibrationMethod = 'loop-regression' | 'outflow-nse';

export interface MuskingumCalibrationRow {
  timeHours: number;
  observedInflow: number;
  observedOutflow: number;
  hypotheticalInflow: number;
}

export interface MuskingumCalibrationConfig {
  id: string;
  name: string;
  reference: string;
  timeStepHours: number;
  hypotheticalInitialOutflow: number;
  rows: MuskingumCalibrationRow[];
}

export interface MuskingumLoopPoint {
  index: number;
  timeHours: number;
  inflow: number;
  outflow: number;
  weightedFlow: number; // X*I + (1-X)*O (m³/s)
  cumulativeStorageCmsHr: number; // S (m³/s · hr)
  cumulativeStorageMcm: number; // S (MCM)
  fittedStorageCmsHr: number; // K*W + b
}

export interface MuskingumLoopEvaluation {
  xTrial: number;
  slopeKHours: number;
  interceptCmsHr: number;
  rSquared: number;
  storageRmseCmsHr: number;
  points: MuskingumLoopPoint[];
}

export interface MuskingumCalibratedStep {
  index: number;
  timeHours: number;
  observedInflow: number;
  observedOutflow: number;
  simulatedOutflow: number;
  residualOutflow: number;
  cumulativeStorageCmsHr: number;
  cumulativeStorageMcm: number;
  hypotheticalInflow: number;
  hypotheticalOutflow: number;
}

export interface MuskingumCalibrationResult {
  // Method A: Classical Graphical Storage-Loop Collapse (max R²)
  loopOptimalK: number;
  loopOptimalX: number;
  loopOptimalR2: number;
  // Method B: Direct Outflow-Matching Optimization (max NSE / min RMSE)
  directOptimalK: number;
  directOptimalX: number;
  directOptimalNse: number;
  directOptimalRmse: number;
  // Standard trial X comparison table
  trialSweep: { xTrial: number; slopeKHours: number; rSquared: number; storageRmseCmsHr: number }[];
  // Active (K, X) applied to calibration verification + Part 2 hypothetical routing
  appliedK: number;
  appliedX: number;
  c0: number;
  c1: number;
  c2: number;
  isStable: boolean;
  stabilityMessage: string;
  calibrationRmse: number;
  calibrationNse: number;
  calibrationR2: number;
  obsPeakInflow: number;
  obsPeakOutflow: number;
  simPeakOutflow: number;
  hypPeakInflow: number;
  hypPeakInflowTimeHours: number;
  hypPeakOutflow: number;
  hypPeakOutflowTimeHours: number;
  hypAttenuationPercent: number;
  hypPeakLagHours: number;
  steps: MuskingumCalibratedStep[];
}

export const MUSKINGUM_CALIBRATION_PRESETS: MuskingumCalibrationConfig[] = [
  {
    id: 'kntu-wilson-ex81-82',
    name: 'KNTU Muskingum Project (Wilson Ex. 8.1 & 8.2)',
    reference: 'E. M. Wilson, Engineering Hydrology · Observed Reach Calibration + Part 2 Hypothetical Flood',
    timeStepHours: 6,
    hypotheticalInitialOutflow: 24,
    rows: [
      { timeHours: 0, observedInflow: 22, observedOutflow: 22, hypotheticalInflow: 30 },
      { timeHours: 6, observedInflow: 23, observedOutflow: 21, hypotheticalInflow: 44 },
      { timeHours: 12, observedInflow: 35, observedOutflow: 21, hypotheticalInflow: 72 },
      { timeHours: 18, observedInflow: 71, observedOutflow: 25, hypotheticalInflow: 114 },
      { timeHours: 24, observedInflow: 103, observedOutflow: 34, hypotheticalInflow: 143 },
      { timeHours: 30, observedInflow: 111, observedOutflow: 44, hypotheticalInflow: 150 },
      { timeHours: 36, observedInflow: 109, observedOutflow: 56, hypotheticalInflow: 144 },
      { timeHours: 42, observedInflow: 100, observedOutflow: 67, hypotheticalInflow: 128 },
      { timeHours: 48, observedInflow: 86, observedOutflow: 75, hypotheticalInflow: 108 },
      { timeHours: 54, observedInflow: 71, observedOutflow: 82, hypotheticalInflow: 88 },
      { timeHours: 60, observedInflow: 59, observedOutflow: 85, hypotheticalInflow: 70 },
      { timeHours: 66, observedInflow: 47, observedOutflow: 84, hypotheticalInflow: 56 },
      { timeHours: 72, observedInflow: 39, observedOutflow: 81, hypotheticalInflow: 46 },
      { timeHours: 78, observedInflow: 32, observedOutflow: 74, hypotheticalInflow: 38 },
      { timeHours: 84, observedInflow: 28, observedOutflow: 65, hypotheticalInflow: 32 },
      { timeHours: 90, observedInflow: 24, observedOutflow: 55, hypotheticalInflow: 28 },
      { timeHours: 96, observedInflow: 22, observedOutflow: 45, hypotheticalInflow: 25 },
      { timeHours: 102, observedInflow: 21, observedOutflow: 37, hypotheticalInflow: 23 },
      { timeHours: 108, observedInflow: 20, observedOutflow: 31, hypotheticalInflow: 22 },
      { timeHours: 114, observedInflow: 19, observedOutflow: 26, hypotheticalInflow: 21 },
      { timeHours: 120, observedInflow: 19, observedOutflow: 23, hypotheticalInflow: 21 },
      { timeHours: 126, observedInflow: 18, observedOutflow: 20, hypotheticalInflow: 20 },
    ],
  },
  {
    id: 'chow-reach-benchmark',
    name: 'Alluvial River Reach (Δt = 6 h Classic Calibration)',
    reference: 'Steep Tributary Flood Wave · K ≈ 14.5 h, X ≈ 0.22',
    timeStepHours: 6,
    hypotheticalInitialOutflow: 18,
    rows: [
      { timeHours: 0, observedInflow: 18, observedOutflow: 18, hypotheticalInflow: 18 },
      { timeHours: 6, observedInflow: 42, observedOutflow: 20, hypotheticalInflow: 55 },
      { timeHours: 12, observedInflow: 115, observedOutflow: 36, hypotheticalInflow: 158 },
      { timeHours: 18, observedInflow: 190, observedOutflow: 75, hypotheticalInflow: 260 },
      { timeHours: 24, observedInflow: 210, observedOutflow: 123, hypotheticalInflow: 285 },
      { timeHours: 30, observedInflow: 174, observedOutflow: 154, hypotheticalInflow: 232 },
      { timeHours: 36, observedInflow: 132, observedOutflow: 158, hypotheticalInflow: 170 },
      { timeHours: 42, observedInflow: 94, observedOutflow: 141, hypotheticalInflow: 122 },
      { timeHours: 48, observedInflow: 66, observedOutflow: 115, hypotheticalInflow: 84 },
      { timeHours: 54, observedInflow: 46, observedOutflow: 90, hypotheticalInflow: 58 },
      { timeHours: 60, observedInflow: 32, observedOutflow: 68, hypotheticalInflow: 42 },
      { timeHours: 66, observedInflow: 24, observedOutflow: 51, hypotheticalInflow: 30 },
      { timeHours: 72, observedInflow: 20, observedOutflow: 38, hypotheticalInflow: 24 },
      { timeHours: 78, observedInflow: 18, observedOutflow: 29, hypotheticalInflow: 20 },
      { timeHours: 84, observedInflow: 18, observedOutflow: 24, hypotheticalInflow: 19 },
    ],
  },
];

/**
 * Integrates cumulative reach storage S(t) in m³/s·hr from observed inflow & outflow:
 *   S_{j+1} = S_j + (Δt / 2) * [(I_j + I_{j+1}) - (Q_j + Q_{j+1})]
 */
export function computeCumulativeStorageSeries(
  inflows: number[],
  outflows: number[],
  dtHours: number
): number[] {
  const n = Math.min(inflows.length, outflows.length);
  if (n === 0) return [];
  const storage = [0];
  for (let i = 0; i < n - 1; i++) {
    const dS = 0.5 * dtHours * ((inflows[i] + inflows[i + 1]) - (outflows[i] + outflows[i + 1]));
    storage.push(storage[i] + dS);
  }
  return storage;
}

/**
 * Evaluates the classical Muskingum graphical storage-loop regression S = K * [X*I + (1-X)*Q] + b
 * for any trial weighting factor X ∈ [0, 0.5].
 */
export function evaluateMuskingumLoopForX(
  rows: MuskingumCalibrationRow[],
  dtHours: number,
  xTrial: number
): MuskingumLoopEvaluation {
  const X = Math.max(0, Math.min(0.5, xTrial));
  const inflows = rows.map((r) => Math.max(0, Number.isFinite(r.observedInflow) ? r.observedInflow : 0));
  const outflows = rows.map((r) => Math.max(0, Number.isFinite(r.observedOutflow) ? r.observedOutflow : 0));
  const storage = computeCumulativeStorageSeries(inflows, outflows, dtHours);
  const n = storage.length;

  if (n < 2) {
    return {
      xTrial: X,
      slopeKHours: dtHours,
      interceptCmsHr: 0,
      rSquared: 0,
      storageRmseCmsHr: 0,
      points: [],
    };
  }

  const W = inflows.map((inf, i) => X * inf + (1 - X) * outflows[i]);
  const meanW = W.reduce((a, b) => a + b, 0) / n;
  const meanS = storage.reduce((a, b) => a + b, 0) / n;

  let cov = 0;
  let varW = 0;
  let varS = 0;
  for (let i = 0; i < n; i++) {
    const dw = W[i] - meanW;
    const ds = storage[i] - meanS;
    cov += dw * ds;
    varW += dw * dw;
    varS += ds * ds;
  }

  const slopeKHours = varW > 1e-9 ? Math.max(0.1, cov / varW) : dtHours;
  const interceptCmsHr = meanS - slopeKHours * meanW;
  const rSquared = varW > 1e-9 && varS > 1e-9 ? Math.min(1, Math.max(0, (cov * cov) / (varW * varS))) : 0;

  let sse = 0;
  const points: MuskingumLoopPoint[] = rows.slice(0, n).map((r, i) => {
    const fitted = slopeKHours * W[i] + interceptCmsHr;
    const err = storage[i] - fitted;
    sse += err * err;
    return {
      index: i,
      timeHours: r.timeHours,
      inflow: inflows[i],
      outflow: outflows[i],
      weightedFlow: W[i],
      cumulativeStorageCmsHr: storage[i],
      cumulativeStorageMcm: (storage[i] * 3600) / 1e6,
      fittedStorageCmsHr: fitted,
    };
  });

  return {
    xTrial: X,
    slopeKHours,
    interceptCmsHr,
    rSquared,
    storageRmseCmsHr: Math.sqrt(sse / n),
    points,
  };
}

function routeWithInitialOutflow(
  inflows: number[],
  kHours: number,
  xWeight: number,
  dtHours: number,
  initialOutflow?: number
): { outflows: number[]; c0: number; c1: number; c2: number } {
  const K = Math.max(0.1, kHours);
  const X = Math.max(0, Math.min(0.5, xWeight));
  const dt = Math.max(0.1, dtHours);
  const denom = K - K * X + 0.5 * dt;
  const c0 = (-K * X + 0.5 * dt) / denom;
  const c1 = (K * X + 0.5 * dt) / denom;
  const c2 = (K - K * X - 0.5 * dt) / denom;

  const outflows: number[] = [];
  for (let i = 0; i < inflows.length; i++) {
    if (i === 0) {
      outflows.push(initialOutflow !== undefined ? initialOutflow : inflows[0]);
    } else {
      outflows.push(Math.max(0, c0 * inflows[i] + c1 * inflows[i - 1] + c2 * outflows[i - 1]));
    }
  }
  return { outflows, c0, c1, c2 };
}

/**
 * Full Muskingum Calibration & Part 2 Hypothetical Flood Routing Solver:
 *  1. Finds optimal (K, X) via Graphical Storage-Loop Collapse (max R² of S vs X*I + (1-X)*Q)
 *  2. Finds optimal (K, X) via Direct Outflow Matching (min RMSE / max NSE)
 *  3. Applies selected method (or custom manual K, X override) to verify observed outflow & route Part 2 flood
 */
export function calibrateMuskingumReach(
  config: MuskingumCalibrationConfig,
  method: MuskingumCalibrationMethod = 'loop-regression',
  manualOverride?: { kHours: number; xWeight: number }
): MuskingumCalibrationResult {
  const dt = Math.max(0.1, Number.isFinite(config.timeStepHours) ? config.timeStepHours : 6);
  const rows = config.rows.map((r, i) => ({
    timeHours: Number.isFinite(r.timeHours) ? r.timeHours : i * dt,
    observedInflow: Math.max(0, Number.isFinite(r.observedInflow) ? r.observedInflow : 0),
    observedOutflow: Math.max(0, Number.isFinite(r.observedOutflow) ? r.observedOutflow : 0),
    hypotheticalInflow: Math.max(0, Number.isFinite(r.hypotheticalInflow) ? r.hypotheticalInflow : 0),
  }));

  const inflows = rows.map((r) => r.observedInflow);
  const outflows = rows.map((r) => r.observedOutflow);
  const storage = computeCumulativeStorageSeries(inflows, outflows, dt);

  // 1. Coarse + Fine Sweep for Classical Graphical Storage-Loop Collapse (max R²)
  let bestLoop = evaluateMuskingumLoopForX(rows, dt, 0.2);
  for (let step = 0; step <= 100; step++) {
    const x = step * 0.005;
    const ev = evaluateMuskingumLoopForX(rows, dt, x);
    if (ev.rSquared > bestLoop.rSquared) {
      bestLoop = ev;
    }
  }
  const coarseX = bestLoop.xTrial;
  for (let x = Math.max(0, coarseX - 0.006); x <= Math.min(0.5, coarseX + 0.006); x += 0.001) {
    const ev = evaluateMuskingumLoopForX(rows, dt, x);
    if (ev.rSquared > bestLoop.rSquared) {
      bestLoop = ev;
    }
  }

  const trialValues = [0.0, 0.1, 0.2, 0.25, 0.3, 0.4];
  const trialSweep = trialValues.map((xTrial) => {
    const ev = evaluateMuskingumLoopForX(rows, dt, xTrial);
    return {
      xTrial,
      slopeKHours: ev.slopeKHours,
      rSquared: ev.rSquared,
      storageRmseCmsHr: ev.storageRmseCmsHr,
    };
  });

  // 2. Direct Outflow-Matching Optimization (Coarse Grid + Coordinate Refinement)
  const n = Math.max(1, outflows.length);
  const meanObs = outflows.reduce((a, b) => a + b, 0) / n;
  const sstObs = outflows.reduce((acc, q) => acc + Math.pow(q - meanObs, 2), 0);

  const evalDirectSse = (K: number, X: number) => {
    const { outflows: sim } = routeWithInitialOutflow(inflows, K, X, dt, outflows[0]);
    let sse = 0;
    for (let i = 0; i < n; i++) {
      const e = sim[i] - outflows[i];
      sse += e * e;
    }
    return sse;
  };

  let bestDirectK = Math.max(dt * 0.5, bestLoop.slopeKHours);
  let bestDirectX = bestLoop.xTrial;
  let bestDirectSse = evalDirectSse(bestDirectK, bestDirectX);

  const kMin = Math.max(dt * 0.5, bestLoop.slopeKHours * 0.45);
  const kMax = Math.max(dt * 4, bestLoop.slopeKHours * 1.65);
  const kStep = Math.max(0.5, (kMax - kMin) / 40);

  for (let k = kMin; k <= kMax; k += kStep) {
    for (let x = 0; x <= 0.48; x += 0.02) {
      const sse = evalDirectSse(k, x);
      if (sse < bestDirectSse) {
        bestDirectSse = sse;
        bestDirectK = k;
        bestDirectX = x;
      }
    }
  }

  // Local coordinate polish
  let dk = Math.max(0.5, kStep);
  let dx = 0.02;
  for (let round = 0; round < 6; round++) {
    let improved = true;
    while (improved) {
      improved = false;
      const candidates: [number, number][] = [
        [bestDirectK + dk, bestDirectX],
        [Math.max(0.2, bestDirectK - dk), bestDirectX],
        [bestDirectK, Math.min(0.49, bestDirectX + dx)],
        [bestDirectK, Math.max(0, bestDirectX - dx)],
      ];
      for (const [ck, cx] of candidates) {
        const sse = evalDirectSse(ck, cx);
        if (sse < bestDirectSse - 1e-9) {
          bestDirectSse = sse;
          bestDirectK = ck;
          bestDirectX = cx;
          improved = true;
        }
      }
    }
    dk *= 0.45;
    dx *= 0.45;
  }

  const directOptimalRmse = Math.sqrt(bestDirectSse / n);
  const directOptimalNse = sstObs > 1e-9 ? 1 - bestDirectSse / sstObs : 1;

  // 3. Apply chosen (K, X) to simulate calibration event + route Part 2 hypothetical flood
  const appliedK = manualOverride
    ? Math.max(0.2, manualOverride.kHours)
    : method === 'outflow-nse'
    ? bestDirectK
    : bestLoop.slopeKHours;
  const appliedX = manualOverride
    ? Math.max(0, Math.min(0.5, manualOverride.xWeight))
    : method === 'outflow-nse'
    ? bestDirectX
    : bestLoop.xTrial;

  const calSim = routeWithInitialOutflow(inflows, appliedK, appliedX, dt, outflows[0]);
  const hypInflows = rows.map((r) => r.hypotheticalInflow);
  const hypInitial =
    Number.isFinite(config.hypotheticalInitialOutflow) && config.hypotheticalInitialOutflow >= 0
      ? config.hypotheticalInitialOutflow
      : hypInflows[0] ?? 0;
  const hypSim = routeWithInitialOutflow(hypInflows, appliedK, appliedX, dt, hypInitial);

  const lowerBound = 2 * appliedK * appliedX;
  const upperBound = 2 * appliedK * (1 - appliedX);
  const isStable = dt >= lowerBound - 1e-6 && dt <= upperBound + 1e-6 && calSim.c0 >= -1e-6 && calSim.c2 >= -1e-6;
  const stabilityMessage = isStable
    ? `Stable routing window satisfied: ${lowerBound.toFixed(1)} h ≤ Δt (${dt} h) ≤ ${upperBound.toFixed(1)} h.`
    : dt < lowerBound
    ? `Sub-window note: Δt (${dt} h) < 2KX (${lowerBound.toFixed(1)} h) yields C₀ = ${calSim.c0.toFixed(3)} (minor initial dip typical of Wilson Ex. 8.1/8.2).`
    : `Stability warning: Δt (${dt} h) > 2K(1−X) (${upperBound.toFixed(1)} h) causes negative C₂ (${calSim.c2.toFixed(3)}).`;

  let calSse = 0;
  const meanSim = calSim.outflows.reduce((a, b) => a + b, 0) / n;
  let covCal = 0;
  let varSim = 0;
  let obsPeakInflow = 0;
  let obsPeakOutflow = 0;
  let simPeakOutflow = 0;
  let hypPeakInflow = 0;
  let hypPeakInflowTimeHours = 0;
  let hypPeakOutflow = 0;
  let hypPeakOutflowTimeHours = 0;

  const steps: MuskingumCalibratedStep[] = rows.map((r, i) => {
    const simQ = calSim.outflows[i] ?? 0;
    const hypQ = hypSim.outflows[i] ?? 0;
    const res = r.observedOutflow - simQ;
    calSse += res * res;
    covCal += (r.observedOutflow - meanObs) * (simQ - meanSim);
    varSim += Math.pow(simQ - meanSim, 2);

    if (r.observedInflow > obsPeakInflow) obsPeakInflow = r.observedInflow;
    if (r.observedOutflow > obsPeakOutflow) obsPeakOutflow = r.observedOutflow;
    if (simQ > simPeakOutflow) simPeakOutflow = simQ;
    if (r.hypotheticalInflow > hypPeakInflow) {
      hypPeakInflow = r.hypotheticalInflow;
      hypPeakInflowTimeHours = r.timeHours;
    }
    if (hypQ > hypPeakOutflow) {
      hypPeakOutflow = hypQ;
      hypPeakOutflowTimeHours = r.timeHours;
    }

    return {
      index: i,
      timeHours: r.timeHours,
      observedInflow: r.observedInflow,
      observedOutflow: r.observedOutflow,
      simulatedOutflow: simQ,
      residualOutflow: res,
      cumulativeStorageCmsHr: storage[i] ?? 0,
      cumulativeStorageMcm: ((storage[i] ?? 0) * 3600) / 1e6,
      hypotheticalInflow: r.hypotheticalInflow,
      hypotheticalOutflow: hypQ,
    };
  });

  const calibrationRmse = Math.sqrt(calSse / n);
  const calibrationNse = sstObs > 1e-9 ? 1 - calSse / sstObs : 1;
  const calibrationR2 = sstObs > 1e-9 && varSim > 1e-9 ? (covCal * covCal) / (sstObs * varSim) : 1;
  const hypAttenuationPercent =
    hypPeakInflow > 1e-9 ? Math.max(0, ((hypPeakInflow - hypPeakOutflow) / hypPeakInflow) * 100) : 0;
  const hypPeakLagHours = Math.max(0, hypPeakOutflowTimeHours - hypPeakInflowTimeHours);

  return {
    loopOptimalK: bestLoop.slopeKHours,
    loopOptimalX: bestLoop.xTrial,
    loopOptimalR2: bestLoop.rSquared,
    directOptimalK: bestDirectK,
    directOptimalX: bestDirectX,
    directOptimalNse,
    directOptimalRmse,
    trialSweep,
    appliedK,
    appliedX,
    c0: calSim.c0,
    c1: calSim.c1,
    c2: calSim.c2,
    isStable,
    stabilityMessage,
    calibrationRmse,
    calibrationNse,
    calibrationR2,
    obsPeakInflow,
    obsPeakOutflow,
    simPeakOutflow,
    hypPeakInflow,
    hypPeakInflowTimeHours,
    hypPeakOutflow,
    hypPeakOutflowTimeHours,
    hypAttenuationPercent,
    hypPeakLagHours,
    steps,
  };
}

/**
 * Parses pasted CSV/TSV Muskingum calibration rows:
 * Supports 3 columns (Time, I_obs, Q_obs) or 4 columns (Time, I_obs, Q_obs, I_hypothetical).
 */
export function parseMuskingumCalibrationPaste(
  rawText: string,
  dtHours: number
): MuskingumCalibrationRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const parsed: MuskingumCalibrationRow[] = [];

  for (const line of lines) {
    const tokens = line.split(/[\t,;]+|\s+/).map((t) => Number(t.trim()));
    if (tokens.some((n) => !Number.isFinite(n))) continue;
    if (tokens.length >= 4) {
      parsed.push({
        timeHours: Math.max(0, tokens[0]),
        observedInflow: Math.max(0, tokens[1]),
        observedOutflow: Math.max(0, tokens[2]),
        hypotheticalInflow: Math.max(0, tokens[3]),
      });
    } else if (tokens.length === 3) {
      parsed.push({
        timeHours: Math.max(0, tokens[0]),
        observedInflow: Math.max(0, tokens[1]),
        observedOutflow: Math.max(0, tokens[2]),
        hypotheticalInflow: Math.max(0, tokens[1] * 1.3),
      });
    } else if (tokens.length === 2) {
      parsed.push({
        timeHours: parsed.length * dtHours,
        observedInflow: Math.max(0, tokens[0]),
        observedOutflow: Math.max(0, tokens[1]),
        hypotheticalInflow: Math.max(0, tokens[0] * 1.3),
      });
    }
  }
  return parsed;
}
