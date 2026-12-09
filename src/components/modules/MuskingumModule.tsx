import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Image as ImageIcon, RotateCcw } from 'lucide-react';
import { DEFAULT_MUSKINGUM_CONFIG, MuskingumConfig, solveMuskingumRouting } from '../../utils/routing';
import { exportGenericCsv, exportModulePng, exportModuleSvg } from '../../utils/exportUtils';

export function MuskingumModule() {
  const [config, setConfig] = useState<MuskingumConfig>(() => structuredClone(DEFAULT_MUSKINGUM_CONFIG));
  const [rawSeriesText, setRawSeriesText] = useState(() => DEFAULT_MUSKINGUM_CONFIG.inflowSeries.join(', '));
  const hydroSvgRef = useRef<SVGSVGElement | null>(null);

  const result = useMemo(() => solveMuskingumRouting(config), [config]);

  const handleSeriesChange = (text: string) => {
    setRawSeriesText(text);
    const parsed = text
      .split(/[\s,;]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 0);
    if (parsed.length >= 3) {
      setConfig((prev) => ({ ...prev, inflowSeries: parsed }));
    }
  };

  // Main Inflow/Outflow Hydrograph SVG
  const W = 860;
  const H = 340;
  const padL = 62;
  const padR = 28;
  const padT = 28;
  const padB = 46;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxT = Math.max(1, result.steps[result.steps.length - 1]?.timeHours ?? 10);
  const maxQ = Math.max(20, Math.ceil((Math.max(result.peakInflow, result.peakOutflow) * 1.16) / 20) * 20);
  const toX = (t: number) => padL + (t / maxT) * plotW;
  const toY = (q: number) => padT + plotH - (q / maxQ) * plotH;

  const inflowPath = result.steps
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(s.timeHours).toFixed(1)} ${toY(s.inflow).toFixed(1)}`)
    .join(' ');
  const outflowPath = result.steps
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(s.timeHours).toFixed(1)} ${toY(s.outflow).toFixed(1)}`)
    .join(' ');

  // Secondary Storage-Discharge Hysteresis Loop Geometry
  const LW = 420;
  const LH = 210;
  const lPadL = 56;
  const lPadR = 20;
  const lPadT = 20;
  const lPadB = 34;
  const maxS = Math.max(0.5, result.maxStorageMcm * 1.15);
  const toLX = (q: number) => lPadL + (q / maxQ) * (LW - lPadL - lPadR);
  const toLY = (sMcm: number) => lPadT + (LH - lPadT - lPadB) - (sMcm / maxS) * (LH - lPadT - lPadB);

  const loopPath = result.steps
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toLX(s.outflow).toFixed(1)} ${toLY(s.storageM3 / 1e6).toFixed(1)}`)
    .join(' ');

  const handleExportCsv = () => {
    exportGenericCsv(
      `kntu-muskingum-K${config.kHours}-X${config.xWeight}`,
      ['Step', 'Time (h)', 'Inflow I (m3/s)', 'Outflow O (m3/s)', 'Weighted Flow (m3/s)', 'Prism+Wedge Storage (MCM)'],
      result.steps.map((s) => [
        s.index,
        s.timeHours.toFixed(2),
        s.inflow.toFixed(3),
        s.outflow.toFixed(3),
        s.weightedFlow.toFixed(3),
        (s.storageM3 / 1e6).toFixed(4),
      ])
    );
  };

  return (
    <div className="space-y-5">
      {/* Explicit Stability Diagnostic Banner (Icon + Text, never hue-only) */}
      <div
        role="status"
        className={`rounded-xl px-4 py-3 border flex items-start gap-3 text-xs ${
          result.isStable
            ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
            : 'bg-amber-50 border-amber-300 text-amber-950'
        }`}
      >
        {result.isStable ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
        ) : (
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
        )}
        <div>
          <span className="font-semibold">
            {result.isStable ? 'Numerical Stability Verified: ' : 'Routing Stability Alert: '}
          </span>
          <span>{result.stabilityMessage}</span>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Routing Coefficients (ΣC = 1)</div>
          <div className="mt-1 font-mono text-sm font-bold text-[#1E2A78] tabular-nums">
            C₀={result.c0.toFixed(3)} · C₁={result.c1.toFixed(3)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            C₂ = {result.c2.toFixed(3)} (Σ={result.coefficientSum.toFixed(3)})
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Peak Inflow I_max</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {result.peakInflow.toFixed(1)} m³/s
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            at t = {result.peakInflowTimeHours.toFixed(1)} h
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Peak Outflow O_max</div>
          <div className="mt-1 font-mono text-xl font-bold text-teal-800 tabular-nums">
            {result.peakOutflow.toFixed(1)} m³/s
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            at t = {result.peakOutflowTimeHours.toFixed(1)} h
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Peak Attenuation &amp; Lag</div>
          <div className="mt-1 font-mono text-xl font-bold text-[#1E2A78] tabular-nums">
            −{result.attenuationPercent.toFixed(1)}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            ΔQ={result.attenuationCms.toFixed(1)} · Lag={result.peakLagHours.toFixed(1)} h
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-medium text-slate-500">Peak Channel Storage</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {result.maxStorageMcm.toFixed(2)} MCM
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            Prism + Wedge volume
          </div>
        </div>
      </div>

      <div className="flex flex-col xl:flex-row gap-6 items-start">
        {/* Left Controls */}
        <aside className="w-full xl:w-[340px] shrink-0 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Reach Routing Parameters</h2>
            <button
              type="button"
              onClick={() => {
                setConfig(structuredClone(DEFAULT_MUSKINGUM_CONFIG));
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
                <span className="font-mono font-semibold text-[#1E2A78] tabular-nums">{config.kHours} h</span>
              </div>
              <input
                type="range"
                min="2"
                max="36"
                step="1"
                value={config.kHours}
                onChange={(e) => setConfig((c) => ({ ...c, kHours: Number(e.target.value) }))}
                className="w-full accent-[#1E2A78]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">Wedge Weighting Factor X</span>
                <span className="font-mono font-semibold text-[#1E2A78] tabular-nums">{config.xWeight.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0"
                max="0.5"
                step="0.02"
                value={config.xWeight}
                onChange={(e) => setConfig((c) => ({ ...c, xWeight: Number(e.target.value) }))}
                className="w-full accent-[#1E2A78]"
              />
              <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                <span>0.00 (Reservoir)</span>
                <span>0.25 (River)</span>
                <span>0.50 (Pure Translation)</span>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">Routing Time Step Δt</span>
                <span className="font-mono font-semibold text-[#1E2A78] tabular-nums">{config.timeStepHours} h</span>
              </div>
              <input
                type="range"
                min="1"
                max="24"
                step="1"
                value={config.timeStepHours}
                onChange={(e) => setConfig((c) => ({ ...c, timeStepHours: Number(e.target.value) }))}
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
              onChange={(e) => handleSeriesChange(e.target.value)}
              className="w-full p-2.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-2 focus:outline-[#1E2A78]"
            />
            <p className="text-[11px] text-slate-500">
              Comma- or space-separated discharges at each Δt interval.
            </p>
          </div>
        </aside>

        {/* Right Visualizations */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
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
                      hydroSvgRef.current,
                      'Muskingum Channel Flood Routing',
                      `K = ${config.kHours} h · X = ${config.xWeight.toFixed(2)} · Δt = ${config.timeStepHours} h · Attenuation = ${result.attenuationPercent.toFixed(1)}%`,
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
                  onClick={() => exportModuleSvg(hydroSvgRef.current, 'kntu-muskingum-routing')}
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

            <div className="flex items-center gap-5 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-0.5 bg-[#1E2A78] inline-block" /> Upstream Inflow I(t)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-0.5 bg-[#0F766E] inline-block" /> Routed Outflow O(t)
              </span>
            </div>

            <svg
              ref={hydroSvgRef}
              viewBox={`0 0 ${W} ${H}`}
              className="w-full h-auto max-w-full"
              role="img"
              aria-label="Muskingum flood routing inflow and outflow hydrograph"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((f, i) => {
                const v = f * maxQ;
                const y = toY(v);
                return (
                  <g key={i}>
                    <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                    <text x={padL - 10} y={y + 4} textAnchor="end" fill="#64748B" fontSize="11" fontFamily="IBM Plex Mono, monospace">
                      {v.toFixed(0)}
                    </text>
                  </g>
                );
              })}

              {result.steps
                .filter((_, idx) => idx % Math.max(1, Math.floor(result.steps.length / 8)) === 0)
                .map((s) => (
                  <text
                    key={s.index}
                    x={toX(s.timeHours)}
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

              <path d={inflowPath} fill="none" stroke="#1E2A78" strokeWidth="2.6" strokeLinejoin="round" />
              <path d={outflowPath} fill="none" stroke="#0F766E" strokeWidth="2.8" strokeLinejoin="round" />

              <circle cx={toX(result.peakInflowTimeHours)} cy={toY(result.peakInflow)} r="4" fill="#1E2A78" />
              <circle cx={toX(result.peakOutflowTimeHours)} cy={toY(result.peakOutflow)} r="4" fill="#0F766E" />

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

          {/* Storage-Discharge Hysteresis Loop */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
            <div className="space-y-2 text-xs text-slate-600">
              <h3 className="text-sm font-semibold text-slate-900">Storage–Outflow Hysteresis Loop</h3>
              <p>
                Because rising flood waves carry wedge storage (<span className="font-mono">X &gt; 0</span>), channel storage for a given outflow is larger on the rising limb than on the falling limb, tracing a clockwise loop.
              </p>
              <div className="font-mono text-[11px] bg-slate-50 border border-slate-200 rounded-md p-2.5 text-slate-800">
                S = K · [ X·I + (1 − X)·O ]
                <br />
                O_(j+1) = {result.c0.toFixed(3)}·I_(j+1) + {result.c1.toFixed(3)}·I_j + {result.c2.toFixed(3)}·O_j
              </div>
            </div>

            <svg viewBox={`0 0 ${LW} ${LH}`} className="w-full h-auto max-w-full" role="img" aria-label="Storage vs Outflow Hysteresis Loop">
              <line x1={lPadL} y1={lPadT} x2={lPadL} y2={LH - lPadB} stroke="#94A3B8" strokeWidth="1.2" />
              <line x1={lPadL} y1={LH - lPadB} x2={LW - lPadR} y2={LH - lPadB} stroke="#94A3B8" strokeWidth="1.2" />
              <path d={loopPath} fill="rgba(15, 118, 110, 0.10)" stroke="#0F766E" strokeWidth="2.2" strokeLinejoin="round" />
              <text x={lPadL + (LW - lPadL - lPadR) / 2} y={LH - 8} textAnchor="middle" fill="#475569" fontSize="10.5" fontFamily="IBM Plex Mono, monospace">
                Outflow O (m³/s)
              </text>
              <text x={14} y={LH / 2} transform={`rotate(-90 14 ${LH / 2})`} textAnchor="middle" fill="#475569" fontSize="10.5" fontFamily="IBM Plex Mono, monospace">
                Storage (MCM)
              </text>
            </svg>
          </section>
        </div>
      </div>
    </div>
  );
}
