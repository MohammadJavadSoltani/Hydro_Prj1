import { useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Image as ImageIcon, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  AmcCondition,
  DEFAULT_SCS_CONFIG,
  ScsConvolutionConfig,
  solveScsConvolution,
} from '../../utils/scsConvolution';
import { exportGenericCsv, exportModulePng, exportModuleSvg } from '../../utils/exportUtils';

const PULSE_COLORS = ['#0284C7', '#0F766E', '#4F46E5', '#D97706', '#BE123C', '#7C3AED'];

export function ScsConvolutionModule() {
  const [config, setConfig] = useState<ScsConvolutionConfig>(() => structuredClone(DEFAULT_SCS_CONFIG));
  const svgRef = useRef<SVGSVGElement | null>(null);

  const result = useMemo(() => solveScsConvolution(config), [config]);

  const updateLandUse = (idx: number, patch: Partial<ScsConvolutionConfig['landUses'][number]>) => {
    setConfig((prev) => ({
      ...prev,
      landUses: prev.landUses.map((lu, i) => (i === idx ? { ...lu, ...patch } : lu)),
    }));
  };

  const addLandUse = () => {
    setConfig((prev) => ({
      ...prev,
      landUses: [
        ...prev.landUses,
        { id: `lu-${Date.now()}`, label: 'Sub-basin Land Cover', areaFraction: 15, cnII: 76 },
      ],
    }));
  };

  const removeLandUse = (idx: number) => {
    setConfig((prev) => ({
      ...prev,
      landUses: prev.landUses.length > 1 ? prev.landUses.filter((_, i) => i !== idx) : prev.landUses,
    }));
  };

  const updatePulse = (idx: number, val: number) => {
    setConfig((prev) => ({
      ...prev,
      stormPulsesMm: prev.stormPulsesMm.map((p, i) => (i === idx ? Math.max(0, val) : p)),
    }));
  };

  const addPulse = () => {
    setConfig((prev) => ({
      ...prev,
      stormPulsesMm: prev.stormPulsesMm.length < 6 ? [...prev.stormPulsesMm, 18] : prev.stormPulsesMm,
    }));
  };

  const removePulse = (idx: number) => {
    setConfig((prev) => ({
      ...prev,
      stormPulsesMm:
        prev.stormPulsesMm.length > 1 ? prev.stormPulsesMm.filter((_, i) => i !== idx) : prev.stormPulsesMm,
    }));
  };

  // Chart Geometry
  const W = 860;
  const H = 380;
  const padL = 64;
  const padR = 32;
  const padT = 30;
  const padB = 48;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxT = Math.max(1, result.steps[result.steps.length - 1]?.timeHours ?? 10);
  const maxQ = Math.max(10, Math.ceil((result.peakDirectRunoffCms * 1.18) / 10) * 10);
  const toX = (t: number) => padL + (t / maxT) * plotW;
  const toY = (q: number) => padT + plotH - (q / maxQ) * plotH;

  const totalPath = result.steps
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(s.timeHours).toFixed(1)} ${toY(s.totalDirectRunoffCms).toFixed(1)}`)
    .join(' ');

  const totalAreaPath = `${totalPath} L ${toX(maxT).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${padL} ${(
    padT + plotH
  ).toFixed(1)} Z`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maxQ);

  const handleExportCsv = () => {
    exportGenericCsv(
      `kntu-scs-convolution-amc-${config.amc}`,
      [
        'Time (h)',
        'Rainfall P (mm)',
        'Excess Pe (mm)',
        'Unit Hydrograph U (m3/s per cm)',
        ...result.pulseLabels,
        'Total Direct Runoff Q (m3/s)',
      ],
      result.steps.map((s) => [
        s.timeHours.toFixed(2),
        s.rainfallMm.toFixed(2),
        s.excessRainfallMm.toFixed(3),
        s.unitHydrographCmsPerCm.toFixed(3),
        ...s.pulseContributions.map((c) => c.toFixed(3)),
        s.totalDirectRunoffCms.toFixed(3),
      ])
    );
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Adjusted CN (AMC {config.amc})</div>
          <div className="mt-1 font-mono text-xl font-bold text-[#1E2A78] tabular-nums">
            {result.adjustedCn.toFixed(1)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            Composite CN_II = {result.compositeCnII.toFixed(1)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Retention S &amp; Abstraction I_a</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {result.potentialRetentionMm.toFixed(1)} mm
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            I_a = {result.initialAbstractionMm.toFixed(1)} mm (λ={config.initialAbstractionRatio})
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">SCS Excess Runoff Depth</div>
          <div className="mt-1 font-mono text-xl font-bold text-teal-800 tabular-nums">
            {result.totalRunoffDepthMm.toFixed(2)} mm
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            {(result.runoffRatio * 100).toFixed(1)}% of {result.totalRainfallMm.toFixed(1)} mm
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Peak Direct Runoff Q_p</div>
          <div className="mt-1 font-mono text-xl font-bold text-[#1E2A78] tabular-nums">
            {result.peakDirectRunoffCms.toFixed(1)} m³/s
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            at t = {result.peakTimeHours.toFixed(2)} h
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-medium text-slate-500">Synthetic UH Peak q_p</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {result.uhPeakCmsPerCm.toFixed(1)} m³/s
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            per 1 cm · T_p = {result.uhTimeToPeakHours.toFixed(2)} h
          </div>
        </div>
      </div>

      <div className="flex flex-col xl:flex-row gap-6 items-start">
        {/* Left Controls */}
        <aside className="w-full xl:w-[360px] shrink-0 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Watershed &amp; SCS-CN Inputs</h2>
            <button
              type="button"
              onClick={() => setConfig(structuredClone(DEFAULT_SCS_CONFIG))}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#1E2A78] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>

          {/* AMC Condition Toggle */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">
              Antecedent Moisture Condition (AMC)
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['I', 'II', 'III'] as AmcCondition[]).map((amc) => (
                <button
                  key={amc}
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, amc }))}
                  className={`py-2 px-2 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                    config.amc === amc
                      ? 'bg-[#1E2A78] text-white border-[#1E2A78]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  AMC {amc} {amc === 'I' ? '(Dry)' : amc === 'II' ? '(Avg)' : '(Wet)'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">Area (km²)</label>
              <input
                type="number"
                step="1"
                min="1"
                value={config.watershedAreaKm2}
                onChange={(e) => setConfig((c) => ({ ...c, watershedAreaKm2: Math.max(1, Number(e.target.value) || 1) }))}
                className="w-full px-2 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">t_c (h)</label>
              <input
                type="number"
                step="0.25"
                min="0.5"
                value={config.timeOfConcentrationHours}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, timeOfConcentrationHours: Math.max(0.5, Number(e.target.value) || 0.5) }))
                }
                className="w-full px-2 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">λ (I_a/S)</label>
              <input
                type="number"
                step="0.05"
                min="0.05"
                max="0.3"
                value={config.initialAbstractionRatio}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, initialAbstractionRatio: Math.max(0.01, Number(e.target.value) || 0.2) }))
                }
                className="w-full px-2 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
              />
            </div>
          </div>

          {/* Composite Land-Use Table */}
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">Composite Land-Use CN_II</span>
              <button
                type="button"
                onClick={addLandUse}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E2A78] hover:underline cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Add Zone
              </button>
            </div>
            <div className="space-y-2">
              {config.landUses.map((lu, idx) => (
                <div key={lu.id} className="grid grid-cols-[1fr_56px_54px_24px] gap-1.5 items-center">
                  <input
                    type="text"
                    value={lu.label}
                    onChange={(e) => updateLandUse(idx, { label: e.target.value })}
                    aria-label="Land use name"
                    className="px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded"
                  />
                  <input
                    type="number"
                    min="1"
                    value={lu.areaFraction}
                    onChange={(e) => updateLandUse(idx, { areaFraction: Number(e.target.value) || 0 })}
                    aria-label="Sub-basin area weight"
                    title="Area weight"
                    className="px-1.5 py-1 font-mono text-xs bg-slate-50 border border-slate-200 rounded tabular-nums"
                  />
                  <input
                    type="number"
                    min="30"
                    max="98"
                    value={lu.cnII}
                    onChange={(e) => updateLandUse(idx, { cnII: Number(e.target.value) || 70 })}
                    aria-label="Curve Number"
                    title="CN II"
                    className="px-1.5 py-1 font-mono text-xs bg-slate-50 border border-slate-200 rounded tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => removeLandUse(idx)}
                    aria-label="Remove land use zone"
                    className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Storm Pulses */}
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                Storm Rainfall Pulses (mm / {config.timeStepHours}h)
              </span>
              {config.stormPulsesMm.length < 6 && (
                <button
                  type="button"
                  onClick={addPulse}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E2A78] hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Pulse
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {config.stormPulsesMm.map((p, idx) => (
                <div key={idx} className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-md px-2 py-1">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: PULSE_COLORS[idx % PULSE_COLORS.length] }}
                  />
                  <span className="text-[11px] font-mono text-slate-500">P{idx + 1}</span>
                  <input
                    type="number"
                    min="0"
                    step="2"
                    value={p}
                    onChange={(e) => updatePulse(idx, Number(e.target.value) || 0)}
                    className="w-full bg-transparent font-mono text-xs text-slate-900 focus:outline-none tabular-nums"
                  />
                  {config.stormPulsesMm.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePulse(idx)}
                      aria-label={`Remove storm pulse ${idx + 1}`}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Right Convolution Chart + Table */}
        <section className="flex-1 min-w-0 w-full bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                SCS-CN Excess &amp; Discrete Unit Hydrograph Convolution
              </h2>
              <p className="text-xs text-slate-500">
                Individual lagged storm-pulse responses superposed into total direct runoff hydrograph Q(t)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  exportModulePng(
                    svgRef.current,
                    'SCS-CN & Unit Hydrograph Convolution',
                    `CN (${config.amc}) = ${result.adjustedCn.toFixed(1)} · Peak Q = ${result.peakDirectRunoffCms.toFixed(1)} m³/s · Total Excess = ${result.totalRunoffDepthMm.toFixed(1)} mm`,
                    'kntu-scs-convolution'
                  )
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>PNG</span>
              </button>
              <button
                type="button"
                onClick={() => exportModuleSvg(svgRef.current, 'kntu-scs-convolution')}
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

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
              <span className="w-4 h-0.5 bg-[#1E2A78] inline-block" /> Total Convolved DRH Q(t)
            </span>
            {result.pulseLabels.map((lbl, idx) => (
              <span key={idx} className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-0.5 inline-block"
                  style={{ backgroundColor: PULSE_COLORS[idx % PULSE_COLORS.length] }}
                />
                {lbl}
              </span>
            ))}
          </div>

          <div className="w-full max-w-full overflow-hidden">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${W} ${H}`}
              className="w-full h-auto max-w-full"
              role="img"
              aria-label="SCS-CN Unit Hydrograph Convolution Chart"
            >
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

              {result.steps
                .filter((_, idx) => idx % Math.max(1, Math.floor(result.steps.length / 8)) === 0)
                .map((s) => (
                  <text
                    key={s.step}
                    x={toX(s.timeHours)}
                    y={padT + plotH + 20}
                    textAnchor="middle"
                    fill="#64748B"
                    fontSize="11"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {s.timeHours.toFixed(0)}h
                  </text>
                ))}

              <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#94A3B8" strokeWidth="1.2" />
              <line x1={padL} y1={padT + plotH} x2={W - padR} y2={padT + plotH} stroke="#94A3B8" strokeWidth="1.2" />

              {/* Total Hydrograph Fill */}
              <path d={totalAreaPath} fill="rgba(30, 42, 120, 0.09)" />

              {/* Individual Pulse Hydrographs */}
              {config.stormPulsesMm.map((_, m) => {
                const d = result.steps
                  .map(
                    (s, i) =>
                      `${i === 0 ? 'M' : 'L'} ${toX(s.timeHours).toFixed(1)} ${toY(
                        s.pulseContributions[m] ?? 0
                      ).toFixed(1)}`
                  )
                  .join(' ');
                return (
                  <path
                    key={m}
                    d={d}
                    fill="none"
                    stroke={PULSE_COLORS[m % PULSE_COLORS.length]}
                    strokeWidth="1.8"
                    strokeDasharray="5 3"
                  />
                );
              })}

              {/* Superposed Total DRH */}
              <path d={totalPath} fill="none" stroke="#1E2A78" strokeWidth="3" strokeLinejoin="round" />

              {/* Peak Callout */}
              <circle cx={toX(result.peakTimeHours)} cy={toY(result.peakDirectRunoffCms)} r="4.5" fill="#1E2A78" />
              <text
                x={toX(result.peakTimeHours) + 10}
                y={Math.max(padT + 14, toY(result.peakDirectRunoffCms) - 8)}
                fill="#1E2A78"
                fontSize="11"
                fontWeight="600"
                fontFamily="IBM Plex Mono, monospace"
              >
                Q_p = {result.peakDirectRunoffCms.toFixed(1)} m³/s @ {result.peakTimeHours.toFixed(1)}h
              </text>

              <text
                x={18}
                y={padT + plotH / 2}
                transform={`rotate(-90 18 ${padT + plotH / 2})`}
                textAnchor="middle"
                fill="#334155"
                fontSize="11.5"
                fontWeight="600"
              >
                Direct Runoff Discharge Q (m³/s)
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
      </div>
    </div>
  );
}
