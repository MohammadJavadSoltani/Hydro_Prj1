export type ChannelShape = 'trapezoidal' | 'rectangular' | 'triangular' | 'circular';

export interface ChannelConfig {
  shape: ChannelShape;
  dischargeCms: number; // Q (m³/s)
  bottomWidthM: number; // b (m) — used for trapezoidal/rectangular
  sideSlopeZ: number; // z (H:1V) — used for trapezoidal/triangular
  diameterM: number; // D (m) — used for circular
  manningN: number; // Manning's roughness coefficient n
  bedSlope: number; // S₀ (m/m)
}

export interface SectionGeometry {
  areaM2: number;
  wettedPerimeterM: number;
  topWidthM: number;
  hydraulicRadiusM: number;
  hydraulicDepthM: number;
}

export interface EnergyCurvePoint {
  depthM: number;
  energyM: number;
}

export interface HydraulicsResult {
  normalDepthM: number;
  criticalDepthM: number;
  normalGeom: SectionGeometry;
  velocityMs: number;
  froudeNumber: number;
  flowRegime: 'Subcritical' | 'Critical' | 'Supercritical';
  specificEnergyM: number;
  criticalEnergyM: number;
  criticalSlope: number;
  sequentDepthM: number | null; // conjugate depth y₂ if supercritical hydraulic jump possible
  jumpEnergyLossM: number | null;
  energyCurve: EnergyCurvePoint[];
  exceedsCircularCapacity: boolean;
}

export const DEFAULT_CHANNEL_CONFIG: ChannelConfig = {
  shape: 'trapezoidal',
  dischargeCms: 18.5,
  bottomWidthM: 4.0,
  sideSlopeZ: 1.5,
  diameterM: 2.4,
  manningN: 0.018,
  bedSlope: 0.0012,
};

export const MANNING_PRESETS: { label: string; n: number }[] = [
  { label: 'Smooth Concrete Canal', n: 0.013 },
  { label: 'Finished Stone Masonry', n: 0.018 },
  { label: 'Clean Earth Channel', n: 0.025 },
  { label: 'Natural Gravel River', n: 0.035 },
  { label: 'Cobble Mountain Stream', n: 0.048 },
];

const GRAVITY = 9.80665;

export function computeSectionGeometry(y: number, config: ChannelConfig): SectionGeometry {
  const depth = Math.max(1e-5, y);

  if (config.shape === 'rectangular') {
    const b = Math.max(0.1, config.bottomWidthM);
    const A = b * depth;
    const P = b + 2 * depth;
    const T = b;
    return { areaM2: A, wettedPerimeterM: P, topWidthM: T, hydraulicRadiusM: A / P, hydraulicDepthM: A / T };
  }

  if (config.shape === 'triangular') {
    const z = Math.max(0.1, config.sideSlopeZ);
    const A = z * depth * depth;
    const P = 2 * depth * Math.sqrt(1 + z * z);
    const T = 2 * z * depth;
    return { areaM2: A, wettedPerimeterM: P, topWidthM: T, hydraulicRadiusM: A / P, hydraulicDepthM: A / T };
  }

  if (config.shape === 'circular') {
    const D = Math.max(0.2, config.diameterM);
    const clampedY = Math.min(D * 0.995, depth);
    const cosArg = Math.max(-1, Math.min(1, 1 - (2 * clampedY) / D));
    const theta = 2 * Math.acos(cosArg); // central angle in radians
    const A = ((D * D) / 8) * (theta - Math.sin(theta));
    const P = (D / 2) * theta;
    const T = Math.max(1e-4, D * Math.sin(theta / 2));
    return { areaM2: A, wettedPerimeterM: P, topWidthM: T, hydraulicRadiusM: A / P, hydraulicDepthM: A / T };
  }

  // Trapezoidal
  const b = Math.max(0.1, config.bottomWidthM);
  const z = Math.max(0, config.sideSlopeZ);
  const A = (b + z * depth) * depth;
  const P = b + 2 * depth * Math.sqrt(1 + z * z);
  const T = b + 2 * z * depth;
  return { areaM2: A, wettedPerimeterM: P, topWidthM: T, hydraulicRadiusM: A / P, hydraulicDepthM: A / T };
}

function manningDischarge(y: number, config: ChannelConfig): number {
  const g = computeSectionGeometry(y, config);
  const n = Math.max(0.005, config.manningN);
  const s = Math.max(1e-6, config.bedSlope);
  return (1 / n) * g.areaM2 * Math.pow(g.hydraulicRadiusM, 2 / 3) * Math.sqrt(s);
}

/**
 * Solves normal depth y_n and critical depth y_c using safeguarded bisection + secant refinement.
 */
