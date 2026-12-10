import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_MUSKINGUM_CONFIG,
  MUSKINGUM_CALIBRATION_PRESETS,
  MuskingumCalibrationConfig,
  MuskingumCalibrationMethod,
  MuskingumConfig,
  calibrateMuskingumReach,
  evaluateMuskingumLoopForX,
  parseMuskingumCalibrationPaste,
  solveMuskingumRouting,
} from '../../utils/routing';
import { exportGenericCsv, exportModulePng, exportModuleSvg } from '../../utils/exportUtils';

type MuskingumWorkspaceMode = 'calibration' | 'forward';

export function MuskingumModule() {
  const [workspaceMode, setWorkspaceMode] = useState<MuskingumWorkspaceMode>('calibration');

  // === MODE 1: CALIBRATION & PART 2 HYPOTHETICAL FLOOD ROUTING ===
  const [calConfig, setCalConfig] = useState<MuskingumCalibrationConfig>(() =>
    structuredClone(MUSKINGUM_CALIBRATION_PRESETS[0])
  );
  const [calMethod, setCalMethod] = useState<MuskingumCalibrationMethod>('loop-regression');
  const [useManualOverride, setUseManualOverride] = useState(false);
  const [manualK, setManualK] = useState(28);
  const [manualX, setManualX] = useState(0.25);

  // Live interactive trial-X slider for the Storage-Loop Collapse Explorer
  const [trialXOverride, setTrialXOverride] = useState<number | null>(null);
  const [hoverStepIdx, setHoverStepIdx] = useState<number | null>(null);
  const [showCalCurves, setShowCalCurves] = useState(true);
  const [showHypCurves, setShowHypCurves] = useState(true);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);

  const calHydroSvgRef = useRef<SVGSVGElement | null>(null);
  const loopSvgRef = useRef<SVGSVGElement | null>(null);

  const calResult = useMemo(
    () =>
      calibrateMuskingumReach(
        calConfig,
        calMethod,
        useManualOverride ? { kHours: manualK, xWeight: manualX } : undefined
      ),
    [calConfig, calMethod, useManualOverride, manualK, manualX]
  );

  const activeTrialX = trialXOverride !== null ? trialXOverride : calResult.loopOptimalX;
  const loopEval = useMemo(
    () => evaluateMuskingumLoopForX(calConfig.rows, calConfig.timeStepHours, activeTrialX),
    [calConfig.rows, calConfig.timeStepHours, activeTrialX]
  );

  // === MODE 2: FORWARD REACH ROUTING SANDBOX ===
  const [fwdConfig, setFwdConfig] = useState<MuskingumConfig>(() =>
    structuredClone(DEFAULT_MUSKINGUM_CONFIG)
  );
  const [rawSeriesText, setRawSeriesText] = useState(() =>
    DEFAULT_MUSKINGUM_CONFIG.inflowSeries.join(', ')
  );
  const fwdHydroSvgRef = useRef<SVGSVGElement | null>(null);
  const fwdResult = useMemo(() => solveMuskingumRouting(fwdConfig), [fwdConfig]);

  const handleSelectCalPreset = (presetId: string) => {
    const found = MUSKINGUM_CALIBRATION_PRESETS.find((p) => p.id === presetId);
    if (found) {
      setCalConfig(structuredClone(found));
      setUseManualOverride(false);
      setTrialXOverride(null);
      setHoverStepIdx(null);
    }
  };

  const updateCalRow = (
    idx: number,
    field: 'timeHours' | 'observedInflow' | 'observedOutflow' | 'hypotheticalInflow',
    val: number
  ) => {
    setCalConfig((prev) => ({
      ...prev,
      rows: prev.rows.map((r, i) =>
        i === idx ? { ...r, [field]: Math.max(0, Number.isFinite(val) ? val : 0) } : r
      ),
    }));
  };

  const addCalRow = () => {
    setCalConfig((prev) => {
      const last = prev.rows[prev.rows.length - 1];
      const nextT = last ? last.timeHours + prev.timeStepHours : 0;
      return {
        ...prev,
        rows: [
          ...prev.rows,
          {
            timeHours: nextT,
            observedInflow: last?.observedInflow ?? 20,
            observedOutflow: last?.observedOutflow ?? 20,
            hypotheticalInflow: last?.hypotheticalInflow ?? 20,
          },
        ],
      };
    });
  };

  const removeCalRow = (idx: number) => {
    setCalConfig((prev) =>
      prev.rows.length <= 4 ? prev : { ...prev, rows: prev.rows.filter((_, i) => i !== idx) }
    );
  };

  const handleApplyPaste = () => {
    const parsed = parseMuskingumCalibrationPaste(pasteText, calConfig.timeStepHours);
    if (parsed.length < 4) {
      setPasteError('Paste at least 4 rows: Time(h), I_obs, Q_obs [, I_hypothetical].');
      return;
    }
    const inferredDt =
      parsed.length >= 2 && parsed[1].timeHours > parsed[0].timeHours
        ? parsed[1].timeHours - parsed[0].timeHours
        : calConfig.timeStepHours;
    setCalConfig({
      id: 'custom-pasted-muskingum',
      name: 'Custom Pasted Reach Dataset',
      reference: `Imported ${parsed.length} steps · Δt = ${inferredDt} h`,
      timeStepHours: inferredDt,
      hypotheticalInitialOutflow: parsed[0].observedOutflow,
      rows: parsed,
    });
    setUseManualOverride(false);
    setTrialXOverride(null);
    setPasteError(null);
    setShowPasteBox(false);
    setPasteText('');
  };

  const handleExportCalibrationCsv = () => {
    exportGenericCsv(
      `kntu-muskingum-calibration-K${calResult.appliedK.toFixed(1)}-X${calResult.appliedX.toFixed(2)}`,
      [
        'Time (h)',
        'Observed Inflow I_obs (m3/s)',
        'Observed Outflow Q_obs (m3/s)',
        'Calibrated Outflow Q_sim (m3/s)',
        'Residual (m3/s)',
        'Cum Storage S (m3/s*h)',
        'Cum Storage S (MCM)',
        'Hypothetical Inflow I_hyp (m3/s)',
        'Hypothetical Routed Outflow O_hyp (m3/s)',
      ],
      calResult.steps.map((s) => [
        s.timeHours.toFixed(1),
        s.observedInflow.toFixed(2),
        s.observedOutflow.toFixed(2),
        s.simulatedOutflow.toFixed(2),
        s.residualOutflow.toFixed(2),
        s.cumulativeStorageCmsHr.toFixed(2),
        s.cumulativeStorageMcm.toFixed(4),
        s.hypotheticalInflow.toFixed(2),
        s.hypotheticalOutflow.toFixed(2),
      ])
    );
  };

  const handleFwdSeriesChange = (text: string) => {
    setRawSeriesText(text);
    const parsed = text
      .split(/[\s,;]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 0);
    if (parsed.length >= 3) {
      setFwdConfig((prev) => ({ ...prev, inflowSeries: parsed }));
    }
  };

  const handleExportFwdCsv = () => {
    exportGenericCsv(
      `kntu-muskingum-K${fwdConfig.kHours}-X${fwdConfig.xWeight}`,
      ['Step', 'Time (h)', 'Inflow I (m3/s)', 'Outflow O (m3/s)', 'Weighted Flow (m3/s)', 'Prism+Wedge Storage (MCM)'],
      fwdResult.steps.map((s) => [
        s.index,
        s.timeHours.toFixed(2),
        s.inflow.toFixed(3),
        s.outflow.toFixed(3),
        s.weightedFlow.toFixed(3),
        (s.storageM3 / 1e6).toFixed(4),
      ])
    );
  };

  // === CALIBRATION HYDROGRAPH GEOMETRY ===
  const W = 880;
  const H = 365;
  const padL = 64;
  const padR = 30;
  const padT = 28;
  const padB = 46;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const calMaxT = Math.max(6, calResult.steps[calResult.steps.length - 1]?.timeHours ?? 126);
  const calMaxQ = Math.max(
    40,
    Math.ceil(
      (Math.max(
        showCalCurves ? Math.max(calResult.obsPeakInflow, calResult.obsPeakOutflow, calResult.simPeakOutflow) : 0,
        showHypCurves ? Math.max(calResult.hypPeakInflow, calResult.hypPeakOutflow) : 0,
        20
      ) *
        1.14) /
        10
    ) * 10
  );
  const toCalX = (t: number) => padL + (t / calMaxT) * plotW;
  const toCalY = (q: number) => padT + plotH - (q / calMaxQ) * plotH;

  const buildPath = (extractor: (s: (typeof calResult.steps)[number]) => number) =>
    calResult.steps
      .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toCalX(s.timeHours).toFixed(1)} ${toCalY(extractor(s)).toFixed(1)}`)
      .join(' ');

  // === STORAGE-LOOP COLLAPSE PLOT GEOMETRY ===
  const LW = 520;
  const LH = 270;
  const lPadL = 62;
  const lPadR = 24;
  const lPadT = 22;
  const lPadB = 40;
  const lPlotW = LW - lPadL - lPadR;
  const lPlotH = LH - lPadT - lPadB;

  const rawMinW = loopEval.points.length > 0 ? Math.min(...loopEval.points.map((p) => p.weightedFlow)) : 0;
  const rawMaxW = loopEval.points.length > 0 ? Math.max(...loopEval.points.map((p) => p.weightedFlow)) : 100;
  const minW = Math.max(0, Math.floor(rawMinW * 0.85));
  const maxW = Math.max(minW + 10, Math.ceil(rawMaxW * 1.08));
  const minS = Math.min(...loopEval.points.map((p) => p.cumulativeStorageCmsHr), 0);
  const maxS = Math.max(...loopEval.points.map((p) => p.cumulativeStorageCmsHr), 100) * 1.1;
  const toLoopX = (w: number) => lPadL + ((w - minW) / Math.max(1, maxW - minW)) * lPlotW;
  const toLoopY = (s: number) => lPadT + lPlotH - ((s - minS) / Math.max(1, maxS - minS)) * lPlotH;

  // Split loop into rising storage vs falling storage for directional visual clarity
  const peakStorageIdx = loopEval.points.reduce(
    (bestIdx, p, idx, arr) => (p.cumulativeStorageCmsHr > arr[bestIdx].cumulativeStorageCmsHr ? idx : bestIdx),
    0
  );
  const risingLoopPath = loopEval.points
    .slice(0, peakStorageIdx + 1)
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toLoopX(p.weightedFlow).toFixed(1)} ${toLoopY(p.cumulativeStorageCmsHr).toFixed(1)}`)
    .join(' ');
  const fallingLoopPath = loopEval.points
    .slice(peakStorageIdx)
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toLoopX(p.weightedFlow).toFixed(1)} ${toLoopY(p.cumulativeStorageCmsHr).toFixed(1)}`)
    .join(' ');

  // Exact geometric clipping of regression line S = K*W + b to [minW, maxW] x [minS, maxS]
  const regSlope = Math.max(0.01, loopEval.slopeKHours);
  const wAtMinS = (minS - loopEval.interceptCmsHr) / regSlope;
  const wAtMaxS = (maxS - loopEval.interceptCmsHr) / regSlope;
  const regX1 = Math.max(minW, Math.min(maxW, wAtMinS));
  const regX2 = Math.max(minW, Math.min(maxW, wAtMaxS));
  const regY1 = regSlope * regX1 + loopEval.interceptCmsHr;
  const regY2 = regSlope * regX2 + loopEval.interceptCmsHr;

  // === FORWARD SANDBOX GEOMETRY ===
  const fwdMaxT = Math.max(1, fwdResult.steps[fwdResult.steps.length - 1]?.timeHours ?? 10);
  const fwdMaxQ = Math.max(20, Math.ceil((Math.max(fwdResult.peakInflow, fwdResult.peakOutflow) * 1.16) / 20) * 20);
  const toFwdX = (t: number) => padL + (t / fwdMaxT) * plotW;
  const toFwdY = (q: number) => padT + plotH - (q / fwdMaxQ) * plotH;
  const fwdInflowPath = fwdResult.steps
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toFwdX(s.timeHours).toFixed(1)} ${toFwdY(s.inflow).toFixed(1)}`)
    .join(' ');
  const fwdOutflowPath = fwdResult.steps
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toFwdX(s.timeHours).toFixed(1)} ${toFwdY(s.outflow).toFixed(1)}`)
    .join(' ');

  return (
    <div className="space-y-5">
      {/* Sub-Mode Switcher: Calibration + Hypothetical Flood vs. Forward Sandbox */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setWorkspaceMode('calibration')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              workspaceMode === 'calibration'
                ? 'bg-[#1E2A78] text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            Parameter Calibration (K, X) &amp; Hypothetical Flood Routing
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceMode('forward')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              workspaceMode === 'forward'
                ? 'bg-[#1E2A78] text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            Direct Forward Routing Sandbox
          </button>
        </div>
        <span className="text-[11px] font-mono text-slate-500 px-2 hidden md:inline">
          S = K·[X·I + (1 − X)·O] · O_(j+1) = C₀I_(j+1) + C₁I_j + C₂O_j
        </span>
      </div>

      {workspaceMode === 'calibration' ? (
        <>
          {/* Stability & Calibration Status Banner */}
          <div
            role="status"
            className={`rounded-xl px-4 py-3 border flex items-start gap-3 text-xs ${
              calResult.isStable
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            {calResult.isStable ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div>
              <span className="font-semibold">
                Calibrated Reach (K = {calResult.appliedK.toFixed(2)} h, X = {calResult.appliedX.toFixed(3)}):{' '}
              </span>
              <span>{calResult.stabilityMessage}</span>
            </div>
          </div>

          {/* 5-Card Calibration & Hypothetical Routing KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500">Calibrated Reach (K, X)</div>
              <div className="mt-1 font-mono text-xl font-bold text-[#1E2A78] tabular-nums">
                {calResult.appliedK.toFixed(2)} h · {calResult.appliedX.toFixed(3)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono">
                {useManualOverride
                  ? 'Manual Override'
                  : calMethod === 'loop-regression'
                  ? 'Storage-Loop Slope'
                  : 'Direct NSE Optimal'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500">Calibration Fit (NSE · R²)</div>
              <div className="mt-1 font-mono text-xl font-bold text-teal-800 tabular-nums">
                {calResult.calibrationNse.toFixed(4)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                Loop R² = {calResult.loopOptimalR2.toFixed(4)} · RMSE = {calResult.calibrationRmse.toFixed(2)}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500">Routing Weights (ΣC = 1)</div>
              <div className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                C₀={calResult.c0.toFixed(3)} · C₁={calResult.c1.toFixed(3)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                C₂ = {calResult.c2.toFixed(3)} (Δt = {calConfig.timeStepHours} h)
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500">Part 2 Hypothetical Peak</div>
              <div className="mt-1 font-mono text-xl font-bold text-[#1E2A78] tabular-nums">
                {calResult.hypPeakOutflow.toFixed(1)} m³/s
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                from {calResult.hypPeakInflow.toFixed(0)} m³/s (−{calResult.hypAttenuationPercent.toFixed(1)}%)
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 lg:col-span-1">
              <div className="text-[11px] font-medium text-slate-500">Hypothetical Flood Lag</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                +{calResult.hypPeakLagHours.toFixed(1)} h
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                Peak at t = {calResult.hypPeakOutflowTimeHours.toFixed(0)} h
              </div>
            </div>
          </div>

          <div className="flex flex-col xl:flex-row gap-6 items-start">
            {/* Left Calibration Control Sidebar */}
            <aside className="w-full xl:w-[355px] shrink-0 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Calibration Setup</h2>
                <button
                  type="button"
                  onClick={() => handleSelectCalPreset(MUSKINGUM_CALIBRATION_PRESETS[0].id)}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#1E2A78] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset Wilson</span>
                </button>
              </div>

              {/* Preset Dataset Selector */}
              <div className="space-y-1.5">
                <label htmlFor="musk-cal-preset" className="block text-xs font-medium text-slate-700">
                  Calibration Dataset
                </label>
                <select
                  id="musk-cal-preset"
                  value={
                    MUSKINGUM_CALIBRATION_PRESETS.some((p) => p.id === calConfig.id)
                      ? calConfig.id
                      : 'custom'
                  }
                  onChange={(e) => handleSelectCalPreset(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                >
                  {MUSKINGUM_CALIBRATION_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                  {!MUSKINGUM_CALIBRATION_PRESETS.some((p) => p.id === calConfig.id) && (
                    <option value="custom">Custom Pasted Reach Dataset</option>
                  )}
                </select>
                <p className="text-[11px] text-slate-500">{calConfig.reference}</p>
              </div>

              {/* Calibration Objective Method */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700">Calibration Method</span>
                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setUseManualOverride(false);
                      setCalMethod('loop-regression');
                    }}
                    className={`text-left px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                      !useManualOverride && calMethod === 'loop-regression'
                        ? 'bg-[#1E2A78] text-white border-[#1E2A78]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="text-xs font-medium">Graphical Storage-Loop Collapse</div>
                    <div
                      className={`text-[10.5px] font-mono ${
                        !useManualOverride && calMethod === 'loop-regression'
                          ? 'text-sky-100'
                          : 'text-slate-500'
                      }`}
                    >
                      K = {calResult.loopOptimalK.toFixed(2)} h · X = {calResult.loopOptimalX.toFixed(3)} (R² ={' '}
                      {calResult.loopOptimalR2.toFixed(4)})
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setUseManualOverride(false);
                      setCalMethod('outflow-nse');
                    }}
                    className={`text-left px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                      !useManualOverride && calMethod === 'outflow-nse'
                        ? 'bg-[#1E2A78] text-white border-[#1E2A78]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="text-xs font-medium">Direct Outflow Optimization (Max NSE)</div>
                    <div
                      className={`text-[10.5px] font-mono ${
                        !useManualOverride && calMethod === 'outflow-nse'
                          ? 'text-sky-100'
                          : 'text-slate-500'
                      }`}
                    >
                      K = {calResult.directOptimalK.toFixed(2)} h · X = {calResult.directOptimalX.toFixed(3)} (NSE ={' '}
                      {calResult.directOptimalNse.toFixed(4)})
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setManualK(Number(calResult.appliedK.toFixed(1)));
                      setManualX(Number(calResult.appliedX.toFixed(2)));
                      setUseManualOverride(true);
                    }}
                    className={`text-left px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                      useManualOverride
                        ? 'bg-[#1E2A78] text-white border-[#1E2A78]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="text-xs font-medium">Manual Sensitivity Override (K, X)</div>
                    <div
                      className={`text-[10.5px] font-mono ${
                        useManualOverride ? 'text-sky-100' : 'text-slate-500'
                      }`}
                    >
                      Adjust K and X directly to inspect fit
                    </div>
                  </button>
                </div>
              </div>

              {useManualOverride && (
                <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700">Manual K</span>
                      <span className="font-mono font-semibold text-[#1E2A78]">{manualK.toFixed(1)} h</span>
                    </div>
                    <input
                      type="range"
                      min="2"
                      max="60"
                      step="0.5"
                      value={manualK}
                      onChange={(e) => setManualK(Number(e.target.value))}
                      className="w-full accent-[#1E2A78]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700">Manual X</span>
                      <span className="font-mono font-semibold text-[#1E2A78]">{manualX.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="0.5"
                      step="0.01"
                      value={manualX}
                      onChange={(e) => setManualX(Number(e.target.value))}
                      className="w-full accent-[#1E2A78]"
                    />
                  </div>
                </div>
              )}

              {/* Step Interval & Part 2 Initial Outflow */}
              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-200">
                <div>
                  <label htmlFor="musk-dt-input" className="block text-[11px] text-slate-600 mb-1">
                    Interval Δt (h)
                  </label>
                  <input
                    id="musk-dt-input"
                    type="number"
                    min="0.5"
                    step="1"
                    value={calConfig.timeStepHours}
                    onChange={(e) =>
                      setCalConfig((c) => ({
                        ...c,
                        timeStepHours: Math.max(0.5, Number(e.target.value) || 6),
                      }))
                    }
                    className="w-full px-2 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="musk-hyp-q0" className="block text-[11px] text-slate-600 mb-1">
                    Part 2 Init O₀ (m³/s)
                  </label>
                  <input
                    id="musk-hyp-q0"
                    type="number"
                    min="0"
                    step="1"
                    value={calConfig.hypotheticalInitialOutflow}
                    onChange={(e) =>
                      setCalConfig((c) => ({
                        ...c,
                        hypotheticalInitialOutflow: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full px-2 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
                  />
                </div>
              </div>

              {/* Textbook Multi-Trial X Comparison Table */}
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">Trial-X Loop Comparison</span>
                  <span className="text-[10.5px] text-slate-400">Click row to plot</span>
                </div>
                <table className="w-full text-[11px] font-mono tabular-nums border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 text-left">
                      <th className="py-1">Trial X</th>
                      <th className="py-1 text-right">Slope K (h)</th>
                      <th className="py-1 text-right">Loop R²</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {calResult.trialSweep.map((row) => {
                      const isBest =
                        Math.abs(row.xTrial - calResult.loopOptimalX) < 0.03;
                      const isSelected = Math.abs(row.xTrial - activeTrialX) < 0.008;
                      return (
                        <tr
                          key={row.xTrial}
                          onClick={() => setTrialXOverride(row.xTrial)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[#EEF1FA] text-[#1E2A78] font-semibold'
                              : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <td className="py-1.5">
                            {row.xTrial.toFixed(2)} {isBest ? '★' : ''}
                          </td>
                          <td className="py-1.5 text-right">{row.slopeKHours.toFixed(2)}</td>
                          <td className="py-1.5 text-right">{row.rSquared.toFixed(4)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* CSV / TSV Paste Importer */}
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <button
                  type="button"
                  onClick={() => setShowPasteBox((v) => !v)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1E2A78] bg-[#EEF1FA] hover:bg-[#E0E6F6] rounded-lg cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{showPasteBox ? 'Close CSV Paste' : 'Paste Observed & Hypothetical Data'}</span>
                </button>
                {showPasteBox && (
                  <div className="space-y-2">
                    <textarea
                      rows={5}
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                      placeholder={'0, 22, 22, 30\n6, 23, 21, 44\n12, 35, 21, 72\n...'}
                      className="w-full p-2 font-mono text-xs bg-slate-50 border border-slate-300 rounded-lg"
                    />
                    {pasteError && <p className="text-[11px] text-rose-600">{pasteError}</p>}
                    <button
                      type="button"
                      onClick={handleApplyPaste}
                      className="w-full py-1.5 text-xs font-medium bg-[#1E2A78] hover:bg-[#16205E] text-white rounded-lg cursor-pointer"
                    >
                      Apply Pasted Reach Data
                    </button>
                  </div>
                )}
              </div>
            </aside>

            {/* Right Interactive Visualization Stack */}
            <div className="flex-1 min-w-0 w-full space-y-5">
              {/* CHART 1: FULL WILSON EX. 8.1 & 8.2 CALIBRATION + HYPOTHETICAL ROUTING */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Observed Calibration &amp; Part 2 Hypothetical Routed Flood
                    </h2>
                    <p className="text-xs text-slate-500">
                      Solid curves: observed calibration event (Ex. 8.1) · Dashed curves: hypothetical design flood routed with calibrated (K, X) (Ex. 8.2)
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        exportModulePng(
                          calHydroSvgRef.current,
                          'Muskingum Calibration & Hypothetical Flood Routing',
                          `K = ${calResult.appliedK.toFixed(2)} h · X = ${calResult.appliedX.toFixed(3)} · NSE = ${calResult.calibrationNse.toFixed(4)} · Hyp Peak = ${calResult.hypPeakOutflow.toFixed(1)} m³/s`,
                          'kntu-muskingum-calibration-hydrograph'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => exportModuleSvg(calHydroSvgRef.current, 'kntu-muskingum-calibration-hydrograph')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>SVG</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportCalibrationCsv}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>CSV</span>
                    </button>
                  </div>
                </div>

                {/* Series Layer Toggles + Legend */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-slate-600">
                    {showCalCurves && (
                      <>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-4 h-0.5 bg-[#1E2A78] inline-block" /> Obs Inflow I_obs
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-4 h-0.5 bg-[#0F766E] inline-block" /> Obs Discharge Q_obs
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-4 border-t-2 border-dotted border-[#059669] inline-block" /> Calibrated Q_sim
                        </span>
                      </>
                    )}
                    {showHypCurves && (
                      <>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-4 border-t-2 border-dashed border-[#0284C7] inline-block" /> Hypothetical Inflow
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-4 border-t-2 border-dashed border-[#B45309] inline-block" /> Hypothetical Routed Outflow
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={showCalCurves}
                        onChange={(e) => setShowCalCurves(e.target.checked)}
                        className="accent-[#1E2A78]"
                      />
                      <span>Calibration Event</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={showHypCurves}
                        onChange={(e) => setShowHypCurves(e.target.checked)}
                        className="accent-[#0284C7]"
                      />
                      <span>Hypothetical Flood</span>
                    </label>
                  </div>
                </div>

                <svg
                  ref={calHydroSvgRef}
                  viewBox={`0 0 ${W} ${H}`}
                  className="w-full h-auto max-w-full select-none"
                  role="img"
                  aria-label="Muskingum observed calibration and hypothetical routed flood hydrograph"
                  onMouseLeave={() => setHoverStepIdx(null)}
                >
                  {[0, 0.2, 0.4, 0.6, 0.8, 1].map((f, i) => {
                    const v = f * calMaxQ;
                    const y = toCalY(v);
                    return (
                      <g key={i}>
                        <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                        <text x={padL - 10} y={y + 4} textAnchor="end" fill="#64748B" fontSize="11" fontFamily="IBM Plex Mono, monospace">
                          {v.toFixed(0)}
                        </text>
                      </g>
                    );
                  })}

                  {calResult.steps
                    .filter((_, idx) => {
                      const total = calResult.steps.length;
                      const stepEvery = Math.max(1, Math.ceil((total - 1) / 8));
                      if (idx === total - 1) return true;
                      return idx % stepEvery === 0 && total - 1 - idx >= Math.max(1, Math.floor(stepEvery * 0.65));
                    })
                    .map((s) => (
                      <text
                        key={s.index}
                        x={toCalX(s.timeHours)}
                        y={padT + plotH + 20}
                        textAnchor="middle"
                        fill="#64748B"
                        fontSize="11"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {s.timeHours}h
                      </text>
                    ))}

                  <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#94A3B8" strokeWidth="1.2" />
                  <line x1={padL} y1={padT + plotH} x2={W - padR} y2={padT + plotH} stroke="#94A3B8" strokeWidth="1.2" />

                  {showHypCurves && (
                    <>
                      <path
                        d={buildPath((s) => s.hypotheticalInflow)}
                        fill="none"
                        stroke="#0284C7"
                        strokeWidth="2.3"
                        strokeDasharray="6 4"
                        strokeLinejoin="round"
                      />
                      <path
                        d={buildPath((s) => s.hypotheticalOutflow)}
                        fill="none"
                        stroke="#B45309"
                        strokeWidth="2.6"
                        strokeDasharray="6 4"
                        strokeLinejoin="round"
                      />
                      <circle
                        cx={toCalX(calResult.hypPeakOutflowTimeHours)}
                        cy={toCalY(calResult.hypPeakOutflow)}
                        r="4.5"
                        fill="#B45309"
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                      />
                    </>
                  )}

                  {showCalCurves && (
                    <>
                      <path
                        d={buildPath((s) => s.observedInflow)}
                        fill="none"
                        stroke="#1E2A78"
                        strokeWidth="2.4"
                        strokeLinejoin="round"
                      />
                      <path
                        d={buildPath((s) => s.observedOutflow)}
                        fill="none"
                        stroke="#0F766E"
                        strokeWidth="2.6"
                        strokeLinejoin="round"
                      />
                      <path
                        d={buildPath((s) => s.simulatedOutflow)}
                        fill="none"
                        stroke="#059669"
                        strokeWidth="2.2"
                        strokeDasharray="2.5 3.5"
                        strokeLinejoin="round"
                      />
                    </>
                  )}

                  {/* Interactive Hover Columns */}
                  {calResult.steps.map((s, idx) => (
                    <rect
                      key={s.index}
                      x={toCalX(s.timeHours) - plotW / (calResult.steps.length * 2)}
                      y={padT}
                      width={plotW / calResult.steps.length}
                      height={plotH}
                      fill="transparent"
                      onMouseEnter={() => setHoverStepIdx(idx)}
                    />
                  ))}

                  {hoverStepIdx !== null && calResult.steps[hoverStepIdx] && (() => {
                    const st = calResult.steps[hoverStepIdx];
                    const hx = toCalX(st.timeHours);
                    const boxX = hx > W - 265 ? hx - 236 : hx + 12;
                    return (
                      <g pointerEvents="none">
                        <line
                          x1={hx}
                          y1={padT}
                          x2={hx}
                          y2={padT + plotH}
                          stroke="#1E2A78"
                          strokeWidth="1"
                          strokeDasharray="3 3"
                        />
                        <rect x={boxX} y={padT + 8} width={224} height={82} rx="6" fill="#0F172A" fillOpacity="0.93" />
                        <text x={boxX + 10} y={padT + 24} fill="#93C5FD" fontSize="10" fontFamily="IBM Plex Mono, monospace">
                          t = {st.timeHours} h · S = {st.cumulativeStorageMcm.toFixed(2)} MCM
                        </text>
                        <text x={boxX + 10} y={padT + 41} fill="#FFFFFF" fontSize="10.5" fontFamily="IBM Plex Mono, monospace">
                          Obs I/Q: {st.observedInflow.toFixed(1)} / {st.observedOutflow.toFixed(1)} m³/s
                        </text>
                        <text x={boxX + 10} y={padT + 57} fill="#6EE7B7" fontSize="10.5" fontFamily="IBM Plex Mono, monospace">
                          Calibrated Q: {st.simulatedOutflow.toFixed(1)} m³/s
                        </text>
                        <text x={boxX + 10} y={padT + 74} fill="#FCD34D" fontSize="10.5" fontFamily="IBM Plex Mono, monospace">
                          Hyp I/O: {st.hypotheticalInflow.toFixed(1)} → {st.hypotheticalOutflow.toFixed(1)} m³/s
                        </text>
                      </g>
                    );
                  })()}

                  <text
                    x={18}
                    y={padT + plotH / 2}
                    transform={`rotate(-90 18 ${padT + plotH / 2})`}
                    textAnchor="middle"
                    fill="#334155"
                    fontSize="11.5"
                    fontWeight="600"
                  >
                    Inflow &amp; Discharge (m³/s)
                  </text>
                  <text x={padL + plotW / 2} y={H - 10} textAnchor="middle" fill="#334155" fontSize="11.5" fontWeight="600">
                    Time t (hours)
                  </text>
                </svg>
              </section>

              {/* CHART 2: INTERACTIVE LIVE STORAGE-LOOP COLLAPSE EXPLORER */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      Interactive Muskingum Storage-Loop Calibration Explorer
                    </h3>
                    <p className="text-xs text-slate-500">
                      Drag trial <span className="font-mono">X</span> to watch the storage hysteresis loop collapse onto a single straight line whose slope equals <span className="font-mono">K</span> (hours).
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTrialXOverride(null)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#1E2A78] bg-[#EEF1FA] hover:bg-[#E0E6F6] rounded-lg cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Snap to Optimal X* ({calResult.loopOptimalX.toFixed(3)})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportModulePng(
                          loopSvgRef.current,
                          'Muskingum Storage-Loop Calibration Plot',
                          `Trial X = ${activeTrialX.toFixed(3)} · Slope K = ${loopEval.slopeKHours.toFixed(2)} h · R² = ${loopEval.rSquared.toFixed(4)}`,
                          'kntu-muskingum-storage-loop'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>PNG</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-5 items-center">
                  <svg
                    ref={loopSvgRef}
                    viewBox={`0 0 ${LW} ${LH}`}
                    className="w-full h-auto max-w-full"
                    role="img"
                    aria-label="Muskingum Storage versus Weighted Discharge calibration loop"
                  >
                    {[0, 0.25, 0.5, 0.75, 1].map((f, i) => {
                      const sv = minS + f * (maxS - minS);
                      const y = toLoopY(sv);
                      return (
                        <g key={i}>
                          <line x1={lPadL} y1={y} x2={LW - lPadR} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                          <text x={lPadL - 8} y={y + 4} textAnchor="end" fill="#64748B" fontSize="10" fontFamily="IBM Plex Mono, monospace">
                            {sv.toFixed(0)}
                          </text>
                        </g>
                      );
                    })}
                    {[0, 0.25, 0.5, 0.75, 1].map((f, i) => {
                      const wv = minW + f * (maxW - minW);
                      const x = toLoopX(wv);
                      return (
                        <text
                          key={i}
                          x={x}
                          y={lPadT + lPlotH + 16}
                          textAnchor="middle"
                          fill="#64748B"
                          fontSize="10"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {wv.toFixed(0)}
                        </text>
                      );
                    })}

                    <line x1={lPadL} y1={lPadT} x2={lPadL} y2={lPadT + lPlotH} stroke="#94A3B8" strokeWidth="1.2" />
                    <line x1={lPadL} y1={lPadT + lPlotH} x2={LW - lPadR} y2={lPadT + lPlotH} stroke="#94A3B8" strokeWidth="1.2" />

                    {/* Best-fit Straight Regression Line (Slope = K) */}
                    <line
                      x1={toLoopX(regX1)}
                      y1={Math.max(lPadT, Math.min(lPadT + lPlotH, toLoopY(regY1)))}
                      x2={toLoopX(regX2)}
                      y2={Math.max(lPadT, Math.min(lPadT + lPlotH, toLoopY(regY2)))}
                      stroke="#D97706"
                      strokeWidth="2"
                      strokeDasharray="6 4"
                    />

                    {/* Rising & Falling Storage Loop Limbs */}
                    <path d={risingLoopPath} fill="none" stroke="#1E2A78" strokeWidth="2.4" strokeLinejoin="round" />
                    <path d={fallingLoopPath} fill="none" stroke="#0F766E" strokeWidth="2.4" strokeLinejoin="round" />

                    {loopEval.points.map((pt) => (
                      <circle
                        key={pt.index}
                        cx={toLoopX(pt.weightedFlow)}
                        cy={toLoopY(pt.cumulativeStorageCmsHr)}
                        r="3"
                        fill={pt.index <= peakStorageIdx ? '#1E2A78' : '#0F766E'}
                        stroke="#FFFFFF"
                        strokeWidth="1"
                      />
                    ))}

                    <text x={lPadL + lPlotW / 2} y={LH - 6} textAnchor="middle" fill="#334155" fontSize="10.5" fontWeight="600">
                      Weighted Flow  X·I + (1 − X)·Q  (m³/s)
                    </text>
                    <text
                      x={15}
                      y={lPadT + lPlotH / 2}
                      transform={`rotate(-90 15 ${lPadT + lPlotH / 2})`}
                      textAnchor="middle"
                      fill="#334155"
                      fontSize="10.5"
                      fontWeight="600"
                    >
                      Cum. Storage S (m³/s·h)
                    </text>
                  </svg>

                  {/* Live Loop Slider & Readouts */}
                  <div className="space-y-3.5 bg-slate-50 border border-slate-200 rounded-xl p-4">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium text-slate-700">Live Trial X</span>
                        <span className="font-mono font-bold text-[#1E2A78] tabular-nums">
                          {activeTrialX.toFixed(3)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="0.5"
                        step="0.005"
                        aria-label="Trial weighting factor X for storage loop collapse"
                        value={activeTrialX}
                        onChange={(e) => setTrialXOverride(Number(e.target.value))}
                        className="w-full accent-[#1E2A78]"
                      />
                      <div className="flex justify-between text-[10px] font-mono text-slate-400">
                        <span>0.00</span>
                        <span>0.25</span>
                        <span>0.50</span>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-slate-200 text-xs font-mono tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Slope K:</span>
                        <span className="font-bold text-slate-900">{loopEval.slopeKHours.toFixed(2)} h</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Linearity R²:</span>
                        <span className="font-bold text-teal-800">{loopEval.rSquared.toFixed(4)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Loop RMSE:</span>
                        <span className="text-slate-700">{loopEval.storageRmseCmsHr.toFixed(1)}</span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 space-y-1 text-[11px] text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-0.5 bg-[#1E2A78] inline-block" /> Rising storage limb
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-0.5 bg-[#0F766E] inline-block" /> Falling storage limb
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 border-t-2 border-dashed border-[#D97706] inline-block" /> Best-fit line (slope = K)
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* EDITABLE OBSERVED + HYPOTHETICAL ROUTING TABLE */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Interactive Reach Calibration &amp; Part 2 Hypothetical Flood Ledger
                    </h3>
                    <p className="text-xs text-slate-500">
                      Edit any observed inflow, observed outflow, or hypothetical flood ordinate to recalibrate (K, X) and re-route instantaneously.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addCalRow}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1E2A78] bg-[#EEF1FA] hover:bg-[#E0E6F6] rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add Step</span>
                  </button>
                </div>

                <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead className="sticky top-0 bg-white z-10">
                      <tr className="border-b border-slate-200 text-slate-500 font-medium text-left">
                        <th className="py-2 pr-2">Time (h)</th>
                        <th className="py-2 px-2">I_obs (m³/s)</th>
                        <th className="py-2 px-2">Q_obs (m³/s)</th>
                        <th className="py-2 px-2 text-right text-emerald-800">Q_sim (m³/s)</th>
                        <th className="py-2 px-2 text-right">Storage (MCM)</th>
                        <th className="py-2 px-2 text-[#0284C7]">I_hyp (m³/s)</th>
                        <th className="py-2 px-2 text-right text-amber-800">O_hyp (m³/s)</th>
                        <th className="py-2 pl-2 text-right">Del</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {calConfig.rows.map((row, idx) => {
                        const st = calResult.steps[idx];
                        return (
                          <tr key={idx} className="hover:bg-slate-50/80">
                            <td className="py-1 pr-2 text-slate-700">{row.timeHours}</td>
                            <td className="py-1 px-2">
                              <input
                                type="number"
                                min="0"
                                step="1"
                                aria-label={`Time ${row.timeHours}h observed inflow`}
                                value={row.observedInflow}
                                onChange={(e) => updateCalRow(idx, 'observedInflow', Number(e.target.value))}
                                className="w-18 px-1.5 py-1 bg-slate-50 border border-slate-200 rounded text-slate-900"
                              />
                            </td>
                            <td className="py-1 px-2">
                              <input
                                type="number"
                                min="0"
                                step="1"
                                aria-label={`Time ${row.timeHours}h observed outflow`}
                                value={row.observedOutflow}
                                onChange={(e) => updateCalRow(idx, 'observedOutflow', Number(e.target.value))}
                                className="w-18 px-1.5 py-1 bg-slate-50 border border-slate-200 rounded text-slate-900"
                              />
                            </td>
                            <td className="py-1 px-2 text-right text-emerald-800 font-semibold">
                              {st ? st.simulatedOutflow.toFixed(1) : '—'}
                            </td>
                            <td className="py-1 px-2 text-right text-slate-600">
                              {st ? st.cumulativeStorageMcm.toFixed(2) : '—'}
                            </td>
                            <td className="py-1 px-2">
                              <input
                                type="number"
                                min="0"
                                step="1"
                                aria-label={`Time ${row.timeHours}h hypothetical inflow`}
                                value={row.hypotheticalInflow}
                                onChange={(e) => updateCalRow(idx, 'hypotheticalInflow', Number(e.target.value))}
                                className="w-18 px-1.5 py-1 bg-sky-50/60 border border-sky-200 rounded text-slate-900"
                              />
                            </td>
                            <td className="py-1 px-2 text-right text-amber-800 font-semibold">
                              {st ? st.hypotheticalOutflow.toFixed(1) : '—'}
                            </td>
                            <td className="py-1 pl-2 text-right">
                              <button
                                type="button"
                                onClick={() => removeCalRow(idx)}
                                disabled={calConfig.rows.length <= 4}
                                aria-label={`Remove time step ${row.timeHours}h`}
                                className="text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </div>
        </>
      ) : (
        /* === MODE 2: DIRECT FORWARD REACH ROUTING SANDBOX === */
        <>
          <div
            role="status"
            className={`rounded-xl px-4 py-3 border flex items-start gap-3 text-xs ${
              fwdResult.isStable
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            {fwdResult.isStable ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div>
              <span className="font-semibold">
                {fwdResult.isStable ? 'Numerical Stability Verified: ' : 'Routing Stability Alert: '}
              </span>
              <span>{fwdResult.stabilityMessage}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500">Routing Coefficients (ΣC = 1)</div>
              <div className="mt-1 font-mono text-sm font-bold text-[#1E2A78] tabular-nums">
                C₀={fwdResult.c0.toFixed(3)} · C₁={fwdResult.c1.toFixed(3)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                C₂ = {fwdResult.c2.toFixed(3)} (Σ={fwdResult.coefficientSum.toFixed(3)})
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500">Peak Inflow I_max</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {fwdResult.peakInflow.toFixed(1)} m³/s
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                at t = {fwdResult.peakInflowTimeHours.toFixed(1)} h
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500">Peak Outflow O_max</div>
              <div className="mt-1 font-mono text-xl font-bold text-teal-800 tabular-nums">
                {fwdResult.peakOutflow.toFixed(1)} m³/s
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                at t = {fwdResult.peakOutflowTimeHours.toFixed(1)} h
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500">Peak Attenuation &amp; Lag</div>
              <div className="mt-1 font-mono text-xl font-bold text-[#1E2A78] tabular-nums">
                −{fwdResult.attenuationPercent.toFixed(1)}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                ΔQ={fwdResult.attenuationCms.toFixed(1)} · Lag={fwdResult.peakLagHours.toFixed(1)} h
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 lg:col-span-1">
              <div className="text-[11px] font-medium text-slate-500">Peak Channel Storage</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {fwdResult.maxStorageMcm.toFixed(2)} MCM
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                Prism + Wedge volume
              </div>
            </div>
          </div>

          <div className="flex flex-col xl:flex-row gap-6 items-start">
            <aside className="w-full xl:w-[340px] shrink-0 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Forward Routing Parameters</h2>
                <button
                  type="button"
                  onClick={() => {
                    setFwdConfig(structuredClone(DEFAULT_MUSKINGUM_CONFIG));
                    setRawSeriesText(DEFAULT_MUSKINGUM_CONFIG.inflowSeries.join(', '));
                  }}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#1E2A78] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>
              <div className="space-y-3.5">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700">Storage-Time Constant K</span>
                    <span className="font-mono font-semibold text-[#1E2A78] tabular-nums">{fwdConfig.kHours} h</span>
                  </div>
                  <input
                    type="range"
                    min="2"
                    max="36"
                    step="1"
                    value={fwdConfig.kHours}
                    onChange={(e) => setFwdConfig((c) => ({ ...c, kHours: Number(e.target.value) }))}
                    className="w-full accent-[#1E2A78]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700">Wedge Weighting Factor X</span>
                    <span className="font-mono font-semibold text-[#1E2A78] tabular-nums">{fwdConfig.xWeight.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="0.5"
                    step="0.02"
                    value={fwdConfig.xWeight}
                    onChange={(e) => setFwdConfig((c) => ({ ...c, xWeight: Number(e.target.value) }))}
                    className="w-full accent-[#1E2A78]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700">Routing Time Step Δt</span>
                    <span className="font-mono font-semibold text-[#1E2A78] tabular-nums">{fwdConfig.timeStepHours} h</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="24"
                    step="1"
                    value={fwdConfig.timeStepHours}
                    onChange={(e) => setFwdConfig((c) => ({ ...c, timeStepHours: Number(e.target.value) }))}
                    className="w-full accent-[#1E2A78]"
                  />
                </div>
              </div>
              <div className="pt-3 border-t border-slate-200 space-y-1.5">
                <label htmlFor="inflow-series-input" className="block text-xs font-medium text-slate-700">
                  Inflow Hydrograph Ordinates I_j (m³/s)
                </label>
                <textarea
                  id="inflow-series-input"
                  rows={4}
                  value={rawSeriesText}
                  onChange={(e) => handleFwdSeriesChange(e.target.value)}
                  className="w-full p-2.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-2 focus:outline-[#1E2A78]"
                />
              </div>
            </aside>

            <section className="flex-1 min-w-0 w-full bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Muskingum Flood Wave Attenuation &amp; Translation
                  </h2>
                  <p className="text-xs text-slate-500">
                    Upstream inflow hydrograph I(t) vs. routed downstream outflow hydrograph O(t)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportModulePng(
                        fwdHydroSvgRef.current,
                        'Muskingum Channel Flood Routing',
                        `K = ${fwdConfig.kHours} h · X = ${fwdConfig.xWeight.toFixed(2)} · Δt = ${fwdConfig.timeStepHours} h`,
                        'kntu-muskingum-routing'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => exportModuleSvg(fwdHydroSvgRef.current, 'kntu-muskingum-routing')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>SVG</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportFwdCsv}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>

              <svg
                ref={fwdHydroSvgRef}
                viewBox={`0 0 ${W} ${H}`}
                className="w-full h-auto max-w-full"
                role="img"
                aria-label="Muskingum forward flood routing hydrograph"
              >
                {[0, 0.25, 0.5, 0.75, 1].map((f, i) => {
                  const v = f * fwdMaxQ;
                  const y = toFwdY(v);
                  return (
                    <g key={i}>
                      <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                      <text x={padL - 10} y={y + 4} textAnchor="end" fill="#64748B" fontSize="11" fontFamily="IBM Plex Mono, monospace">
                        {v.toFixed(0)}
                      </text>
                    </g>
                  );
                })}
                {fwdResult.steps
                  .filter((_, idx) => idx % Math.max(1, Math.floor(fwdResult.steps.length / 8)) === 0)
                  .map((s) => (
                    <text
                      key={s.index}
                      x={toFwdX(s.timeHours)}
                      y={padT + plotH + 20}
                      textAnchor="middle"
                      fill="#64748B"
                      fontSize="11"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {s.timeHours}h
                    </text>
                  ))}
                <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#94A3B8" strokeWidth="1.2" />
                <line x1={padL} y1={padT + plotH} x2={W - padR} y2={padT + plotH} stroke="#94A3B8" strokeWidth="1.2" />
                <path d={fwdInflowPath} fill="none" stroke="#1E2A78" strokeWidth="2.6" strokeLinejoin="round" />
                <path d={fwdOutflowPath} fill="none" stroke="#0F766E" strokeWidth="2.8" strokeLinejoin="round" />
                <circle cx={toFwdX(fwdResult.peakInflowTimeHours)} cy={toFwdY(fwdResult.peakInflow)} r="4" fill="#1E2A78" />
                <circle cx={toFwdX(fwdResult.peakOutflowTimeHours)} cy={toFwdY(fwdResult.peakOutflow)} r="4" fill="#0F766E" />
                <text
                  x={18}
                  y={padT + plotH / 2}
                  transform={`rotate(-90 18 ${padT + plotH / 2})`}
                  textAnchor="middle"
                  fill="#334155"
                  fontSize="11.5"
                  fontWeight="600"
                >
                  Discharge (m³/s)
                </text>
                <text x={padL + plotW / 2} y={H - 10} textAnchor="middle" fill="#334155" fontSize="11.5" fontWeight="600">
                  Time t (hours)
                </text>
              </svg>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
