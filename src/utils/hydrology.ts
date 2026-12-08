import {
  ComputationResult,
  ComputedRow,
  DataRowInput,
  HydrologyWarning,
  PhiIterationStep,
  ProblemConfig,
  UnitLabels,
  UnitSystem,
} from '../types/hydrology';

const SQ_FT_PER_SQ_MI = 5280 * 5280; // 27,878,400 ft²
const CU_FT_PER_ACRE_FT = 43560;
const EPS = 1e-9;

export function getUnitLabels(unitSystem: UnitSystem): UnitLabels {
  if (unitSystem === 'US') {
    return {
      depth: 'in',
      intensity: 'in/h',
      flow: 'cfs',
      area: 'mi²',
      volume: 'ft³',
      volumeAlt: 'ac-ft',
      uhFlow: 'cfs/in',
      uhDepthRef: '1 in',
    };
  }
  return {
    depth: 'mm',
    intensity: 'mm/h',
    flow: 'm³/s',
    area: 'km²',
    volume: 'm³',
    volumeAlt: 'MCM',
    uhFlow: '(m³/s)/cm',
    uhDepthRef: '1 cm',
  };
}

/**
 * Normalizes raw rainfall inputs (depth, intensity, or cumulative) into incremental
 * rainfall depths per Δt (in inches for US, mm for SI).
 */
export function normalizeRainfallDepths(
  rows: DataRowInput[],
  mode: ProblemConfig['rainfallInputMode'],
  timeStepHours: number
): number[] {
  if (rows.length === 0) return [];

  if (mode === 'depth') {
    return rows.map((r) => Math.max(0, Number.isFinite(r.rainfallInput ?? NaN) ? (r.rainfallInput ?? 0) : 0));
  }

  if (mode === 'intensity') {
    return rows.map((r) => {
      const val = Number.isFinite(r.rainfallInput ?? NaN) ? (r.rainfallInput ?? 0) : 0;
      return Math.max(0, val * timeStepHours);
    });
  }

  // Cumulative mass curve mode: incremental P_i = max(0, C_i - prevValidCum)
  let prevCum = 0;
  return rows.map((r) => {
    if (r.rainfallInput === null || !Number.isFinite(r.rainfallInput)) {
      return 0;
    }
    const current = Math.max(prevCum, r.rainfallInput);
    const inc = Math.max(0, current - prevCum);
    prevCum = current;
    return inc;
  });
}

/**
 * Computes baseflow ordinate for each time step according to the chosen hydrological method.
 */