export function solveOpenChannelHydraulics(config: ChannelConfig): HydraulicsResult {
  const Q = Math.max(0.01, config.dischargeCms);
  const n = Math.max(0.005, config.manningN);

  let exceedsCircularCapacity = false;
  let normalDepthM = 1.0;

  if (config.shape === 'circular') {
    const D = Math.max(0.2, config.diameterM);
    const maxCapY = D * 0.938; // Peak Manning discharge in circular conduit occurs near y/D = 0.938
    const maxCapQ = manningDischarge(maxCapY, config);
    if (Q >= maxCapQ) {
      exceedsCircularCapacity = true;
      normalDepthM = maxCapY;
    } else {
      let lo = 1e-4;
      let hi = maxCapY;
      for (let i = 0; i < 60; i++) {
        const mid = 0.5 * (lo + hi);
        if (manningDischarge(mid, config) < Q) lo = mid;
        else hi = mid;
      }
      normalDepthM = 0.5 * (lo + hi);
    }
  } else {
    let lo = 1e-4;
    let hi = 2.0;
    while (manningDischarge(hi, config) < Q && hi < 200) {
      hi *= 2;
    }
    for (let i = 0; i < 65; i++) {
      const mid = 0.5 * (lo + hi);
      if (manningDischarge(mid, config) < Q) lo = mid;
      else hi = mid;
    }
    normalDepthM = 0.5 * (lo + hi);
  }

  // Critical depth: Q² * T / (g * A³) = 1  =>  A³ / T = Q² / g
  const critTarget = (Q * Q) / GRAVITY;
  const critFn = (y: number) => {
    const gm = computeSectionGeometry(y, config);
    return Math.pow(gm.areaM2, 3) / gm.topWidthM;
  };

  let cLo = 1e-4;
  let cHi = config.shape === 'circular' ? Math.max(0.2, config.diameterM) * 0.985 : 2.0;
  if (config.shape !== 'circular') {
    while (critFn(cHi) < critTarget && cHi < 200) {
      cHi *= 2;
    }
  }
  for (let i = 0; i < 65; i++) {
    const mid = 0.5 * (cLo + cHi);
    if (critFn(mid) < critTarget) cLo = mid;
    else cHi = mid;
  }
  const criticalDepthM = 0.5 * (cLo + cHi);

  const normalGeom = computeSectionGeometry(normalDepthM, config);
  const critGeom = computeSectionGeometry(criticalDepthM, config);

  const velocityMs = Q / normalGeom.areaM2;
  const froudeNumber = velocityMs / Math.sqrt(GRAVITY * normalGeom.hydraulicDepthM);

  const flowRegime: HydraulicsResult['flowRegime'] =
    Math.abs(froudeNumber - 1) < 0.03 ? 'Critical' : froudeNumber < 1 ? 'Subcritical' : 'Supercritical';

  const specificEnergyM = normalDepthM + (velocityMs * velocityMs) / (2 * GRAVITY);
  const vCrit = Q / critGeom.areaM2;
  const criticalEnergyM = criticalDepthM + (vCrit * vCrit) / (2 * GRAVITY);

  // Critical slope S_c: Manning slope required to sustain y_c as normal depth
  const criticalSlope = Math.pow((Q * n) / (critGeom.areaM2 * Math.pow(critGeom.hydraulicRadiusM, 2 / 3)), 2);

  // Belanger sequent depth y₂ (exact for rectangular, strong hydraulic approximation for wide channels)
  let sequentDepthM: number | null = null;
  let jumpEnergyLossM: number | null = null;
  if (froudeNumber > 1.03) {
    sequentDepthM = 0.5 * normalDepthM * (Math.sqrt(1 + 8 * froudeNumber * froudeNumber) - 1);
    const g2 = computeSectionGeometry(sequentDepthM, config);
    const v2 = Q / g2.areaM2;
    const e2 = sequentDepthM + (v2 * v2) / (2 * GRAVITY);
    jumpEnergyLossM = Math.max(0, specificEnergyM - e2);
  }

  // Generate Specific Energy Curve E(y) around y_c and y_n
  const maxPlotDepth = Math.min(
    config.shape === 'circular' ? config.diameterM * 0.96 : Math.max(normalDepthM, criticalDepthM) * 2.4,
    Math.max(normalDepthM, criticalDepthM) * 2.4
  );
  const minPlotDepth = Math.max(0.08, criticalDepthM * 0.28);
  const energyCurve: EnergyCurvePoint[] = [];
  const sampleCount = 48;

  for (let i = 0; i <= sampleCount; i++) {
    const y = minPlotDepth + (i / sampleCount) * (maxPlotDepth - minPlotDepth);
    const gm = computeSectionGeometry(y, config);
    const v = Q / gm.areaM2;
    const E = y + (v * v) / (2 * GRAVITY);
    if (E <= criticalEnergyM * 3.2) {
      energyCurve.push({ depthM: y, energyM: E });
    }
  }

  return {
    normalDepthM,
    criticalDepthM,
    normalGeom,
    velocityMs,
    froudeNumber,
    flowRegime,
    specificEnergyM,
    criticalEnergyM,
    criticalSlope,
    sequentDepthM,
    jumpEnergyLossM,
    energyCurve,
    exceedsCircularCapacity,
  };
}
