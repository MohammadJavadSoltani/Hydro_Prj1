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
  Trash2,
} from 'lucide-react';
import {
  UNIT_HYDROGRAPH_PRESETS,
  UhSolverMethod,
  UnitHydrographConfig,
  parseUhCalibrationPaste,
  solveUnitHydrograph,
} from '../../utils/unitHydrograph';
import { exportGenericCsv, exportModulePng, exportModuleSvg } from '../../utils/exportUtils';

type ChartViewTab = 'uh' | 'forecast' | 'calibration' | 'scurve';

const PULSE_COLORS = ['#0284C7', '#0F766E', '#4F46E5', '#D97706', '#BE123C', '#7C3AED'];

export function UnitHydrographModule() {
  const [config, setConfig] = useState<UnitHydrographConfig>(() =>
    structuredClone(UNIT_HYDROGRAPH_PRESETS[0])
  );
  const [activeChart, setActiveChart] = useState<ChartViewTab>('forecast');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const result = useMemo(() => solveUnitHydrograph(config), [config]);

  const handleSelectPreset = (presetId: string) => {
    const found = UNIT_HYDROGRAPH_PRESETS.find((p) => p.id === presetId);
    if (found) {
      setConfig(structuredClone(found));
      setHoverIdx(null);
    }
  };

  const updateCalibrationRow = (
    idx: number,
    field: 'excessRainMm' | 'observedDrhCms',
    val: number
  ) => {
    setConfig((prev) => ({
      ...prev,
      calibrationRows: prev.calibrationRows.map((row, i) =>
        i === idx ? { ...row, [field]: Math.max(0, Number.isFinite(val) ? val : 0) } : row
      ),
    }));
  };

  const addCalibrationRow = () => {
    setConfig((prev) => ({
      ...prev,
      calibrationRows: [
        ...prev.calibrationRows,
        {
          step: prev.calibrationRows.length + 1,
          excessRainMm: 0,
          observedDrhCms: 0,
        },
      ],
    }));
  };

  const removeCalibrationRow = (idx: number) => {
    setConfig((prev) => {
      if (prev.calibrationRows.length <= 3) return prev;
      return {
        ...prev,
        calibrationRows: prev.calibrationRows
          .filter((_, i) => i !== idx)
          .map((row, i) => ({ ...row, step: i + 1 })),
      };
    });
  };

  const updateDesignPulse = (idx: number, val: number) => {
    setConfig((prev) => ({
      ...prev,
      designStormPulsesMm: prev.designStormPulsesMm.map((p, i) =>
        i === idx ? Math.max(0, Number.isFinite(val) ? val : 0) : p
      ),
    }));
  };

  const addDesignPulse = () => {
    setConfig((prev) => ({
      ...prev,
      designStormPulsesMm:
        prev.designStormPulsesMm.length < 6
          ? [...prev.designStormPulsesMm, 10]
          : prev.designStormPulsesMm,
    }));
  };

  const removeDesignPulse = (idx: number) => {
    setConfig((prev) => ({
      ...prev,
      designStormPulsesMm:
        prev.designStormPulsesMm.length > 1
          ? prev.designStormPulsesMm.filter((_, i) => i !== idx)
          : prev.designStormPulsesMm,
    }));
  };

  const handleApplyPaste = () => {
    const parsed = parseUhCalibrationPaste(pasteText);
    if (parsed.length < 3) {
      setPasteError('Paste at least 3 numeric rows: ExcessRain(mm) ObservedDRH(m³/s).');
      return;
    }
    setConfig((prev) => ({
      ...prev,
      id: 'custom-pasted-uh',
      name: 'Custom Pasted Calibration Event',
      reference: `Imported ${parsed.length} periods · Δt = ${prev.timeStepHours} h`,
      calibrationRows: parsed,
    }));
    setPasteError(null);
    setShowPasteBox(false);
    setPasteText('');
  };

  const handleExportCsv = () => {
    const maxLen = Math.max(
      result.calibrationFit.length,
      result.unitHydrograph.length,
      result.designForecast.length
    );
    const headers = [
      'Period',
      'Time (h)',
      'Calib Excess Rain Pe (mm)',
      'Observed DRH Q_obs (m3/s)',
      `Derived UH U (m3/s per ${config.unitDepthMm} mm)`,
      'Reconstructed DRH Q_sim (m3/s)',
      'Residual (m3/s)',
      'Design Pulse (mm)',
      'Predicted Design DRH Q_design (m3/s)',
      `S-Curve Converted UH (${result.targetDurationHours} h)`,
    ];
    const rows = Array.from({ length: maxLen }, (_, i) => {
      const cal = result.calibrationFit[i];
      const uh = result.unitHydrograph[i];
      const fc = result.designForecast[i];
      const sc = result.convertedUh[i];
      const t = cal?.timeHours ?? fc?.timeHours ?? uh?.timeHours ?? (i + 1) * config.timeStepHours;
      return [
        i + 1,
        t.toFixed(2),
        cal ? cal.excessRainMm.toFixed(2) : '',
        cal ? cal.observedCms.toFixed(2) : '',
        uh ? uh.ordinateCms.toFixed(3) : '',
        cal ? cal.reconstructedCms.toFixed(3) : '',
        cal ? cal.residualCms.toFixed(3) : '',
        fc ? fc.designPulseMm.toFixed(2) : '',
        fc ? fc.totalDirectRunoffCms.toFixed(3) : '',
        sc ? sc.convertedUhCms.toFixed(3) : '',
      ];
    });
    exportGenericCsv(`kntu-unit-hydrograph-${config.id}`, headers, rows);
  };

  // Shared SVG geometry
  const W = 880;
  const H = 390;
  const padL = 68;
  const padR = 32;
  const padT = activeChart === 'forecast' ? 84 : 34;
  const padB = 48;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const chartMeta = useMemo(() => {
    if (activeChart === 'uh') {
      const data = result.unitHydrograph;
      const minVal = Math.min(0, ...data.map((d) => d.ordinateCms));
      const maxVal = Math.max(10, ...data.map((d) => d.ordinateCms)) * 1.15;
      return {
        title: `Derived ${config.timeStepHours}-hr Unit Hydrograph (per ${config.unitDepthMm} mm excess)`,
        subtitle: `Matrix deconvolution [P]{U} = {Q} · K = ${result.numUhOrdinates} ordinates · Implied basin area A = ${result.impliedAreaKm2.toFixed(1)} km²`,
        yLabel: `Unit Ordinate U (m³/s / ${config.unitDepthMm} mm)`,
        minVal,
        maxVal,
        count: data.length,
        maxT: Math.max(config.timeStepHours, data[data.length - 1]?.timeHours ?? 1),
      };
    }
    if (activeChart === 'calibration') {
      const data = result.calibrationFit;
      const maxVal =
        Math.max(
          10,
          ...data.map((d) => Math.max(d.observedCms, d.reconstructedCms))
        ) * 1.15;
      return {
        title: 'Calibration Verification: Observed vs. Reconstructed Direct Runoff',
        subtitle: `NSE = ${result.calibrationNse.toFixed(4)} · R² = ${result.calibrationR2.toFixed(4)} · RMSE = ${result.calibrationRmse.toFixed(2)} m³/s`,
        yLabel: 'Direct Runoff Discharge Q (m³/s)',
        minVal: 0,
        maxVal,
        count: data.length,
        maxT: Math.max(config.timeStepHours, data[data.length - 1]?.timeHours ?? 1),
      };
    }
    if (activeChart === 'scurve') {
      const data = result.convertedUh;
      const maxVal =
        Math.max(
          10,
          ...result.unitHydrograph.map((d) => d.ordinateCms),
          ...data.map((d) => d.convertedUhCms)
        ) * 1.18;
      return {
        title: `S-Hydrograph Duration Shift: ${config.timeStepHours} h → ${result.targetDurationHours} h Unit Hydrograph`,
        subtitle: `U_D'(t) = (D / D') · [S(t) − S(t − D')] · Equilibrium S-curve = ${result.equilibriumSCurveCms.toFixed(1)} m³/s (exact volume conservation)`,
        yLabel: `Unit Ordinate (m³/s / ${config.unitDepthMm} mm)`,
        minVal: 0,
        maxVal,
        count: data.length,
        maxT: Math.max(config.timeStepHours, data[data.length - 1]?.timeHours ?? 1),
      };
    }
    // Forecast chart
    const data = result.designForecast;
    const maxVal = Math.max(10, result.designPeakCms * 1.18);
    return {
      title: `Design Storm Direct Runoff Forecast (${config.designStormPulsesMm.join(' + ')} mm excess)`,
      subtitle: `Superposed pulse convolution Q_n = Σ (P_e,m / ${config.unitDepthMm}) · U_(n−m) · Peak Q_p = ${result.designPeakCms.toFixed(1)} m³/s at t = ${result.designPeakTimeHours.toFixed(1)} h`,
      yLabel: 'Predicted Direct Runoff Q (m³/s)',
      minVal: 0,
      maxVal,
      count: data.length,
      maxT: Math.max(config.timeStepHours, data[data.length - 1]?.timeHours ?? 1),
    };
  }, [activeChart, config, result]);

  const toX = (t: number) => padL + (t / Math.max(0.01, chartMeta.maxT)) * plotW;
  const ySpan = Math.max(1, chartMeta.maxVal - chartMeta.minVal);
  const toY = (v: number) => padT + plotH - ((v - chartMeta.minVal) / ySpan) * plotH;
  const zeroY = toY(0);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(
    (f) => chartMeta.minVal + f * (chartMeta.maxVal - chartMeta.minVal)
  );

  // Max design rainfall pulse for top inverted hyetograph bars
  const maxDesignRain = Math.max(5, ...config.designStormPulsesMm);

  return (
    <div className="space-y-5">
      {/* Calibration / Solver Status Banner */}
      {result.warning ? (
        <div
          role="alert"
          className="rounded-xl px-4 py-3 border bg-amber-50 border-amber-300 text-amber-950 flex items-start gap-3 text-xs"
        >
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <span className="font-semibold">Deconvolution Notice: </span>
            <span>{result.warning}</span>
          </div>
        </div>
      ) : (
        <div
          role="status"
          className="rounded-xl px-4 py-3 border bg-emerald-50 border-emerald-200 text-emerald-950 flex items-start gap-3 text-xs"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <span className="font-semibold">Unit Hydrograph Calibrated: </span>
            <span>
              Derived {result.numUhOrdinates} ordinates ({config.timeStepHours}-hr duration, per{' '}
              {config.unitDepthMm} mm) with NSE = {result.calibrationNse.toFixed(4)} and RMSE ={' '}
              {result.calibrationRmse.toFixed(2)} m³/s. Design storm [
              {config.designStormPulsesMm.join(', ')}] mm peaks at{' '}
              <strong className="font-mono">{result.designPeakCms.toFixed(1)} m³/s</strong> at t ={' '}
              {result.designPeakTimeHours.toFixed(1)} h.
            </span>
          </div>
        </div>
      )}

      {/* 5-Card KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">
            Derived UH Peak U_p (/{config.unitDepthMm} mm)
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-[#1E2A78] tabular-nums">
            {result.uhPeakCms.toFixed(1)} m³/s
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            at t = {result.uhPeakTimeHours.toFixed(1)} h · K = {result.numUhOrdinates} ordinates
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Implied Watershed Area A</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {result.impliedAreaKm2.toFixed(1)} km²
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            ΣU = {result.sumUhCms.toFixed(1)} m³/s
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Calibration Accuracy (NSE)</div>
          <div className="mt-1 font-mono text-xl font-bold text-teal-800 tabular-nums">
            {result.calibrationNse.toFixed(4)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            RMSE = {result.calibrationRmse.toFixed(2)} · Vol = {result.calibrationVolumeBalancePct.toFixed(1)}%
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Design Storm Peak Q_p</div>
          <div className="mt-1 font-mono text-xl font-bold text-[#1E2A78] tabular-nums">
            {result.designPeakCms.toFixed(1)} m³/s
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            at t = {result.designPeakTimeHours.toFixed(1)} h (ΣP_e = {result.designTotalExcessMm.toFixed(1)} mm)
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-medium text-slate-500">Design Direct Runoff Vol</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {result.designVolumeMcm.toFixed(2)} MCM
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            Duration = {(result.designForecast.length * config.timeStepHours).toFixed(1)} h
          </div>
        </div>
      </div>

      {/* Main Workspace Split */}
      <div className="flex flex-col xl:flex-row gap-6 items-start">
        {/* Left Interactive Controls */}
        <aside className="w-full xl:w-[360px] shrink-0 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Deconvolution &amp; Design Storm</h2>
            <button
              type="button"
              onClick={() => handleSelectPreset(UNIT_HYDROGRAPH_PRESETS[0].id)}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#1E2A78] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset KNTU</span>
            </button>
          </div>

          {/* Preset Selector */}
          <div className="space-y-1.5">
            <label htmlFor="uh-preset-select" className="block text-xs font-medium text-slate-700">
              Benchmark Dataset
            </label>
            <select
              id="uh-preset-select"
              value={UNIT_HYDROGRAPH_PRESETS.some((p) => p.id === config.id) ? config.id : 'custom'}
              onChange={(e) => handleSelectPreset(e.target.value)}
              className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-2 focus:outline-[#1E2A78]"
            >
              {UNIT_HYDROGRAPH_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name}
                </option>
              ))}
              {!UNIT_HYDROGRAPH_PRESETS.some((p) => p.id === config.id) && (
                <option value="custom">Custom Imported Event</option>
              )}
            </select>
            <p className="text-[11px] text-slate-500">{config.reference}</p>
          </div>

          {/* Solver Selector */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">Deconvolution Solver</span>
            <div className="grid grid-cols-1 gap-1.5">
              {(
                [
                  {
                    id: 'least-squares',
                    label: 'Matrix Least-Squares  (PᵀP)⁻¹PᵀQ',
                    hint: 'Optimal unbiased matrix inversion',
                  },
                  {
                    id: 'nnls',
                    label: 'Non-Negative Regularized (NNLS)',
                    hint: 'Enforces U ≥ 0 with Tikhonov smoothing',
                  },
                  {
                    id: 'forward-substitution',
                    label: 'Sequential Forward Substitution',
                    hint: 'Classic step-by-step algebraic recursion',
                  },
                ] as { id: UhSolverMethod; label: string; hint: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, solver: item.id }))}
                  className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                    config.solver === item.id
                      ? 'bg-[#1E2A78] text-white border-[#1E2A78]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="text-xs font-medium font-mono">{item.label}</div>
                  <div
                    className={`text-[10.5px] ${
                      config.solver === item.id ? 'text-sky-100' : 'text-slate-500'
                    }`}
                  >
                    {item.hint}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {config.solver === 'nnls' && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-700">Smoothness Regularization λ</span>
                <span className="font-mono font-semibold text-[#1E2A78] tabular-nums">
                  {config.regularizationLambda.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="0.4"
                step="0.01"
                value={config.regularizationLambda}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, regularizationLambda: Number(e.target.value) }))
                }
                className="w-full accent-[#1E2A78]"
              />
            </div>
          )}

          {/* Time Step, Unit Depth & S-Curve Target Duration */}
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-200">
            <div>
              <label htmlFor="uh-dt-input" className="block text-[11px] text-slate-600 mb-1">
                Δt (hr)
              </label>
              <input
                id="uh-dt-input"
                type="number"
                step="0.25"
                min="0.1"
                value={config.timeStepHours}
                onChange={(e) =>
                  setConfig((c) => ({
                    ...c,
                    timeStepHours: Math.max(0.1, Number(e.target.value) || 0.5),
                  }))
                }
                className="w-full px-2 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="uh-depth-select" className="block text-[11px] text-slate-600 mb-1">
                Unit Depth
              </label>
              <select
                id="uh-depth-select"
                value={config.unitDepthMm}
                onChange={(e) =>
                  setConfig((c) => ({
                    ...c,
                    unitDepthMm: Number(e.target.value) === 1 ? 1 : 10,
                  }))
                }
                className="w-full px-1.5 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md"
              >
                <option value={10}>10 mm</option>
                <option value={1}>1 mm</option>
              </select>
            </div>
            <div>
              <label htmlFor="uh-scurve-mult" className="block text-[11px] text-slate-600 mb-1">
                S-Curve D′
              </label>
              <select
                id="uh-scurve-mult"
                value={config.targetDurationMultiplier}
                onChange={(e) =>
                  setConfig((c) => ({
                    ...c,
                    targetDurationMultiplier: Math.max(1, Number(e.target.value) || 2),
                  }))
                }
                className="w-full px-1.5 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md"
              >
                {[1, 2, 3, 4, 5, 6].map((r) => (
                  <option key={r} value={r}>
                    {(r * config.timeStepHours).toFixed(1)} h
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Interactive Design Storm Excess Pulses Editor */}
          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                Design Storm Excess Pulses (mm / {config.timeStepHours}h)
              </span>
              {config.designStormPulsesMm.length < 6 && (
                <button
                  type="button"
                  onClick={addDesignPulse}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E2A78] hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Pulse
                </button>
              )}
            </div>

            <div className="space-y-2">
              {config.designStormPulsesMm.map((pulseMm, idx) => (
                <div
                  key={idx}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: PULSE_COLORS[idx % PULSE_COLORS.length] }}
                      />
                      <span className="font-mono text-slate-700">
                        Period {idx + 1} ({((idx + 1) * config.timeStepHours).toFixed(1)}h)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        aria-label={`Design storm pulse ${idx + 1} in mm`}
                        value={pulseMm}
                        onChange={(e) => updateDesignPulse(idx, Number(e.target.value))}
                        className="w-16 px-1.5 py-0.5 text-right font-mono text-xs bg-white border border-slate-300 rounded tabular-nums"
                      />
                      <span className="text-[11px] font-mono text-slate-500">mm</span>
                      {config.designStormPulsesMm.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeDesignPulse(idx)}
                          aria-label={`Remove design pulse ${idx + 1}`}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="60"
                    step="1"
                    value={Math.min(60, pulseMm)}
                    onChange={(e) => updateDesignPulse(idx, Number(e.target.value))}
                    aria-label={`Slide design storm pulse ${idx + 1}`}
                    className="w-full h-1.5 accent-[#0284C7]"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* CSV Paste Drawer */}
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1E2A78] bg-[#EEF1FA] hover:bg-[#E0E6F6] rounded-lg cursor-pointer transition-colors"
            >
              <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showPasteBox ? 'Close CSV / Excel Paste' : 'Paste Calibration Table (CSV/TSV)'}</span>
            </button>
            {showPasteBox && (
              <div className="space-y-2 pt-1">
                <textarea
                  rows={5}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={'10, 10\n30, 70\n20, 200\n0, 460\n...'}
                  className="w-full p-2 font-mono text-xs bg-slate-50 border border-slate-300 rounded-lg"
                />
                {pasteError && <p className="text-[11px] text-rose-600">{pasteError}</p>}
                <button
                  type="button"
                  onClick={handleApplyPaste}
                  className="w-full py-1.5 text-xs font-medium bg-[#1E2A78] hover:bg-[#16205E] text-white rounded-lg cursor-pointer"
                >
                  Apply Pasted Calibration Data
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Right Interactive Visualization + Full Live Table */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-slate-900">{chartMeta.title}</h2>
                <p className="text-xs text-slate-500">{chartMeta.subtitle}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    exportModulePng(
                      svgRef.current,
                      chartMeta.title,
                      chartMeta.subtitle,
                      `kntu-uh-${activeChart}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportModuleSvg(svgRef.current, `kntu-uh-${activeChart}`)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>SVG</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {/* Chart View Switcher Tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'forecast', label: `Design Forecast [${config.designStormPulsesMm.join(', ')} mm]` },
                  { id: 'uh', label: `Derived ${config.timeStepHours}-h Unit Hydrograph` },
                  { id: 'calibration', label: 'Calibration Fit (Obs vs Sim)' },
                  { id: 'scurve', label: `S-Curve Shift (${config.timeStepHours}h → ${result.targetDurationHours}h)` },
                ] as { id: ChartViewTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveChart(tab.id);
                    setHoverIdx(null);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    activeChart === tab.id
                      ? 'bg-[#1E2A78] text-white border-[#1E2A78]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Interactive Legend */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
              {activeChart === 'forecast' && (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                    <span className="w-4 h-0.5 bg-[#1E2A78] inline-block" /> Total Predicted DRH Q(t)
                  </span>
                  {result.designPulseLabels.map((lbl, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1.5">
                      <span
                        className="w-3 h-0.5 inline-block"
                        style={{ backgroundColor: PULSE_COLORS[idx % PULSE_COLORS.length] }}
                      />
                      {lbl}
                    </span>
                  ))}
                </>
              )}
              {activeChart === 'uh' && (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                    <span className="w-4 h-0.5 bg-[#1E2A78] inline-block" /> Derived Unit Hydrograph U(t)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-[#0284C7]/20 border border-[#0284C7] inline-block" /> Discrete Ordinate Pulses
                  </span>
                </>
              )}
              {activeChart === 'calibration' && (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                    <span className="w-4 h-0.5 bg-[#0F766E] inline-block" /> Reconstructed Q_sim = [P]&#123;U&#125;
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#1E2A78] inline-block" /> Observed Gauged Q_obs
                  </span>
                </>
              )}
              {activeChart === 'scurve' && (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                    <span className="w-4 h-0.5 bg-[#0F766E] inline-block" /> Converted {result.targetDurationHours}-h UH
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 h-0.5 bg-[#1E2A78] border-t border-dashed inline-block" /> Original {config.timeStepHours}-h UH
                  </span>
                </>
              )}
            </div>

            {/* Interactive SVG Plot */}
            <div className="w-full max-w-full overflow-hidden">
              <svg
                ref={svgRef}
                viewBox={`0 0 ${W} ${H}`}
                className="w-full h-auto max-w-full select-none"
                role="img"
                aria-label={chartMeta.title}
                onMouseLeave={() => setHoverIdx(null)}
              >
                {/* Inverted Excess Rainfall Hyetograph on Top of Design Forecast Chart */}
                {activeChart === 'forecast' && (
                  <g>
                    <rect
                      x={padL}
                      y={12}
                      width={plotW}
                      height={56}
                      fill="#F8FAFC"
                      stroke="#E2E8F0"
                      strokeWidth="1"
                    />
                    <text
                      x={padL + 8}
                      y={24}
                      fill="#475569"
                      fontSize="10"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      Design Excess Rainfall Pulses (mm)
                    </text>
                    {config.designStormPulsesMm.map((mm, idx) => {
                      const barW = Math.max(
                        14,
                        Math.min(44, (plotW / Math.max(4, result.designForecast.length)) * 0.65)
                      );
                      const cx = toX((idx + 1) * config.timeStepHours);
                      const bh = (mm / maxDesignRain) * 34;
                      return (
                        <g key={idx}>
                          <rect
                            x={cx - barW / 2}
                            y={28}
                            width={barW}
                            height={bh}
                            rx="2"
                            fill={PULSE_COLORS[idx % PULSE_COLORS.length]}
                            fillOpacity="0.82"
                          />
                          <text
                            x={cx}
                            y={28 + bh + 11}
                            textAnchor="middle"
                            fill="#0F172A"
                            fontSize="9.5"
                            fontWeight="600"
                            fontFamily="IBM Plex Mono, monospace"
                          >
                            {mm}mm
                          </text>
                        </g>
                      );
                    })}
                  </g>
                )}

                {/* Horizontal Gridlines */}
                {yTicks.map((val, i) => {
                  const y = toY(val);
                  return (
                    <g key={i}>
                      <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                      <text
                        x={padL - 10}
                        y={y + 4}
                        textAnchor="end"
                        fill="#64748B"
                        fontSize="11"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {val.toFixed(0)}
                      </text>
                    </g>
                  );
                })}

                {/* Zero Reference Line (visible if negative ordinates occur) */}
                {chartMeta.minVal < 0 && (
                  <line
                    x1={padL}
                    y1={zeroY}
                    x2={W - padR}
                    y2={zeroY}
                    stroke="#DC2626"
                    strokeWidth="1.2"
                    strokeDasharray="4 3"
                  />
                )}

                {/* Axes */}
                <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#94A3B8" strokeWidth="1.2" />
                <line
                  x1={padL}
                  y1={padT + plotH}
                  x2={W - padR}
                  y2={padT + plotH}
                  stroke="#94A3B8"
                  strokeWidth="1.2"
                />

                {/* CHART MODE 1: DESIGN STORM FORECAST */}
                {activeChart === 'forecast' && result.designForecast.length > 0 && (
                  <>
                    <path
                      d={
                        `M ${padL} ${toY(0).toFixed(1)} ` +
                        result.designForecast
                          .map((s) => `L ${toX(s.timeHours).toFixed(1)} ${toY(s.totalDirectRunoffCms).toFixed(1)}`)
                          .join(' ') +
                        ` L ${toX(result.designForecast[result.designForecast.length - 1].timeHours).toFixed(1)} ${toY(0).toFixed(1)} Z`
                      }
                      fill="rgba(30, 42, 120, 0.09)"
                    />
                    {config.designStormPulsesMm.map((_, m) => {
                      const d =
                        `M ${padL} ${toY(0).toFixed(1)} ` +
                        result.designForecast
                          .map(
                            (s) =>
                              `L ${toX(s.timeHours).toFixed(1)} ${toY(s.pulseContributions[m] ?? 0).toFixed(1)}`
                          )
                          .join(' ');
                      return (
                        <path
                          key={m}
                          d={d}
                          fill="none"
                          stroke={PULSE_COLORS[m % PULSE_COLORS.length]}
                          strokeWidth="1.9"
                          strokeDasharray="5 3"
                        />
                      );
                    })}
                    <path
                      d={
                        `M ${padL} ${toY(0).toFixed(1)} ` +
                        result.designForecast
                          .map((s) => `L ${toX(s.timeHours).toFixed(1)} ${toY(s.totalDirectRunoffCms).toFixed(1)}`)
                          .join(' ')
                      }
                      fill="none"
                      stroke="#1E2A78"
                      strokeWidth="3"
                      strokeLinejoin="round"
                    />
                    {result.designForecast.map((s, idx) => (
                      <g key={s.step}>
                        <circle
                          cx={toX(s.timeHours)}
                          cy={toY(s.totalDirectRunoffCms)}
                          r={hoverIdx === idx ? 5.5 : 3.5}
                          fill={hoverIdx === idx ? '#0F766E' : '#1E2A78'}
                          stroke="#FFFFFF"
                          strokeWidth="1.4"
                        />
                        <rect
                          x={toX(s.timeHours) - plotW / (result.designForecast.length * 2)}
                          y={padT}
                          width={plotW / result.designForecast.length}
                          height={plotH}
                          fill="transparent"
                          onMouseEnter={() => setHoverIdx(idx)}
                        />
                      </g>
                    ))}
                    <text
                      x={Math.min(W - 210, toX(result.designPeakTimeHours) + 10)}
                      y={Math.max(padT + 14, toY(result.designPeakCms) - 8)}
                      fill="#1E2A78"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      Peak Q = {result.designPeakCms.toFixed(1)} m³/s @ {result.designPeakTimeHours.toFixed(1)}h
                    </text>
                  </>
                )}

                {/* CHART MODE 2: DERIVED UNIT HYDROGRAPH */}
                {activeChart === 'uh' && result.unitHydrograph.length > 0 && (
                  <>
                    {result.unitHydrograph.map((u, idx) => {
                      const cx = toX(u.timeHours);
                      const barW = Math.max(12, Math.min(34, (plotW / result.unitHydrograph.length) * 0.45));
                      const yVal = toY(u.ordinateCms);
                      const top = Math.min(yVal, zeroY);
                      const h = Math.max(1, Math.abs(yVal - zeroY));
                      return (
                        <g key={u.index}>
                          <rect
                            x={cx - barW / 2}
                            y={top}
                            width={barW}
                            height={h}
                            rx="2"
                            fill={u.ordinateCms < 0 ? 'rgba(220, 38, 38, 0.25)' : 'rgba(2, 132, 199, 0.20)'}
                            stroke={u.ordinateCms < 0 ? '#DC2626' : '#0284C7'}
                            strokeWidth="1.2"
                          />
                          <rect
                            x={cx - plotW / (result.unitHydrograph.length * 2)}
                            y={padT}
                            width={plotW / result.unitHydrograph.length}
                            height={plotH}
                            fill="transparent"
                            onMouseEnter={() => setHoverIdx(idx)}
                          />
                        </g>
                      );
                    })}
                    <path
                      d={
                        `M ${padL} ${zeroY.toFixed(1)} ` +
                        result.unitHydrograph
                          .map((u) => `L ${toX(u.timeHours).toFixed(1)} ${toY(u.ordinateCms).toFixed(1)}`)
                          .join(' ')
                      }
                      fill="none"
                      stroke="#1E2A78"
                      strokeWidth="2.8"
                      strokeLinejoin="round"
                    />
                    {result.unitHydrograph.map((u, idx) => (
                      <circle
                        key={u.index}
                        cx={toX(u.timeHours)}
                        cy={toY(u.ordinateCms)}
                        r={hoverIdx === idx ? 5.5 : 3.6}
                        fill={u.ordinateCms < 0 ? '#DC2626' : '#1E2A78'}
                        stroke="#FFFFFF"
                        strokeWidth="1.4"
                      />
                    ))}
                    <text
                      x={Math.min(W - 210, toX(result.uhPeakTimeHours) + 10)}
                      y={Math.max(padT + 14, toY(result.uhPeakCms) - 8)}
                      fill="#1E2A78"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      U_p = {result.uhPeakCms.toFixed(1)} m³/s @ {result.uhPeakTimeHours.toFixed(1)}h
                    </text>
                  </>
                )}

                {/* CHART MODE 3: CALIBRATION VERIFICATION (OBS VS SIM) */}
                {activeChart === 'calibration' && result.calibrationFit.length > 0 && (
                  <>
                    <path
                      d={
                        `M ${padL} ${toY(0).toFixed(1)} ` +
                        result.calibrationFit
                          .map((s) => `L ${toX(s.timeHours).toFixed(1)} ${toY(s.reconstructedCms).toFixed(1)}`)
                          .join(' ')
                      }
                      fill="none"
                      stroke="#0F766E"
                      strokeWidth="2.8"
                      strokeLinejoin="round"
                    />
                    {result.calibrationFit.map((s, idx) => (
                      <g key={s.step}>
                        <line
                          x1={toX(s.timeHours)}
                          y1={toY(s.observedCms)}
                          x2={toX(s.timeHours)}
                          y2={toY(s.reconstructedCms)}
                          stroke="#D97706"
                          strokeWidth="1.6"
                        />
                        <circle
                          cx={toX(s.timeHours)}
                          cy={toY(s.observedCms)}
                          r={hoverIdx === idx ? 6 : 4.2}
                          fill="#1E2A78"
                          stroke="#FFFFFF"
                          strokeWidth="1.5"
                        />
                        <rect
                          x={toX(s.timeHours) - plotW / (result.calibrationFit.length * 2)}
                          y={padT}
                          width={plotW / result.calibrationFit.length}
                          height={plotH}
                          fill="transparent"
                          onMouseEnter={() => setHoverIdx(idx)}
                        />
                      </g>
                    ))}
                  </>
                )}

                {/* CHART MODE 4: S-HYDROGRAPH DURATION SHIFT */}
                {activeChart === 'scurve' && result.convertedUh.length > 0 && (
                  <>
                    <path
                      d={
                        `M ${padL} ${toY(0).toFixed(1)} ` +
                        result.unitHydrograph
                          .map((u) => `L ${toX(u.timeHours).toFixed(1)} ${toY(u.ordinateCms).toFixed(1)}`)
                          .join(' ')
                      }
                      fill="none"
                      stroke="#1E2A78"
                      strokeWidth="2"
                      strokeDasharray="6 4"
                    />
                    <path
                      d={
                        `M ${padL} ${toY(0).toFixed(1)} ` +
                        result.convertedUh
                          .map((s) => `L ${toX(s.timeHours).toFixed(1)} ${toY(s.convertedUhCms).toFixed(1)}`)
                          .join(' ') +
                        ` L ${toX(result.convertedUh[result.convertedUh.length - 1].timeHours).toFixed(1)} ${toY(0).toFixed(1)} Z`
                      }
                      fill="rgba(15, 118, 110, 0.12)"
                    />
                    <path
                      d={
                        `M ${padL} ${toY(0).toFixed(1)} ` +
                        result.convertedUh
                          .map((s) => `L ${toX(s.timeHours).toFixed(1)} ${toY(s.convertedUhCms).toFixed(1)}`)
                          .join(' ')
                      }
                      fill="none"
                      stroke="#0F766E"
                      strokeWidth="2.8"
                      strokeLinejoin="round"
                    />
                    {result.convertedUh.map((s, idx) => (
                      <g key={s.step}>
                        <circle
                          cx={toX(s.timeHours)}
                          cy={toY(s.convertedUhCms)}
                          r={hoverIdx === idx ? 5.5 : 3.2}
                          fill="#0F766E"
                          stroke="#FFFFFF"
                          strokeWidth="1.2"
                        />
                        <rect
                          x={toX(s.timeHours) - plotW / (result.convertedUh.length * 2)}
                          y={padT}
                          width={plotW / result.convertedUh.length}
                          height={plotH}
                          fill="transparent"
                          onMouseEnter={() => setHoverIdx(idx)}
                        />
                      </g>
                    ))}
                  </>
                )}

                {/* Interactive Crosshair & Hover Readout Card */}
                {hoverIdx !== null && (() => {
                  const tHover = (hoverIdx + 1) * config.timeStepHours;
                  const hx = toX(tHover);
                  const boxX = hx > W - 245 ? hx - 215 : hx + 12;
                  let line1 = `Period ${hoverIdx + 1} · t = ${tHover.toFixed(1)} h`;
                  let line2 = '';
                  let line3 = '';
                  if (activeChart === 'forecast' && result.designForecast[hoverIdx]) {
                    const f = result.designForecast[hoverIdx];
                    line2 = `Total Q = ${f.totalDirectRunoffCms.toFixed(1)} m³/s`;
                    line3 = f.pulseContributions
                      .map((c, i) => `P${i + 1}: ${c.toFixed(0)}`)
                      .join(' · ');
                  } else if (activeChart === 'uh' && result.unitHydrograph[hoverIdx]) {
                    const u = result.unitHydrograph[hoverIdx];
                    line2 = `U = ${u.ordinateCms.toFixed(2)} m³/s`;
                    line3 = `S-Curve = ${u.sCurveCms.toFixed(1)} m³/s`;
                  } else if (activeChart === 'calibration' && result.calibrationFit[hoverIdx]) {
                    const c = result.calibrationFit[hoverIdx];
                    line2 = `Obs: ${c.observedCms.toFixed(1)} · Sim: ${c.reconstructedCms.toFixed(1)}`;
                    line3 = `Residual = ${c.residualCms.toFixed(2)} m³/s`;
                  } else if (activeChart === 'scurve' && result.convertedUh[hoverIdx]) {
                    const sc = result.convertedUh[hoverIdx];
                    line2 = `${result.targetDurationHours}h UH = ${sc.convertedUhCms.toFixed(1)} m³/s`;
                    line3 = `S(t) = ${sc.sCurveCms.toFixed(0)} · S(t−D′) = ${sc.laggedSCurveCms.toFixed(0)}`;
                  }
                  if (!line2) return null;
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
                      <rect
                        x={boxX}
                        y={padT + 8}
                        width={202}
                        height={58}
                        rx="6"
                        fill="#0F172A"
                        fillOpacity="0.93"
                      />
                      <text x={boxX + 10} y={padT + 24} fill="#93C5FD" fontSize="10" fontFamily="IBM Plex Mono, monospace">
                        {line1}
                      </text>
                      <text x={boxX + 10} y={padT + 40} fill="#FFFFFF" fontSize="11" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
                        {line2}
                      </text>
                      <text x={boxX + 10} y={padT + 55} fill="#CBD5E1" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
                        {line3}
                      </text>
                    </g>
                  );
                })()}

                {/* X-Axis Ticks */}
                {Array.from({ length: chartMeta.count }, (_, idx) => {
                  const stepEvery = Math.max(1, Math.ceil(chartMeta.count / 10));
                  if (idx % stepEvery !== 0 && idx !== chartMeta.count - 1) return null;
                  const tVal = (idx + 1) * config.timeStepHours;
                  return (
                    <text
                      key={idx}
                      x={toX(tVal)}
                      y={padT + plotH + 20}
                      textAnchor="middle"
                      fill="#64748B"
                      fontSize="11"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {tVal.toFixed(1)}h
                    </text>
                  );
                })}

                {/* Axis Titles */}
                <text
                  x={18}
                  y={padT + plotH / 2}
                  transform={`rotate(-90 18 ${padT + plotH / 2})`}
                  textAnchor="middle"
                  fill="#334155"
                  fontSize="11.5"
                  fontWeight="600"
                >
                  {chartMeta.yLabel}
                </text>
                <text
                  x={padL + plotW / 2}
                  y={H - 10}
                  textAnchor="middle"
                  fill="#334155"
                  fontSize="11.5"
                  fontWeight="600"
                >
                  Time t (hours)
                </text>
              </svg>
            </div>
          </section>

          {/* Interactive Editable Calibration & Results Ledger */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Interactive Calibration Table, Derived Ordinates &amp; Design Forecast
                </h3>
                <p className="text-xs text-slate-500">
                  Edit any Excess Rainfall or Observed DRH cell to recompute [P]&#123;U&#125; = &#123;Q&#125; and the design forecast live.
                </p>
              </div>
              <button
                type="button"
                onClick={addCalibrationRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1E2A78] bg-[#EEF1FA] hover:bg-[#E0E6F6] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Period</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium text-left">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 px-2">Time (h)</th>
                    <th className="py-2 px-2">Calib P_e (mm)</th>
                    <th className="py-2 px-2">Observed Q_d (m³/s)</th>
                    <th className="py-2 px-2 text-right text-[#1E2A78]">
                      Derived U (/{config.unitDepthMm} mm)
                    </th>
                    <th className="py-2 px-2 text-right">Sim Q (m³/s)</th>
                    <th className="py-2 px-2 text-right">Residual</th>
                    <th className="py-2 px-2 text-right text-teal-800">
                      Design Q [{config.designStormPulsesMm.join(', ')}]
                    </th>
                    <th className="py-2 pl-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {config.calibrationRows.map((row, idx) => {
                    const uh = result.unitHydrograph[idx];
                    const cal = result.calibrationFit[idx];
                    const fc = result.designForecast[idx];
                    const isPeakDesign =
                      fc && Math.abs(fc.totalDirectRunoffCms - result.designPeakCms) < 1e-6 && result.designPeakCms > 0;
                    return (
                      <tr key={idx} className="hover:bg-slate-50/80">
                        <td className="py-1.5 pr-2 text-slate-400">{row.step}</td>
                        <td className="py-1.5 px-2 text-slate-700">
                          {(row.step * config.timeStepHours).toFixed(1)}
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            aria-label={`Period ${row.step} excess rainfall mm`}
                            value={row.excessRainMm}
                            onChange={(e) =>
                              updateCalibrationRow(idx, 'excessRainMm', Number(e.target.value))
                            }
                            className="w-20 px-2 py-1 bg-slate-50 border border-slate-200 rounded text-slate-900 focus:outline-2 focus:outline-[#1E2A78]"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="number"
                            min="0"
                            step="10"
                            aria-label={`Period ${row.step} observed direct runoff m3/s`}
                            value={row.observedDrhCms}
                            onChange={(e) =>
                              updateCalibrationRow(idx, 'observedDrhCms', Number(e.target.value))
                            }
                            className="w-24 px-2 py-1 bg-slate-50 border border-slate-200 rounded text-slate-900 focus:outline-2 focus:outline-[#1E2A78]"
                          />
                        </td>
                        <td
                          className={`py-1.5 px-2 text-right font-semibold ${
                            uh && uh.ordinateCms < 0 ? 'text-rose-600' : 'text-[#1E2A78]'
                          }`}
                        >
                          {uh ? uh.ordinateCms.toFixed(1) : '—'}
                        </td>
                        <td className="py-1.5 px-2 text-right text-slate-700">
                          {cal ? cal.reconstructedCms.toFixed(1) : '—'}
                        </td>
                        <td className="py-1.5 px-2 text-right text-slate-500">
                          {cal ? (cal.residualCms >= 0 ? '+' : '') + cal.residualCms.toFixed(1) : '—'}
                        </td>
                        <td
                          className={`py-1.5 px-2 text-right font-semibold ${
                            isPeakDesign ? 'text-[#1E2A78] bg-[#EEF1FA] rounded' : 'text-teal-800'
                          }`}
                        >
                          {fc ? fc.totalDirectRunoffCms.toFixed(1) : '—'}
                        </td>
                        <td className="py-1.5 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() => removeCalibrationRow(idx)}
                            disabled={config.calibrationRows.length <= 3}
                            aria-label={`Remove period ${row.step}`}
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
    </div>
  );
}