export function computeBaseflowSeries(
  config: ProblemConfig,
  peakIndex: number
): { baseflow: number[]; resolvedStartIndex: number; resolvedEndIndex: number; fixedBaseNDays: number } {
  const n = config.rows.length;
  const flows = config.rows.map((r) => Math.max(0, Number.isFinite(r.streamflow) ? r.streamflow : 0));
  const fixedBaseNDays =
    config.watershedArea > 0
      ? config.unitSystem === 'US'
        ? Math.pow(config.watershedArea, 0.2)
        : 0.827 * Math.pow(config.watershedArea, 0.2)
      : 0;

  if (n === 0) {
    return { baseflow: [], resolvedStartIndex: 0, resolvedEndIndex: 0, fixedBaseNDays };
  }

  const clampedStart = Math.max(0, Math.min(n - 1, Math.round(config.risingStartIndex)));
  const clampedEnd = Math.max(clampedStart, Math.min(n - 1, Math.round(config.recessionEndIndex)));

  if (config.baseflowMethod === 'constant') {
    const qb = Math.max(0, Number.isFinite(config.constantBaseflow) ? config.constantBaseflow : 0);
    const baseflow = flows.map((q) => Math.min(q, qb));
    // Find first and last index where Q > qb
    let firstDrh = flows.findIndex((q) => q > qb + EPS);
    let lastDrh = -1;
    for (let i = n - 1; i >= 0; i--) {
      if (flows[i] > qb + EPS) {
        lastDrh = i;
        break;
      }
    }
    if (firstDrh === -1) {
      firstDrh = 0;
      lastDrh = 0;
    }
    return { baseflow, resolvedStartIndex: firstDrh, resolvedEndIndex: lastDrh, fixedBaseNDays };
  }

  if (config.baseflowMethod === 'custom') {
    const fallback = Math.max(0, config.constantBaseflow);
    const baseflow = config.rows.map((r, i) => {
      const b = r.customBaseflow !== null && r.customBaseflow !== undefined && Number.isFinite(r.customBaseflow)
        ? Math.max(0, r.customBaseflow)
        : fallback;
      return Math.min(flows[i], b);
    });
    let firstDrh = baseflow.findIndex((b, i) => flows[i] - b > EPS);
    let lastDrh = -1;
    for (let i = n - 1; i >= 0; i--) {
      if (flows[i] - baseflow[i] > EPS) {
        lastDrh = i;
        break;
      }
    }
    return {
      baseflow,
      resolvedStartIndex: firstDrh === -1 ? 0 : firstDrh,
      resolvedEndIndex: lastDrh === -1 ? 0 : lastDrh,
      fixedBaseNDays,
    };
  }

  if (config.baseflowMethod === 'straight-line') {
    const qA = flows[clampedStart];
    const qB = flows[clampedEnd];
    const span = Math.max(1, clampedEnd - clampedStart);
    const baseflow = flows.map((q, i) => {
      if (i <= clampedStart || i >= clampedEnd) return q;
      const frac = (i - clampedStart) / span;
      const interp = qA + frac * (qB - qA);
      return Math.min(q, Math.max(0, interp));
    });
    return { baseflow, resolvedStartIndex: clampedStart, resolvedEndIndex: clampedEnd, fixedBaseNDays };
  }

  if (config.baseflowMethod === 'fixed-base') {
    // Baseflow follows pre-storm slope down to peakIndex, then rises linearly to N days after peak
    // (capped at end of series or recessionEndIndex if N exceeds available record).
    const stepsAfterPeak =
      config.timeStepHours > 0 ? Math.max(1, Math.round((fixedBaseNDays * 24) / config.timeStepHours)) : 1;
    const endIdx = Math.min(n - 1, Math.max(peakIndex + 1, Math.min(peakIndex + stepsAfterPeak, clampedEnd > peakIndex ? clampedEnd : n - 1)));
    const startIdx = Math.min(clampedStart, peakIndex);

    // Pre-storm slope from startIdx - 1 to startIdx (non-positive recession slope)
    const preSlope =
      startIdx > 0 ? Math.min(0, flows[startIdx] - flows[startIdx - 1]) : 0;
    const qStart = flows[startIdx];
    const qUnderPeak = Math.max(0, Math.min(flows[peakIndex], qStart + preSlope * (peakIndex - startIdx)));
    const qEnd = flows[endIdx];

    const baseflow = flows.map((q, i) => {
      if (i <= startIdx || i >= endIdx) return q;
      if (i <= peakIndex) {
        const span = Math.max(1, peakIndex - startIdx);
        const val = qStart + ((i - startIdx) / span) * (qUnderPeak - qStart);
        return Math.min(q, Math.max(0, val));
      }
      const span = Math.max(1, endIdx - peakIndex);
      const val = qUnderPeak + ((i - peakIndex) / span) * (qEnd - qUnderPeak);
      return Math.min(q, Math.max(0, val));
    });
    return { baseflow, resolvedStartIndex: startIdx, resolvedEndIndex: endIdx, fixedBaseNDays };
  }

  // variable-slope method:
  // Segment 1 (start -> peak): extrapolate pre-storm trend
  // Segment 2 (peak -> inflection): connect peak-baseflow to backward-extrapolated recession at inflection
  // Segment 3 (inflection -> end): recession curve
  const startIdx = Math.min(clampedStart, peakIndex);
  const endIdx = Math.max(peakIndex, clampedEnd);
  const inflectionIdx = Math.min(endIdx, Math.max(peakIndex + 1, Math.round(peakIndex + (endIdx - peakIndex) * 0.45)));

  const preSlope = startIdx > 0 ? Math.min(0, flows[startIdx] - flows[startIdx - 1]) : 0;
  const qStart = flows[startIdx];
  const qUnderPeak = Math.max(0, Math.min(flows[peakIndex], qStart + preSlope * (peakIndex - startIdx)));

  const postSlope = endIdx < n - 1 ? Math.min(0, flows[endIdx + 1] - flows[endIdx]) : 0;
  // Extrapolate backward from endIdx to inflectionIdx (going backward increases or maintains flow slightly, capped below hydrograph)
  const qEnd = flows[endIdx];
  const qInflectionBase = Math.max(
    qUnderPeak,
    Math.min(flows[inflectionIdx] * 0.65, qEnd - postSlope * (endIdx - inflectionIdx))
  );

  const baseflow = flows.map((q, i) => {
    if (i <= startIdx || i >= endIdx) return q;
    if (i <= peakIndex) {
      const span = Math.max(1, peakIndex - startIdx);
      return Math.min(q, Math.max(0, qStart + ((i - startIdx) / span) * (qUnderPeak - qStart)));
    }
    if (i <= inflectionIdx) {
      const span = Math.max(1, inflectionIdx - peakIndex);
      return Math.min(q, Math.max(0, qUnderPeak + ((i - peakIndex) / span) * (qInflectionBase - qUnderPeak)));
    }
    const span = Math.max(1, endIdx - inflectionIdx);
    return Math.min(q, Math.max(0, qInflectionBase + ((i - inflectionIdx) / span) * (qEnd - qInflectionBase)));
  });

  return { baseflow, resolvedStartIndex: startIdx, resolvedEndIndex: endIdx, fixedBaseNDays };
}

