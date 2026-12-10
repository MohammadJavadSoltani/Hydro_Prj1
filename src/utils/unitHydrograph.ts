export type UhSolverMethod = 'least-squares' | 'nnls' | 'forward-substitution';

export interface UhCalibrationRow {
  step: number; // 1-indexed period (e.g., 1..13 half-hours)
  excessRainMm: number; // Excess rainfall P_e (mm)
  observedDrhCms: number; // Observed Direct Runoff Discharge Q_d (m³/s)
}

export interface UnitHydrographConfig {
  id: string;
  name: string;
  reference: string;
  timeStepHours: number; // Δt = D (hours), e.g., 0.5 h
  unitDepthMm: 10 | 1; // Unit depth convention: 10 mm (1 cm) or 1 mm
  solver: UhSolverMethod;
  regularizationLambda: number; // Smoothness regularization for NNLS (0..0.5)
  targetDurationMultiplier: number; // Integer multiple r of Δt for S-curve duration conversion (1..6)
  calibrationRows: UhCalibrationRow[];
  designStormPulsesMm: number[]; // Forecast/design storm excess pulses (mm)
}

export interface DerivedUhOrdinate {
  index: number; // 1-indexed (1..K)
  timeHours: number;
  ordinateCms: number; // U_k (m³/s per unitDepthMm)
  sCurveCms: number; // Cumulative S-hydrograph S_k (m³/s)
}

export interface CalibrationFitStep {
  step: number;
  timeHours: number;
  excessRainMm: number;
  observedCms: number;
  reconstructedCms: number;
  residualCms: number;
}

export interface DesignForecastStep {
  step: number;
  timeHours: number;
  designPulseMm: number;
  pulseContributions: number[];
  totalDirectRunoffCms: number;
}

export interface DurationConvertedStep {
  step: number;
  timeHours: number;
  sCurveCms: number;
  laggedSCurveCms: number;
  convertedUhCms: number;
}

export interface UnitHydrographResult {
  numRainPulses: number;
  numUhOrdinates: number;
  unitHydrograph: DerivedUhOrdinate[];
  calibrationFit: CalibrationFitStep[];
  designForecast: DesignForecastStep[];
  convertedUh: DurationConvertedStep[];
  targetDurationHours: number;
  hasNegativeOrdinates: boolean;
  negativeCount: number;
  sumUhCms: number;
  impliedAreaKm2: number;
  uhPeakCms: number;
  uhPeakTimeHours: number;
  equilibriumSCurveCms: number;
  calibrationRmse: number;
  calibrationNse: number;
  calibrationR2: number;
  calibrationPeakErrorPct: number;
  calibrationVolumeBalancePct: number;
  designTotalExcessMm: number;
  designPeakCms: number;
  designPeakTimeHours: number;
  designVolumeMcm: number;
  designPulseLabels: string[];
  warning: string | null;
}

