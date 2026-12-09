export interface SoilPreset {
  id: string;
  name: string;
  // Horton parameters
  f0: number; // initial capacity (mm/h)
  fc: number; // ultimate capacity (mm/h)
  k: number; // decay constant (1/h)
  // Green-Ampt parameters (Rawls et al., 1983)
  K: number; // saturated hydraulic conductivity (mm/h)
  psi: number; // wetting front capillary suction head (mm)
  thetaS: number; // effective porosity (cm³/cm³)
  thetaI: number; // initial moisture content (cm³/cm³)
  // Philip parameters
  sorptivity: number; // S (mm / h^0.5)
  transmissivityA: number; // A (mm/h)
}

export const SOIL_PRESETS: SoilPreset[] = [
  {
    id: 'sandy-loam',
    name: 'Sandy Loam (Alluvial Terrace)',
    f0: 76,
    fc: 11,
    k: 1.8,
    K: 10.9,
    psi: 110.1,
    thetaS: 0.412,
    thetaI: 0.18,
    sorptivity: 36,
    transmissivityA: 9.5,
  },
  {
    id: 'silt-loam',
    name: 'Silt Loam (Chow Benchmark)',
    f0: 54,
    fc: 6.5,
    k: 1.5,
    K: 6.5,
    psi: 166.8,
    thetaS: 0.486,
    thetaI: 0.24,
    sorptivity: 28,
    transmissivityA: 5.8,
  },
  {
    id: 'clay-loam',
    name: 'Clay Loam (Foothill Basin)',
    f0: 32,
    fc: 1.5,
    k: 2.1,
    K: 1.0,
    psi: 208.8,
    thetaS: 0.309,
    thetaI: 0.16,
    sorptivity: 14,
    transmissivityA: 1.1,
  },
  {
    id: 'sand',
    name: 'Coarse Sand (Permeable Bed)',
    f0: 140,
    fc: 38,
    k: 1.2,
    K: 117.8,
    psi: 49.5,
    thetaS: 0.417,
    thetaI: 0.12,
    sorptivity: 72,
    transmissivityA: 55,
  },
  {
    id: 'silty-clay',
    name: 'Silty Clay (Low Permeability)',
    f0: 18,
    fc: 0.5,
    k: 2.6,
    K: 0.5,
    psi: 292.2,
    thetaS: 0.423,
    thetaI: 0.28,
    sorptivity: 9,
    transmissivityA: 0.5,
  },
];

export interface InfiltrationConfig {
  durationHours: number;
  timeStepHours: number;
  stormIntensity: number; // uniform rainfall intensity i (mm/h) for ponding analysis
  // Horton
  f0: number; // mm/h
  fc: number; // mm/h
  k: number; // 1/h
  // Green-Ampt
  K: number; // mm/h
  psi: number; // mm
  thetaS: number; // 0..1
  thetaI: number; // 0..1
  // Philip
  sorptivity: number; // mm/h^0.5
  transmissivityA: number; // mm/h
}

export interface InfiltrationStep {
  timeHours: number;
  hortonRate: number; // mm/h
  hortonCum: number; // mm
  greenAmptRate: number; // mm/h
  greenAmptCum: number; // mm
  philipRate: number; // mm/h
  philipCum: number; // mm
  stormIntensity: number; // mm/h
  greenAmptExcessRate: number; // mm/h
  hortonExcessRate: number; // mm/h
}

export interface InfiltrationResult {
  steps: InfiltrationStep[];
  deltaTheta: number;
  psiDeltaTheta: number; // mm
  greenAmptPondingTimeHours: number | null; // null if i <= K
  greenAmptPondingDepthMm: number | null;
  totalStormDepthMm: number;
  hortonTotalInfilMm: number;
  greenAmptTotalInfilMm: number;
  philipTotalInfilMm: number;
  greenAmptExcessMm: number;
  hortonExcessMm: number;
}

/**
 * Solves Green-Ampt implicit cumulative infiltration F(t) for continuous ponding:
 *   F - psi*dTheta * ln(1 + F / (psi*dTheta)) = K * t
 * using Newton-Raphson iteration.
 */