/**
 * Exact iterative φ-index solver.
 * Finds φ (rate per hour) and φ·Δt (depth per step) such that:
 *   Σ max(0, P_i - φ·Δt) = directRunoffDepth
 * Returns the full iteration trace for educational verification.
 */
export function solvePhiIndex(
  rainfallDepths: number[],
  timeLabels: string[],
  directRunoffDepth: number,
  timeStepHours: number
): {
  phiPerStep: number;
  phiRate: number;
  activeIndices: Set<number>;
  iterations: PhiIterationStep[];
  infeasible: boolean;
} {
  const nonZeroIndices = rainfallDepths
    .map((p, idx) => ({ p, idx }))
    .filter((item) => item.p > EPS);

  const totalRain = nonZeroIndices.reduce((acc, item) => acc + item.p, 0);

  if (nonZeroIndices.length === 0 || directRunoffDepth <= EPS || timeStepHours <= EPS) {
    return {
      phiPerStep: 0,
      phiRate: 0,
      activeIndices: new Set<number>(),
      iterations: [],
      infeasible: false,
    };
  }

  if (directRunoffDepth > totalRain + 1e-6) {
    return {
      phiPerStep: 0,
      phiRate: 0,
      activeIndices: new Set(nonZeroIndices.map((i) => i.idx)),
      iterations: [
        {
          iteration: 1,
          activeCount: nonZeroIndices.length,
          activePulseSum: totalRain,
          phiPerStep: 0,
          phiRate: 0,
          excludedLabels: [],
          converged: false,
        },
      ],
      infeasible: true,
    };
  }

  let candidates = [...nonZeroIndices];
  const iterations: PhiIterationStep[] = [];
  let iter = 0;

  while (candidates.length > 0 && iter < 50) {
    iter += 1;
    const sumActive = candidates.reduce((acc, item) => acc + item.p, 0);
    const phiPerStep = Math.max(0, (sumActive - directRunoffDepth) / candidates.length);
    const phiRate = phiPerStep / timeStepHours;

    const excluded = candidates.filter((item) => item.p <= phiPerStep + 1e-9);
    const remaining = candidates.filter((item) => item.p > phiPerStep + 1e-9);

    if (excluded.length === 0 || remaining.length === 0) {
      iterations.push({
        iteration: iter,
        activeCount: candidates.length,
        activePulseSum: sumActive,
        phiPerStep,
        phiRate,
        excludedLabels: [],
        converged: true,
      });
      return {
        phiPerStep,
        phiRate,
        activeIndices: new Set(candidates.map((c) => c.idx)),
        iterations,
        infeasible: false,
      };
    }

    iterations.push({
      iteration: iter,
      activeCount: candidates.length,
      activePulseSum: sumActive,
      phiPerStep,
      phiRate,
      excludedLabels: excluded.map((e) => `${timeLabels[e.idx]} (${e.p.toFixed(2)})`),
      converged: false,
    });

    candidates = remaining;
  }

  return {
    phiPerStep: 0,
    phiRate: 0,
    activeIndices: new Set<number>(),
    iterations,
    infeasible: false,
  };
}