export const UNIT_HYDROGRAPH_PRESETS: UnitHydrographConfig[] = [
  {
    id: 'kntu-uh-project',
    name: 'KNTU Unit Hydrograph Project (Benchmark)',
    reference: 'KNTU Hydrology Project · Δt = 0.5 hr · Design Storm [15, 20] mm',
    timeStepHours: 0.5,
    unitDepthMm: 10,
    solver: 'least-squares',
    regularizationLambda: 0,
    targetDurationMultiplier: 2,
    calibrationRows: [
      { step: 1, excessRainMm: 10, observedDrhCms: 10 },
      { step: 2, excessRainMm: 30, observedDrhCms: 70 },
      { step: 3, excessRainMm: 20, observedDrhCms: 200 },
      { step: 4, excessRainMm: 0, observedDrhCms: 460 },
      { step: 5, excessRainMm: 0, observedDrhCms: 1780 },
      { step: 6, excessRainMm: 0, observedDrhCms: 3880 },
      { step: 7, excessRainMm: 0, observedDrhCms: 3160 },
      { step: 8, excessRainMm: 0, observedDrhCms: 1120 },
      { step: 9, excessRainMm: 0, observedDrhCms: 620 },
      { step: 10, excessRainMm: 0, observedDrhCms: 340 },
      { step: 11, excessRainMm: 0, observedDrhCms: 150 },
      { step: 12, excessRainMm: 0, observedDrhCms: 70 },
      { step: 13, excessRainMm: 0, observedDrhCms: 20 },
    ],
    designStormPulsesMm: [15, 20],
  },
  {
    id: 'noisy-field-storm',
    name: 'Noisy Gauged Field Event (Deconvolution Demo)',
    reference: 'Field Gauging Uncertainty · Compare Least-Squares vs. NNLS vs. Forward Sub',
    timeStepHours: 0.5,
    unitDepthMm: 10,
    solver: 'nnls',
    regularizationLambda: 0.04,
    targetDurationMultiplier: 2,
    calibrationRows: [
      { step: 1, excessRainMm: 12, observedDrhCms: 18 },
      { step: 2, excessRainMm: 34, observedDrhCms: 92 },
      { step: 3, excessRainMm: 18, observedDrhCms: 245 },
      { step: 4, excessRainMm: 0, observedDrhCms: 540 },
      { step: 5, excessRainMm: 0, observedDrhCms: 1890 },
      { step: 6, excessRainMm: 0, observedDrhCms: 4120 },
      { step: 7, excessRainMm: 0, observedDrhCms: 3280 },
      { step: 8, excessRainMm: 0, observedDrhCms: 1240 },
      { step: 9, excessRainMm: 0, observedDrhCms: 610 },
      { step: 10, excessRainMm: 0, observedDrhCms: 355 },
      { step: 11, excessRainMm: 0, observedDrhCms: 168 },
      { step: 12, excessRainMm: 0, observedDrhCms: 62 },
      { step: 13, excessRainMm: 0, observedDrhCms: 24 },
    ],
    designStormPulsesMm: [15, 25, 10],
  },
  {
    id: 'alborz-hourly-basin',
    name: 'Alborz Foothill Basin (1-hr Storm Series)',
    reference: 'Synthetic 1-hr Watershed Calibration · Multi-Burst Design Forecast',
    timeStepHours: 1.0,
    unitDepthMm: 10,
    solver: 'least-squares',
    regularizationLambda: 0,
    targetDurationMultiplier: 3,
    calibrationRows: [
      { step: 1, excessRainMm: 15, observedDrhCms: 22.5 },
      { step: 2, excessRainMm: 25, observedDrhCms: 112.5 },
      { step: 3, excessRainMm: 10, observedDrhCms: 255.0 },
      { step: 4, excessRainMm: 0, observedDrhCms: 347.5 },
      { step: 5, excessRainMm: 0, observedDrhCms: 265.0 },
      { step: 6, excessRainMm: 0, observedDrhCms: 162.5 },
      { step: 7, excessRainMm: 0, observedDrhCms: 92.5 },
      { step: 8, excessRainMm: 0, observedDrhCms: 47.5 },
      { step: 9, excessRainMm: 0, observedDrhCms: 20.0 },
      { step: 10, excessRainMm: 0, observedDrhCms: 5.0 },
    ],
    designStormPulsesMm: [20, 35, 15],
  },
];

/**
 * Solves dense linear system A*x = b via Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(matrixA: number[][], vectorB: number[]): number[] {
  const n = vectorB.length;
  const A = matrixA.map((row, i) => [...row, vectorB[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(A[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(A[r][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = r;
      }
    }

    if (maxVal < 1e-12) {
      A[col][col] = 1e-10;
    } else if (pivotRow !== col) {
      const tmp = A[col];
      A[col] = A[pivotRow];
      A[pivotRow] = tmp;
    }

    const pivot = A[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = A[r][col] / pivot;
      if (Math.abs(factor) < 1e-15) continue;
      for (let c = col; c <= n; c++) {
        A[r][c] -= factor * A[col][c];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = A[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= A[i][j] * x[j];
    }
    x[i] = Math.abs(A[i][i]) > 1e-12 ? sum / A[i][i] : 0;
  }
  return x;
}

/**
 * Solves min 0.5 ||P*u - q||^2 + 0.5 * lambdaEff * ||D2*u||^2  s.t. u >= 0
 * via Nesterov accelerated projected gradient (FISTA).
 */
