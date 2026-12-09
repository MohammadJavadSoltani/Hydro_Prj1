export type AmcCondition = 'I' | 'II' | 'III';

export interface LandUseRow {
  id: string;
  label: string;
  areaFraction: number; // relative weight or area (km²)
  cnII: number; // AMC II Curve Number (30..98)
}

export interface ScsConvolutionConfig {
  watershedAreaKm2: number;
  timeStepHours: number; // Δt (h)
  timeOfConcentrationHours: number; // t_c (h)
  amc: AmcCondition;
  initialAbstractionRatio: number; // λ (0.20 standard, 0.05 modern NRCS)
  landUses: LandUseRow[];
  stormPulsesMm: number[]; // incremental rainfall per Δt (mm)
}

export interface ConvolutionStep {
  step: number;
  timeHours: number;
  rainfallMm: number;
  cumulativeRainMm: number;
  cumulativeRunoffMm: number;
  excessRainfallMm: number; // incremental Q_m (mm)
  unitHydrographCmsPerCm: number; // U_n (m³/s per 1 cm excess)
  pulseContributions: number[]; // contribution of each storm pulse m to step n (m³/s)
  totalDirectRunoffCms: number; // Q_n (m³/s)
}

export interface ScsConvolutionResult {
  compositeCnII: number;
  adjustedCn: number;
  potentialRetentionMm: number; // S (mm)
  initialAbstractionMm: number; // I_a (mm)
  totalRainfallMm: number;
  totalRunoffDepthMm: number;
  runoffRatio: number;
  lagTimeHours: number; // t_L = 0.6 * t_c
  uhTimeToPeakHours: number; // T_p = Δt/2 + t_L
  uhPeakCmsPerCm: number; // q_p = 2.08 * A / T_p (for 1 cm excess in SI)
  peakDirectRunoffCms: number;
  peakTimeHours: number;
  steps: ConvolutionStep[];
  pulseLabels: string[];
}

export const DEFAULT_SCS_CONFIG: ScsConvolutionConfig = {
  watershedAreaKm2: 84,
  timeStepHours: 1.0,
  timeOfConcentrationHours: 3.5,
  amc: 'II',
  initialAbstractionRatio: 0.2,
  landUses: [
    { id: 'lu-1', label: 'Urban Residential (Medium)', areaFraction: 28, cnII: 82 },
    { id: 'lu-2', label: 'Cultivated Agriculture', areaFraction: 34, cnII: 74 },
    { id: 'lu-3', label: 'Foothill Rangeland', areaFraction: 22, cnII: 68 },
  ],
  stormPulsesMm: [14, 34, 48, 22],
};

// Standard USDA NRCS Dimensionless Unit Hydrograph ratios (t/Tp -> q/qp)
const SCS_DIMLESS_POINTS: [number, number][] = [
  [0.0, 0.0],
  [0.2, 0.1],
  [0.4, 0.31],
  [0.6, 0.66],
  [0.8, 0.93],
  [1.0, 1.0],
  [1.2, 0.93],
  [1.4, 0.78],
  [1.6, 0.56],
  [1.8, 0.39],
  [2.0, 0.28],
  [2.2, 0.207],
  [2.4, 0.147],
  [2.6, 0.107],
  [2.8, 0.077],
  [3.0, 0.055],
  [3.4, 0.029],
  [3.8, 0.015],
  [4.2, 0.008],
  [4.6, 0.004],
  [5.0, 0.0],
];

function interpolateScsDimless(ratio: number): number {
  if (ratio <= 0 || ratio >= 5.0) return 0;
  for (let i = 1; i < SCS_DIMLESS_POINTS.length; i++) {
    const [t0, q0] = SCS_DIMLESS_POINTS[i - 1];
    const [t1, q1] = SCS_DIMLESS_POINTS[i];
    if (ratio <= t1) {
      const f = (ratio - t0) / (t1 - t0);
      return q0 + f * (q1 - q0);
    }
  }
  return 0;
}

/**
 * Adjusts AMC II Curve Number to Dry (AMC I) or Wet (AMC III) conditions
 * using Chow, Maidment & Mays equations (Eq. 5.5.3 / 5.5.4).
 */
export function adjustCurveNumberForAmc(cnII: number, amc: AmcCondition): number {
  const clamped = Math.max(30, Math.min(99, cnII));
  if (amc === 'II') return clamped;
  if (amc === 'I') {
    return (4.2 * clamped) / (10 - 0.058 * clamped);
  }
  return (23 * clamped) / (10 + 0.13 * clamped);
}

/**
 * Computes SCS-CN excess rainfall hyetograph and performs discrete linear convolution
 * with the SCS Dimensionless Synthetic Unit Hydrograph (per 1 cm excess rainfall).
 */