/**
 * Full Direct Runoff, φ-Index, Excess Rainfall Hyetograph (ERH), and Storm Unit Hydrograph solver.
 */
export function solveHydrologyProblem(config: ProblemConfig): ComputationResult {
  const units = getUnitLabels(config.unitSystem);
  const warnings: HydrologyWarning[] = [];

  const dtHours = Number.isFinite(config.timeStepHours) && config.timeStepHours > 0 ? config.timeStepHours : 0;
  const area = Number.isFinite(config.watershedArea) && config.watershedArea > 0 ? config.watershedArea : 0;

  if (area <= 0) {
    warnings.push({
      code: 'INVALID_AREA',
      message: 'Watershed area must be greater than zero to compute runoff depth.',
    });
  }
  if (dtHours <= 0) {
    warnings.push({
      code: 'INVALID_TIMESTEP',
      message: 'Time step (Δt) must be greater than zero.',
    });
  }

  const rainfallDepths = normalizeRainfallDepths(config.rows, config.rainfallInputMode, dtHours || 0.5);
  const totalObservedRainfall = rainfallDepths.reduce((acc, v) => acc + v, 0);

  // Peak observed flow
  let peakObservedFlow = 0;
  let peakObservedIndex = 0;
  config.rows.forEach((row, idx) => {
    const q = Math.max(0, Number.isFinite(row.streamflow) ? row.streamflow : 0);
    if (q > peakObservedFlow) {
      peakObservedFlow = q;
      peakObservedIndex = idx;
    }
  });

  // Baseflow separation
  const { baseflow, resolvedStartIndex, resolvedEndIndex, fixedBaseNDays } = computeBaseflowSeries(
    config,
    peakObservedIndex
  );

  // Direct runoff hydrograph (DRH)
  const directRunoffs = config.rows.map((row, idx) => {
    const q = Math.max(0, Number.isFinite(row.streamflow) ? row.streamflow : 0);
    const dr = Math.max(0, q - baseflow[idx]);
    return dr > 1e-7 ? dr : 0;
  });

  const sumDirectRunoff = directRunoffs.reduce((acc, v) => acc + v, 0);

  // Volume and equivalent depth
  const dtSeconds = dtHours * 3600;
  let directRunoffVolume = 0;
  let directRunoffVolumeAlt = 0;
  let directRunoffDepth = 0;

  if (area > 0 && dtHours > 0) {
    if (config.unitSystem === 'US') {
      // Q in cfs (ft³/s), Δt in s => Volume in ft³
      directRunoffVolume = sumDirectRunoff * dtSeconds;
      directRunoffVolumeAlt = directRunoffVolume / CU_FT_PER_ACRE_FT;
      // Depth in inches = (Volume ft³ / (Area mi² * 5280² ft²/mi²)) * 12 in/ft
      directRunoffDepth = (directRunoffVolume / (area * SQ_FT_PER_SQ_MI)) * 12;
    } else {
      // Q in m³/s, Δt in s => Volume in m³
      directRunoffVolume = sumDirectRunoff * dtSeconds;
      directRunoffVolumeAlt = directRunoffVolume / 1e6; // Million cubic meters (MCM)
      // Depth in mm = (Volume m³ / (Area km² * 10⁶ m²/km²)) * 1000 mm/m
      directRunoffDepth = (directRunoffVolume / (area * 1e6)) * 1000;
    }
  }

  if (sumDirectRunoff <= EPS && config.rows.length > 0) {
    warnings.push({
      code: 'NO_DIRECT_RUNOFF',
      message: 'Observed streamflow does not exceed baseflow; direct runoff is zero.',
    });
  }

  if (totalObservedRainfall <= EPS && config.rows.length > 0) {
    warnings.push({
      code: 'ZERO_RAINFALL',
      message: 'Total observed rainfall is zero; enter rainfall pulses to determine the φ-index.',
    });
  }

  // Solve φ-index
  const phiResult = solvePhiIndex(
    rainfallDepths,
    config.rows.map((r) => r.timeLabel),
    directRunoffDepth,
    dtHours
  );

  if (phiResult.infeasible) {
    warnings.push({
      code: 'EXCESS_EXCEEDS_RAINFALL',
      message: `Computed direct runoff depth (${directRunoffDepth.toFixed(2)} ${units.depth}) exceeds total observed rainfall (${totalObservedRainfall.toFixed(2)} ${units.depth}). Check watershed area, baseflow, or units.`,
    });
  }

  // Build computed rows
  let drhCounter = 0;
  let cumRain = 0;
  let cumExcess = 0;
  let peakDirectRunoff = 0;
  let peakDirectRunoffIndex = 0;
  let firstDrhIndex = -1;
  let lastDrhIndex = -1;

  // Unit hydrograph scaling denominator:
  // US: per 1 inch of direct runoff (rd in inches)
  // SI: per 1 cm (10 mm) of direct runoff (rd in mm / 10)
  const uhDivisor =
    directRunoffDepth > EPS
      ? config.unitSystem === 'US'
        ? directRunoffDepth
        : directRunoffDepth / 10
      : 0;

  const computedRows: ComputedRow[] = config.rows.map((row, idx) => {
    const pDepth = rainfallDepths[idx];
    const pIntensity = dtHours > 0 ? pDepth / dtHours : 0;
    cumRain += pDepth;

    const isEffective = !phiResult.infeasible && phiResult.activeIndices.has(idx);
    const excess = isEffective ? Math.max(0, pDepth - phiResult.phiPerStep) : 0;
    const abstraction = Math.max(0, pDepth - excess);
    cumExcess += excess;

    const drh = directRunoffs[idx];
    if (drh > EPS) {
      drhCounter += 1;
      if (firstDrhIndex === -1) firstDrhIndex = idx;
      lastDrhIndex = idx;
    }

    if (drh > peakDirectRunoff) {
      peakDirectRunoff = drh;
      peakDirectRunoffIndex = idx;
    }

    const uhOrd = uhDivisor > EPS ? drh / uhDivisor : 0;

    return {
      index: idx,
      id: row.id,
      timeLabel: row.timeLabel,
      elapsedHours: idx * dtHours,
      rawRainfallInput: row.rainfallInput,
      observedRainfallDepth: pDepth,
      observedRainfallIntensity: pIntensity,
      cumulativeRainfall: cumRain,
      observedStreamflow: Math.max(0, Number.isFinite(row.streamflow) ? row.streamflow : 0),
      baseflow: baseflow[idx],
      directRunoff: drh,
      drhStepNumber: drh > EPS ? drhCounter : null,
      excessRainfall: excess,
      abstraction,
      cumulativeExcess: cumExcess,
      unitHydrographOrdinate: uhOrd,
      isEffectivePulse: isEffective,
    };
  });

  const totalExcessRainfall = computedRows.reduce((acc, r) => acc + r.excessRainfall, 0);
  const totalAbstraction = Math.max(0, totalObservedRainfall - totalExcessRainfall);

  // W-index: average loss rate over total duration of non-zero rainfall
  const nonZeroRainSteps = rainfallDepths.filter((p) => p > EPS).length;
  const rainDurationHours = nonZeroRainSteps * dtHours;
  const wIndexRate =
    rainDurationHours > EPS && !phiResult.infeasible
      ? Math.max(0, (totalObservedRainfall - directRunoffDepth) / rainDurationHours)
      : 0;

  const runoffCoefficient =
    totalObservedRainfall > EPS ? Math.min(1, directRunoffDepth / totalObservedRainfall) : 0;

  const drhDurationHours =
    firstDrhIndex !== -1 && lastDrhIndex >= firstDrhIndex
      ? (lastDrhIndex - firstDrhIndex + 1) * dtHours
      : 0;

  const timeToPeakHours =
    firstDrhIndex !== -1 && peakDirectRunoffIndex >= firstDrhIndex
      ? (peakDirectRunoffIndex - firstDrhIndex + 1) * dtHours
      : 0;

  return {
    rows: computedRows,
    totalObservedRainfall,
    totalExcessRainfall,
    totalAbstraction,
    directRunoffDepth,
    directRunoffVolume,
    directRunoffVolumeAlt,
    sumDirectRunoff,
    peakObservedFlow,
    peakObservedIndex,
    peakDirectRunoff,
    peakDirectRunoffIndex,
    timeToPeakHours,
    drhDurationHours,
    effectivePulseCount: phiResult.activeIndices.size,
    phiIndexRate: phiResult.phiRate,
    phiPerStep: phiResult.phiPerStep,
    wIndexRate,
    runoffCoefficient,
    fixedBaseNDays,
    resolvedStartIndex,
    resolvedEndIndex,
    phiIterations: phiResult.iterations,
    warnings,
    units,
  };
}