function solveNonNegativeRegularized(
  P: number[][],
  q: number[],
  K: number,
  lambdaRatio: number
): number[] {
  const N = P.length;
  // Build Normal matrix H = P^T P and rhs g = P^T q
  const H: number[][] = Array.from({ length: K }, () => new Array<number>(K).fill(0));
  const g = new Array<number>(K).fill(0);

  for (let i = 0; i < K; i++) {
    for (let n = 0; n < N; n++) {
      const pin = P[n][i];
      if (pin === 0) continue;
      g[i] += pin * q[n];
      for (let j = i; j < K; j++) {
        H[i][j] += pin * P[n][j];
      }
    }
  }
  for (let i = 0; i < K; i++) {
    for (let j = 0; j < i; j++) {
      H[i][j] = H[j][i];
    }
  }

  // Add second-difference curvature penalty λ_eff * D2^T D2 when lambdaRatio > 0
  let traceH = 0;
  for (let i = 0; i < K; i++) traceH += H[i][i];
  const avgDiag = K > 0 ? traceH / K : 1;
  const lambdaEff = Math.max(0, lambdaRatio) * avgDiag * 0.45;

  if (lambdaEff > 0 && K >= 3) {
    for (let r = 0; r < K - 2; r++) {
      const idx = [r, r + 1, r + 2];
      const w = [1, -2, 1];
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 3; b++) {
          H[idx[a]][idx[b]] += lambdaEff * w[a] * w[b];
        }
      }
    }
  }

  // Estimate Lipschitz constant L via power iteration (upper bound on max eigenvalue of H)
  let v = new Array<number>(K).fill(1 / Math.sqrt(Math.max(1, K)));
  let L = 1;
  for (let iter = 0; iter < 24; iter++) {
    const Hv = new Array<number>(K).fill(0);
    let norm2 = 0;
    for (let i = 0; i < K; i++) {
      let s = 0;
      for (let j = 0; j < K; j++) s += H[i][j] * v[j];
      Hv[i] = s;
      norm2 += s * s;
    }
    const norm = Math.sqrt(norm2);
    if (norm < 1e-12) break;
    L = norm;
    v = Hv.map((val) => val / norm);
  }
  const stepSize = 1 / Math.max(1e-6, L * 1.04);

  // Warm start from clamped unconstrained LS
  const unconstrained = solveLinearSystem(
    H.map((row, idx) => row.map((val, j) => val + (idx === j ? 1e-9 : 0))),
    g
  );
  let u = unconstrained.map((val) => Math.max(0, val));
  let y = [...u];
  let t = 1;

  for (let iter = 0; iter < 650; iter++) {
    const uNext = new Array<number>(K).fill(0);
    for (let i = 0; i < K; i++) {
      let grad = -g[i];
      for (let j = 0; j < K; j++) {
        grad += H[i][j] * y[j];
      }
      uNext[i] = Math.max(0, y[i] - stepSize * grad);
    }

    const tNext = 0.5 * (1 + Math.sqrt(1 + 4 * t * t));
    const beta = (t - 1) / tNext;
    let maxDiff = 0;
    for (let i = 0; i < K; i++) {
      const diff = Math.abs(uNext[i] - u[i]);
      if (diff > maxDiff) maxDiff = diff;
      y[i] = uNext[i] + beta * (uNext[i] - u[i]);
    }
    u = uNext;
    t = tNext;
    if (maxDiff < 1e-7) break;
  }

  return u;
}

/**
 * Derives a Unit Hydrograph via discrete deconvolution ([P]{U} = {Q}),
 * evaluates calibration metrics (NSE, R², RMSE, implied basin area),
 * computes S-Hydrograph duration conversion, and convolves any design storm.
 */