export function solveScsConvolution(config: ScsConvolutionConfig): ScsConvolutionResult {
  const area = Math.max(0.5, config.watershedAreaKm2);
  const dt = Math.max(0.25, config.timeStepHours);
  const tc = Math.max(0.5, config.timeOfConcentrationHours);
  const lambda = Math.max(0.01, Math.min(0.4, config.initialAbstractionRatio));

  const totalWeight = config.landUses.reduce((acc, r) => acc + Math.max(0, r.areaFraction), 0);
  const compositeCnII =
    totalWeight > 0
      ? config.landUses.reduce((acc, r) => acc + Math.max(0, r.areaFraction) * Math.max(30, Math.min(99, r.cnII)), 0) /
        totalWeight
      : 75;

  const adjustedCn = adjustCurveNumberForAmc(compositeCnII, config.amc);
  const potentialRetentionMm = (25400 / adjustedCn) - 254;
  const initialAbstractionMm = lambda * potentialRetentionMm;

  // Compute incremental SCS excess rainfall via cumulative Q(P) differencing
  const stormPulses = config.stormPulsesMm.map((p) => Math.max(0, Number.isFinite(p) ? p : 0));
  const cumulativeRains: number[] = [];
  const cumulativeRunoffs: number[] = [];
  const excessPulsesMm: number[] = [];

  let cumP = 0;
  let prevQ = 0;
  for (const p of stormPulses) {
    cumP += p;
    const cumQ =
      cumP > initialAbstractionMm
        ? Math.pow(cumP - initialAbstractionMm, 2) / (cumP - initialAbstractionMm + potentialRetentionMm)
        : 0;
    cumulativeRains.push(cumP);
    cumulativeRunoffs.push(cumQ);
    excessPulsesMm.push(Math.max(0, cumQ - prevQ));
    prevQ = cumQ;
  }

  // SCS Synthetic Unit Hydrograph for 1 cm excess rainfall:
  // t_L = 0.6 * t_c, T_p = Δt / 2 + t_L, q_p = 2.08 * A / T_p (m³/s per cm)
  const lagTimeHours = 0.6 * tc;
  const uhTimeToPeakHours = dt / 2 + lagTimeHours;
  const uhPeakCmsPerCm = (2.08 * area) / uhTimeToPeakHours;

  const uhLength = Math.max(5, Math.min(40, Math.ceil((5.0 * uhTimeToPeakHours) / dt)));
  const rawUh: number[] = [];
  for (let i = 0; i <= uhLength; i++) {
    const t = i * dt;
    rawUh.push(uhPeakCmsPerCm * interpolateScsDimless(t / uhTimeToPeakHours));
  }

  // Normalize UH ordinates slightly so discrete sum matches exact 1 cm basin volume:
  // Vol(1 cm) = A (km²) * 10⁶ m² * 0.01 m = 10,000 * A m³; ΣU * (dt * 3600) = 10,000 * A
  const targetUhSum = (10000 * area) / (dt * 3600);
  const rawSum = rawUh.reduce((a, b) => a + b, 0);
  const normFactor = rawSum > 0 ? targetUhSum / rawSum : 1;
  const unitHydrograph = rawUh.map((u) => u * normFactor);

  const M = excessPulsesMm.length;
  const totalSteps = Math.max(uhLength, uhLength + Math.max(0, M - 1));

  // Discrete linear convolution: Q_n = Σ_{m=0}^{M-1} (P_excess_m / 10 cm) * U_{n - m}
  // Note: 1 cm = 10 mm, so excess in cm = excessPulsesMm[m] / 10
  const steps: ConvolutionStep[] = [];
  let peakDirectRunoffCms = 0;
  let peakTimeHours = 0;

  for (let n = 0; n <= totalSteps; n++) {
    const pulseContributions: number[] = [];
    let qTotal = 0;

    for (let m = 0; m < M; m++) {
      const uhIdx = n - m;
      const uOrd = uhIdx >= 0 && uhIdx < unitHydrograph.length ? unitHydrograph[uhIdx] : 0;
      const contrib = (excessPulsesMm[m] / 10) * uOrd;
      pulseContributions.push(contrib);
      qTotal += contrib;
    }

    const tHours = Number((n * dt).toFixed(2));
    if (qTotal > peakDirectRunoffCms) {
      peakDirectRunoffCms = qTotal;
      peakTimeHours = tHours;
    }

    steps.push({
      step: n,
      timeHours: tHours,
      rainfallMm: n < M ? stormPulses[n] : 0,
      cumulativeRainMm: n < M ? cumulativeRains[n] : cumP,
      cumulativeRunoffMm: n < M ? cumulativeRunoffs[n] : prevQ,
      excessRainfallMm: n < M ? excessPulsesMm[n] : 0,
      unitHydrographCmsPerCm: n < unitHydrograph.length ? unitHydrograph[n] : 0,
      pulseContributions,
      totalDirectRunoffCms: qTotal,
    });
  }

  return {
    compositeCnII,
    adjustedCn,
    potentialRetentionMm,
    initialAbstractionMm,
    totalRainfallMm: cumP,
    totalRunoffDepthMm: prevQ,
    runoffRatio: cumP > 0 ? prevQ / cumP : 0,
    lagTimeHours,
    uhTimeToPeakHours,
    uhPeakCmsPerCm: Math.max(...unitHydrograph, 0),
    peakDirectRunoffCms,
    peakTimeHours,
    steps,
    pulseLabels: excessPulsesMm.map((ex, idx) => `Pulse ${idx + 1} (${ex.toFixed(1)} mm)`),
  };
}