/**
 * Converts an entire ProblemConfig cleanly between US Customary and SI Metric units.
 */
export function convertProblemUnits(config: ProblemConfig, targetUnit: UnitSystem): ProblemConfig {
  if (config.unitSystem === targetUnit) return config;

  const toSI = targetUnit === 'SI';
  const areaFactor = toSI ? 2.589988 : 1 / 2.589988; // mi² <-> km²
  const depthFactor = toSI ? 25.4 : 1 / 25.4; // in <-> mm
  const flowFactor = toSI ? 0.02831685 : 1 / 0.02831685; // cfs <-> m³/s

  const round = (v: number, digits: number) => Number(v.toFixed(digits));

  return {
    ...config,
    unitSystem: targetUnit,
    watershedArea: round(config.watershedArea * areaFactor, 2),
    constantBaseflow: round(config.constantBaseflow * flowFactor, 2),
    rows: config.rows.map((r) => ({
      ...r,
      rainfallInput: r.rainfallInput !== null ? round(r.rainfallInput * depthFactor, 2) : null,
      streamflow: round(r.streamflow * flowFactor, 2),
      customBaseflow:
        r.customBaseflow !== null && r.customBaseflow !== undefined
          ? round(r.customBaseflow * flowFactor, 2)
          : r.customBaseflow,
    })),
  };
}