export function solveGreenAmptCumulative(tHours: number, K: number, psiDeltaTheta: number): number {
  if (tHours <= 0 || K <= 0) return 0;
  if (psiDeltaTheta <= 1e-9) return K * tHours;

  const rhs = K * tHours;
  // Robust analytical upper-bound initial guess
  let F = Math.max(rhs + Math.sqrt(2 * K * psiDeltaTheta * tHours), 1e-6);

  for (let iter = 0; iter < 40; iter++) {
    const ratio = F / psiDeltaTheta;
    const g = F - psiDeltaTheta * Math.log(1 + ratio) - rhs;
    const dg = ratio / (1 + ratio); // 1 - 1/(1 + F/M)
    if (Math.abs(dg) < 1e-12) break;
    const nextF = Math.max(1e-9, F - g / dg);
    if (Math.abs(nextF - F) < 1e-8) {
      F = nextF;
      break;
    }
    F = nextF;
  }
  return F;
}

export function solveInfiltrationModels(config: InfiltrationConfig): InfiltrationResult {
  const dt = Math.max(0.05, config.timeStepHours);
  const duration = Math.max(dt, config.durationHours);
  const count = Math.min(200, Math.round(duration / dt));

  const f0 = Math.max(0, config.f0);
  const fc = Math.max(0, Math.min(f0, config.fc));
  const k = Math.max(1e-4, config.k);

  const K = Math.max(1e-4, config.K);
  const psi = Math.max(0, config.psi);
  const deltaTheta = Math.max(0.01, config.thetaS - config.thetaI);
  const psiDeltaTheta = psi * deltaTheta;
  const i = Math.max(0, config.stormIntensity);

  // Green-Ampt ponding depth and ponding time under constant rainfall intensity i > K:
  // F_p = (K * psi * deltaTheta) / (i - K),  t_p = F_p / i
  let greenAmptPondingDepthMm: number | null = null;
  let greenAmptPondingTimeHours: number | null = null;
  if (i > K + 1e-6) {
    greenAmptPondingDepthMm = (K * psiDeltaTheta) / (i - K);
    greenAmptPondingTimeHours = greenAmptPondingDepthMm / i;
  }

  const S = Math.max(0, config.sorptivity);
  const A = Math.max(0, config.transmissivityA);

  const steps: InfiltrationStep[] = [];
  let hortonExcessMm = 0;
  let greenAmptExcessMm = 0;

  for (let idx = 0; idx <= count; idx++) {
    const t = Number((idx * dt).toFixed(4));

    // 1. Horton
    const hortonRate = fc + (f0 - fc) * Math.exp(-k * t);
    const hortonCum = fc * t + ((f0 - fc) / k) * (1 - Math.exp(-k * t));

    // 2. Green-Ampt (continuous ponding capacity curve)
    const greenAmptCum = solveGreenAmptCumulative(t, K, psiDeltaTheta);
    const greenAmptRate =
      t <= 1e-9
        ? Math.min(f0 * 2.5, K * (1 + psiDeltaTheta / Math.max(0.5, solveGreenAmptCumulative(dt * 0.25, K, psiDeltaTheta))))
        : K * (1 + psiDeltaTheta / Math.max(1e-6, greenAmptCum));

    // 3. Philip's two-term equation
    const philipCum = S * Math.sqrt(t) + A * t;
    const philipRate =
      t <= 1e-9
        ? Math.min(f0 * 2.5, 0.5 * S / Math.sqrt(dt * 0.25) + A)
        : 0.5 * S / Math.sqrt(t) + A;

    const hortonExcessRate = Math.max(0, i - hortonRate);
    // Actual Green-Ampt excess under constant storm i: zero before t_p
    const greenAmptExcessRate =
      greenAmptPondingTimeHours !== null && t >= greenAmptPondingTimeHours
        ? Math.max(0, i - greenAmptRate)
        : 0;

    if (idx > 0) {
      const prev = steps[idx - 1];
      hortonExcessMm += 0.5 * (prev.hortonExcessRate + hortonExcessRate) * dt;
      greenAmptExcessMm += 0.5 * (prev.greenAmptExcessRate + greenAmptExcessRate) * dt;
    }

    steps.push({
      timeHours: t,
      hortonRate,
      hortonCum,
      greenAmptRate,
      greenAmptCum,
      philipRate,
      philipCum,
      stormIntensity: i,
      greenAmptExcessRate,
      hortonExcessRate,
    });
  }

  const last = steps[steps.length - 1];

  return {
    steps,
    deltaTheta,
    psiDeltaTheta,
    greenAmptPondingTimeHours,
    greenAmptPondingDepthMm,
    totalStormDepthMm: i * duration,
    hortonTotalInfilMm: last?.hortonCum ?? 0,
    greenAmptTotalInfilMm: last?.greenAmptCum ?? 0,
    philipTotalInfilMm: last?.philipCum ?? 0,
    greenAmptExcessMm,
    hortonExcessMm,
  };
}