export function solveUnitHydrograph(config: UnitHydrographConfig): UnitHydrographResult {
  const dt = Math.max(0.05, Number.isFinite(config.timeStepHours) ? config.timeStepHours : 0.5);
  const unitDepthMm = config.unitDepthMm === 1 ? 1 : 10;
  const rows = config.calibrationRows.map((r, i) => ({
    step: i + 1,
    excessRainMm: Math.max(0, Number.isFinite(r.excessRainMm) ? r.excessRainMm : 0),
    observedDrhCms: Math.max(0, Number.isFinite(r.observedDrhCms) ? r.observedDrhCms : 0),
  }));

  const N = rows.length;
  let lastRainIdx = -1;
  let firstRainIdx = -1;
  for (let i = 0; i < N; i++) {
    if (rows[i].excessRainMm > 0) {
      if (firstRainIdx === -1) firstRainIdx = i;
      lastRainIdx = i;
    }
  }

  if (N === 0 || lastRainIdx === -1) {
    return {
      numRainPulses: 0,
      numUhOrdinates: 0,
      unitHydrograph: [],
      calibrationFit: [],
      designForecast: [],
      convertedUh: [],
      targetDurationHours: dt * Math.max(1, Math.round(config.targetDurationMultiplier || 1)),
      hasNegativeOrdinates: false,
      negativeCount: 0,
      sumUhCms: 0,
      impliedAreaKm2: 0,
      uhPeakCms: 0,
      uhPeakTimeHours: 0,
      equilibriumSCurveCms: 0,
      calibrationRmse: 0,
      calibrationNse: 0,
      calibrationR2: 0,
      calibrationPeakErrorPct: 0,
      calibrationVolumeBalancePct: 100,
      designTotalExcessMm: 0,
      designPeakCms: 0,
      designPeakTimeHours: 0,
      designVolumeMcm: 0,
      designPulseLabels: [],
      warning: 'Enter at least one positive excess rainfall pulse to derive a Unit Hydrograph.',
    };
  }

  const M = lastRainIdx + 1;
  const K = Math.max(1, N - M + 1);
  const pNorm = rows.slice(0, M).map((r) => r.excessRainMm / unitDepthMm);
  const qObs = rows.map((r) => r.observedDrhCms);

  // Build N x K discrete convolution matrix P
  const P: number[][] = Array.from({ length: N }, (_, n) =>
    Array.from({ length: K }, (_, k) => {
      const m = n - k;
      return m >= 0 && m < M ? pNorm[m] : 0;
    })
  );

  let uRaw: number[] = new Array<number>(K).fill(0);
  let warning: string | null = null;

  if (config.solver === 'forward-substitution') {
    const pFirst = pNorm[firstRainIdx];
    if (pFirst <= 0) {
      warning = 'First rainfall pulse is zero; falling back to Least-Squares deconvolution.';
    } else {
      for (let k = 0; k < K; k++) {
        const obsIdx = k + firstRainIdx;
        if (obsIdx >= N) break;
        let acc = qObs[obsIdx];
        const maxLag = Math.min(k, M - 1 - firstRainIdx);
        for (let j = 1; j <= maxLag; j++) {
          acc -= pNorm[firstRainIdx + j] * uRaw[k - j];
        }
        uRaw[k] = acc / pFirst;
      }
    }
  } else if (config.solver === 'nnls') {
    uRaw = solveNonNegativeRegularized(P, qObs, K, config.regularizationLambda);
  } else {
    // Standard Least-Squares Normal Equations: (P^T P) U = P^T Q
    const PtP: number[][] = Array.from({ length: K }, () => new Array<number>(K).fill(0));
    const PtQ = new Array<number>(K).fill(0);
    for (let i = 0; i < K; i++) {
      for (let n = 0; n < N; n++) {
        const pni = P[n][i];
        if (pni === 0) continue;
        PtQ[i] += pni * qObs[n];
        for (let j = i; j < K; j++) {
          PtP[i][j] += pni * P[n][j];
        }
      }
    }
    for (let i = 0; i < K; i++) {
      for (let j = 0; j < i; j++) {
        PtP[i][j] = PtP[j][i];
      }
    }
    uRaw = solveLinearSystem(PtP, PtQ);
  }

  // Clean tiny floating-point noise around zero
  const uVec = uRaw.map((val) => (Math.abs(val) < 1e-9 ? 0 : val));
  const negativeCount = uVec.filter((val) => val < -1e-6).length;
  const hasNegativeOrdinates = negativeCount > 0;
  if (hasNegativeOrdinates && !warning) {
    warning = `Unconstrained deconvolution produced ${negativeCount} negative ordinate${
      negativeCount > 1 ? 's' : ''
    } due to observation noise. Switch to NNLS (Non-Negative) solver for a physically non-negative Unit Hydrograph.`;
  }

  // Build Unit Hydrograph + S-Curve table
  let sAccum = 0;
  let uhPeakCms = -Infinity;
  let uhPeakTimeHours = 0;
  const unitHydrograph: DerivedUhOrdinate[] = uVec.map((ord, idx) => {
    sAccum += ord;
    const t = Number(((idx + 1) * dt).toFixed(3));
    if (ord > uhPeakCms) {
      uhPeakCms = ord;
      uhPeakTimeHours = t;
    }
    return {
      index: idx + 1,
      timeHours: t,
      ordinateCms: ord,
      sCurveCms: sAccum,
    };
  });

  const sumUhCms = uVec.reduce((a, b) => a + b, 0);
  // Volume of 1 unit depth: (ΣU * Δt * 3600) m³ = A (m²) * (unitDepthMm / 1000)
  // => A (km²) = (ΣU * Δt * 3600) / ((unitDepthMm / 1000) * 1e6) = (ΣU * Δt * 3.6) / unitDepthMm
  const impliedAreaKm2 = Math.max(0, (sumUhCms * dt * 3.6) / unitDepthMm);

  // Reconstruct calibration DRH and compute goodness-of-fit metrics
  const calibrationFit: CalibrationFitStep[] = rows.map((row, n) => {
    let qSim = 0;
    for (let k = 0; k < K; k++) {
      qSim += P[n][k] * uVec[k];
    }
    return {
      step: row.step,
      timeHours: Number((row.step * dt).toFixed(3)),
      excessRainMm: row.excessRainMm,
      observedCms: row.observedDrhCms,
      reconstructedCms: qSim,
      residualCms: row.observedDrhCms - qSim,
    };
  });

  const meanObs = qObs.reduce((a, b) => a + b, 0) / N;
  const meanSim = calibrationFit.reduce((a, b) => a + b.reconstructedCms, 0) / N;
  let sse = 0;
  let sst = 0;
  let cov = 0;
  let varSim = 0;
  let maxObs = 0;
  let maxSim = 0;
  let sumObs = 0;
  let sumSim = 0;

  for (const step of calibrationFit) {
    sse += step.residualCms * step.residualCms;
    sst += Math.pow(step.observedCms - meanObs, 2);
    cov += (step.observedCms - meanObs) * (step.reconstructedCms - meanSim);
    varSim += Math.pow(step.reconstructedCms - meanSim, 2);
    if (step.observedCms > maxObs) maxObs = step.observedCms;
    if (step.reconstructedCms > maxSim) maxSim = step.reconstructedCms;
    sumObs += step.observedCms;
    sumSim += step.reconstructedCms;
  }

  const calibrationRmse = Math.sqrt(sse / N);
  const calibrationNse = sst > 1e-9 ? 1 - sse / sst : 1;
  const calibrationR2 = sst > 1e-9 && varSim > 1e-9 ? (cov * cov) / (sst * varSim) : 1;
  const calibrationPeakErrorPct = maxObs > 1e-9 ? ((maxSim - maxObs) / maxObs) * 100 : 0;
  const calibrationVolumeBalancePct = sumObs > 1e-9 ? (sumSim / sumObs) * 100 : 100;

  // S-Hydrograph Duration Conversion: D -> D' = r * Δt
  const rMult = Math.max(1, Math.min(8, Math.round(config.targetDurationMultiplier || 2)));
  const targetDurationHours = Number((rMult * dt).toFixed(3));
  const convLength = K + rMult - 1;
  const sExtended: number[] = [];
  for (let i = 0; i < convLength; i++) {
    sExtended.push(i < K ? unitHydrograph[i].sCurveCms : sumUhCms);
  }
  const convertedUh: DurationConvertedStep[] = sExtended.map((sVal, i) => {
    const lagged = i - rMult >= 0 ? sExtended[i - rMult] : 0;
    return {
      step: i + 1,
      timeHours: Number(((i + 1) * dt).toFixed(3)),
      sCurveCms: sVal,
      laggedSCurveCms: lagged,
      convertedUhCms: (sVal - lagged) / rMult,
    };
  });

  // Design / Forecast Storm Convolution using derived Unit Hydrograph
  const designPulses = config.designStormPulsesMm.map((v) => Math.max(0, Number.isFinite(v) ? v : 0));
  const Md = Math.max(1, designPulses.length);
  const Nd = K + Md - 1;
  const designForecast: DesignForecastStep[] = [];
  let designPeakCms = 0;
  let designPeakTimeHours = 0;
  let designSumQ = 0;

  for (let n = 0; n < Nd; n++) {
    const pulseContributions: number[] = [];
    let qTot = 0;
    for (let m = 0; m < Md; m++) {
      const kIdx = n - m;
      const contrib = kIdx >= 0 && kIdx < K ? (designPulses[m] / unitDepthMm) * uVec[kIdx] : 0;
      pulseContributions.push(contrib);
      qTot += contrib;
    }
    const t = Number(((n + 1) * dt).toFixed(3));
    if (qTot > designPeakCms) {
      designPeakCms = qTot;
      designPeakTimeHours = t;
    }
    designSumQ += qTot;
    designForecast.push({
      step: n + 1,
      timeHours: t,
      designPulseMm: n < Md ? designPulses[n] : 0,
      pulseContributions,
      totalDirectRunoffCms: qTot,
    });
  }

  const designTotalExcessMm = designPulses.reduce((a, b) => a + b, 0);
  const designVolumeMcm = (designSumQ * dt * 3600) / 1e6;

  return {
    numRainPulses: M,
    numUhOrdinates: K,
    unitHydrograph,
    calibrationFit,
    designForecast,
    convertedUh,
    targetDurationHours,
    hasNegativeOrdinates,
    negativeCount,
    sumUhCms,
    impliedAreaKm2,
    uhPeakCms: Number.isFinite(uhPeakCms) ? uhPeakCms : 0,
    uhPeakTimeHours,
    equilibriumSCurveCms: sumUhCms,
    calibrationRmse,
    calibrationNse,
    calibrationR2,
    calibrationPeakErrorPct,
    calibrationVolumeBalancePct,
    designTotalExcessMm,
    designPeakCms,
    designPeakTimeHours,
    designVolumeMcm,
    designPulseLabels: designPulses.map((p, idx) => `Pulse ${idx + 1} (${p.toFixed(1)} mm)`),
    warning,
  };
}

/**
 * Parses pasted CSV/TSV calibration rows:
 * Accepts 2 columns (ExcessRain, ObservedDRH) or 3 columns (Step/Time, ExcessRain, ObservedDRH).
 */
export function parseUhCalibrationPaste(rawText: string): UhCalibrationRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const parsed: UhCalibrationRow[] = [];

  for (const line of lines) {
    const tokens = line.split(/[\t,;]+|\s+/).map((t) => Number(t.trim()));
    if (tokens.some((n) => !Number.isFinite(n))) continue;
    if (tokens.length >= 3) {
      parsed.push({
        step: parsed.length + 1,
        excessRainMm: Math.max(0, tokens[1]),
        observedDrhCms: Math.max(0, tokens[2]),
      });
    } else if (tokens.length === 2) {
      parsed.push({
        step: parsed.length + 1,
        excessRainMm: Math.max(0, tokens[0]),
        observedDrhCms: Math.max(0, tokens[1]),
      });
    }
  }
  return parsed;
}