/**
 * Parses pasted tabular data (CSV, TSV, or whitespace-delimited) into DataRowInput[].
 * Supports 2 columns (Rainfall, Streamflow), 3 columns (Time, Rainfall, Streamflow),
 * or 4 columns (Time, Rainfall, Streamflow, CustomBaseflow).
 */
export function parseTabularImport(rawText: string): { rows: DataRowInput[]; error: string | null } {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { rows: [], error: 'Paste at least two rows of tabular rainfall and streamflow data.' };
  }

  const parsed: DataRowInput[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Split by tab, comma, or semicolon
    const parts = line.includes('\t')
      ? line.split('\t').map((s) => s.trim())
      : line.includes(',')
      ? line.split(',').map((s) => s.trim())
      : line.includes(';')
      ? line.split(';').map((s) => s.trim())
      : line.split(/\s+/).map((s) => s.trim());

    // Skip likely header row if first row contains alphabetic labels in numeric slots
    if (i === 0) {
      const numericCount = parts.filter((p) => p !== '' && p !== '-' && !Number.isNaN(Number(p))).length;
      if (numericCount === 0) continue;
    }

    const parseNumOrNull = (val: string | undefined): number | null => {
      if (val === undefined || val === '' || val === '-' || val === '—' || val.toLowerCase() === 'null') {
        return null;
      }
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(0, n) : null;
    };

    if (parts.length === 2) {
      const rain = parseNumOrNull(parts[0]);
      const flow = parseNumOrNull(parts[1]);
      if (flow === null) continue;
      parsed.push({
        id: `imp-${i}-${Date.now()}`,
        timeLabel: `t=${parsed.length}`,
        rainfallInput: rain,
        streamflow: flow,
        customBaseflow: null,
      });
    } else if (parts.length >= 3) {
      const timeLabel = parts[0] || `t=${parsed.length}`;
      const rain = parseNumOrNull(parts[1]);
      const flow = parseNumOrNull(parts[2]);
      const customBf = parts.length >= 4 ? parseNumOrNull(parts[3]) : null;
      if (flow === null) continue;
      parsed.push({
        id: `imp-${i}-${Date.now()}`,
        timeLabel,
        rainfallInput: rain,
        streamflow: flow,
        customBaseflow: customBf,
      });
    }
  }

  if (parsed.length < 2) {
    return {
      rows: [],
      error: 'Could not extract at least 2 valid rows. Use format: Time, Rainfall, Streamflow (comma or tab separated).',
    };
  }

  return { rows: parsed, error: null };
}

