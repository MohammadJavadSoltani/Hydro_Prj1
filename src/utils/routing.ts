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
