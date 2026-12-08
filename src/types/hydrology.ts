export type UnitSystem = 'US' | 'SI';

export type RainfallInputMode = 'depth' | 'intensity' | 'cumulative';

export type BaseflowMethod =
  | 'constant'
  | 'straight-line'
  | 'fixed-base'
  | 'variable-slope'
  | 'custom';

export interface DataRowInput {
  id: string;
  timeLabel: string;
  rainfallInput: number | null;
  streamflow: number;
  customBaseflow?: number | null;
}

export interface ProblemConfig {
  id: string;
  name: string;
  location: string;
  description: string;
  reference: string;
  unitSystem: UnitSystem;
  watershedArea: number; // mi² for US, km² for SI
  timeStepHours: number; // Δt in hours (e.g., 0.5 for 30 min)
  rainfallInputMode: RainfallInputMode;
  baseflowMethod: BaseflowMethod;
  constantBaseflow: number; // cfs for US, m³/s for SI
  risingStartIndex: number; // start of rising limb (A) for straight-line / fixed-base / variable-slope
  recessionEndIndex: number; // end of direct runoff (B) for straight-line / variable-slope
  rows: DataRowInput[];
}

export interface PhiIterationStep {
  iteration: number;
  activeCount: number;
  activePulseSum: number;
  phiPerStep: number;
  phiRate: number;
  excludedLabels: string[];
  converged: boolean;
}

export interface ComputedRow {
  index: number;
  id: string;
  timeLabel: string;
  elapsedHours: number;
  rawRainfallInput: number | null;
  observedRainfallDepth: number; // in (US) or mm (SI) per Δt
  observedRainfallIntensity: number; // in/h (US) or mm/h (SI)
  cumulativeRainfall: number; // in (US) or mm (SI)
  observedStreamflow: number; // cfs (US) or m³/s (SI)
  baseflow: number; // cfs (US) or m³/s (SI)
  directRunoff: number; // cfs (US) or m³/s (SI)
  drhStepNumber: number | null; // 1, 2, 3... during direct runoff
  excessRainfall: number; // in (US) or mm (SI) per Δt
  abstraction: number; // in (US) or mm (SI) per Δt
  cumulativeExcess: number; // in (US) or mm (SI)
  unitHydrographOrdinate: number; // cfs/in (US) or (m³/s)/cm (SI)
  isEffectivePulse: boolean;
}

export interface HydrologyWarning {
  code: 'NO_DIRECT_RUNOFF' | 'EXCESS_EXCEEDS_RAINFALL' | 'ZERO_RAINFALL' | 'INVALID_AREA' | 'INVALID_TIMESTEP';
  message: string;
}

export interface ComputationResult {
  rows: ComputedRow[];
  totalObservedRainfall: number; // in or mm
  totalExcessRainfall: number; // in or mm
  totalAbstraction: number; // in or mm
  directRunoffDepth: number; // in or mm
  directRunoffVolume: number; // ft³ (US) or m³ (SI)
  directRunoffVolumeAlt: number; // acre-ft (US) or million m³ (SI)
  sumDirectRunoff: number; // sum of DRH ordinates (cfs or m³/s)
  peakObservedFlow: number;
  peakObservedIndex: number;
  peakDirectRunoff: number;
  peakDirectRunoffIndex: number;
  timeToPeakHours: number; // from start of DRH
  drhDurationHours: number;
  effectivePulseCount: number;
  phiIndexRate: number; // in/h (US) or mm/h (SI)
  phiPerStep: number; // in/Δt (US) or mm/Δt (SI)
  wIndexRate: number; // in/h (US) or mm/h (SI)
  runoffCoefficient: number; // dimensionless ratio (0..1)
  fixedBaseNDays: number; // N = A^0.2 (US) or 0.827 * A^0.2 (SI)
  resolvedStartIndex: number;
  resolvedEndIndex: number;
  phiIterations: PhiIterationStep[];
  warnings: HydrologyWarning[];
  units: UnitLabels;
}

export interface UnitLabels {
  depth: string;
  intensity: string;
  flow: string;
  area: string;
  volume: string;
  volumeAlt: string;
  uhFlow: string;
  uhDepthRef: string;
}

export interface SavedScenario {
  savedAt: string;
  config: ProblemConfig;
}