/**
 * Generates an Excel-ready CSV string containing problem metadata, summary metrics, and full table.
 */
export function buildResultsCsv(config: ProblemConfig, result: ComputationResult): string {
  const u = result.units;
  const headerLines = [
    `"KNTU HydroLab — Direct Runoff & Phi-Index Determination Report"`,
    `"Provider","K. N. Toosi University of Technology (KNTU) — Water & Civil Engineering"`,
    `"Dataset","${config.name.replace(/"/g, '""')}"`,
    `"Location","${config.location.replace(/"/g, '""')}"`,
    `"Watershed Area (${u.area})",${config.watershedArea}`,
    `"Time Step dt (h)",${config.timeStepHours}`,
    `"Baseflow Method","${config.baseflowMethod}"`,
    `"Direct Runoff Volume (${u.volume})",${result.directRunoffVolume.toFixed(2)}`,
    `"Direct Runoff Depth (${u.depth})",${result.directRunoffDepth.toFixed(4)}`,
    `"Phi-Index Rate (${u.intensity})",${result.phiIndexRate.toFixed(4)}`,
    `"Phi Abstraction per dt (${u.depth})",${result.phiPerStep.toFixed(4)}`,
    `"W-Index (${u.intensity})",${result.wIndexRate.toFixed(4)}`,
    `"Runoff Coefficient",${result.runoffCoefficient.toFixed(4)}`,
    ``,
    [
      'Time',
      `Elapsed (h)`,
      `Observed Rainfall (${u.depth})`,
      `Rainfall Intensity (${u.intensity})`,
      `Observed Streamflow (${u.flow})`,
      `Baseflow (${u.flow})`,
      'DRH Step',
      `Excess Rainfall ERH (${u.depth})`,
      `Abstractions (${u.depth})`,
      `Direct Runoff DRH (${u.flow})`,
      `Unit Hydrograph (${u.uhFlow})`,
    ].join(','),
  ];

  const dataLines = result.rows.map((r) =>
    [
      `"${r.timeLabel.replace(/"/g, '""')}"`,
      r.elapsedHours.toFixed(2),
      r.observedRainfallDepth > 0 ? r.observedRainfallDepth.toFixed(3) : '0.000',
      r.observedRainfallIntensity > 0 ? r.observedRainfallIntensity.toFixed(3) : '0.000',
      r.observedStreamflow.toFixed(2),
      r.baseflow.toFixed(2),
      r.drhStepNumber ?? '',
      r.excessRainfall > 0 ? r.excessRainfall.toFixed(3) : '0.000',
      r.abstraction > 0 ? r.abstraction.toFixed(3) : '0.000',
      r.directRunoff.toFixed(2),
      r.unitHydrographOrdinate.toFixed(2),
    ].join(',')
  );

  const totalsLine = [
    '"Total"',
    '',
    result.totalObservedRainfall.toFixed(3),
    '',
    '',
    '',
    '',
    result.totalExcessRainfall.toFixed(3),
    result.totalAbstraction.toFixed(3),
    result.sumDirectRunoff.toFixed(2),
    '',
  ].join(',');

  return [...headerLines, ...dataLines, totalsLine].join('\n');
}
