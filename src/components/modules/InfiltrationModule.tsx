import { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, Image as ImageIcon, Info, RotateCcw } from 'lucide-react';
import { InfiltrationConfig, SOIL_PRESETS, solveInfiltrationModels } from '../../utils/infiltration';
import { exportGenericCsv, exportModulePng, exportModuleSvg } from '../../utils/exportUtils';

function createInitialConfig(): InfiltrationConfig {
  const p = SOIL_PRESETS[1]; // Silt Loam (Chow Benchmark)
  return {
    durationHours: 4,
    timeStepHours: 0.25,
    stormIntensity: 24,
    f0: p.f0,
    fc: p.fc,
    k: p.k,
    K: p.K,
    psi: p.psi,
    thetaS: p.thetaS,
    thetaI: p.thetaI,
    sorptivity: p.sorptivity,
    transmissivityA: p.transmissivityA,
  };
}

export function InfiltrationModule() {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(SOIL_PRESETS[1].id);
  const [config, setConfig] = useState<InfiltrationConfig>(createInitialConfig);
  const [viewMode, setViewMode] = useState<'rate' | 'cumulative'>('rate');
  const svgRef = useRef<SVGSVGElement | null>(null);

  const result = useMemo(() => solveInfiltrationModels(config), [config]);

  const applySoilPreset = (presetId: string) => {
    const p = SOIL_PRESETS.find((s) => s.id === presetId);
    if (!p) return;
    setSelectedPresetId(presetId);
    setConfig((prev) => ({
      ...prev,
      f0: p.f0,
      fc: p.fc,
      k: p.k,
      K: p.K,
      psi: p.psi,
      thetaS: p.thetaS,
      thetaI: p.thetaI,
      sorptivity: p.sorptivity,
      transmissivityA: p.transmissivityA,
    }));
  };

  // SVG Chart Geometry
  const W = 860;
  const H = 370;
  const padL = 64;
  const padR = 28;
  const padT = 26;
  const padB = 48;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxT = Math.max(0.5, config.durationHours);
  const maxY = useMemo(() => {
    if (viewMode === 'rate') {
      const m = Math.max(
        config.stormIntensity * 1.15,
        config.f0 * 1.1,
        ...result.steps.slice(1).map((s) => Math.max(s.hortonRate, s.greenAmptRate, s.philipRate))
      );
      return Math.max(20, Math.ceil(m / 10) * 10);
    }
    const m = Math.max(
      result.totalStormDepthMm,
      result.hortonTotalInfilMm,
      result.greenAmptTotalInfilMm,
      result.philipTotalInfilMm
    );
    return Math.max(20, Math.ceil(m / 10) * 10);
  }, [viewMode, config.stormIntensity, config.f0, result]);

  const toX = (t: number) => padL + (t / maxT) * plotW;
  const toY = (v: number) => padT + plotH - (Math.min(maxY, Math.max(0, v)) / maxY) * plotH;

  const makePath = (getter: (s: (typeof result.steps)[number]) => number) =>
    result.steps
      .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(s.timeHours).toFixed(1)} ${toY(getter(s)).toFixed(1)}`)
      .join(' ');

  const hortonPath = makePath((s) => (viewMode === 'rate' ? s.hortonRate : s.hortonCum));
  const gaPath = makePath((s) => (viewMode === 'rate' ? s.greenAmptRate : s.greenAmptCum));
  const philipPath = makePath((s) => (viewMode === 'rate' ? s.philipRate : s.philipCum));

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maxY);
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maxT);

  const handleExportCsv = () => {
    exportGenericCsv(
      `kntu-infiltration-${selectedPresetId}`,
      [
        'Time (h)',
        'Horton f(t) (mm/h)',
        'Horton F(t) (mm)',
        'Green-Ampt f(t) (mm/h)',
        'Green-Ampt F(t) (mm)',
        'Philip f(t) (mm/h)',
        'Philip F(t) (mm)',
        'Storm i (mm/h)',
      ],
      result.steps.map((s) => [
        s.timeHours.toFixed(2),
        s.hortonRate.toFixed(3),
        s.hortonCum.toFixed(3),
        s.greenAmptRate.toFixed(3),
        s.greenAmptCum.toFixed(3),
        s.philipRate.toFixed(3),
        s.philipCum.toFixed(3),
        s.stormIntensity.toFixed(2),
      ])
    );
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Green-Ampt Ponding Time (t_p)</div>
          <div className="mt-1 font-mono text-xl font-bold text-[#1E2A78] tabular-nums">
            {result.greenAmptPondingTimeHours !== null
              ? `${result.greenAmptPondingTimeHours.toFixed(2)} h`
              : 'No Ponding'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            {result.greenAmptPondingDepthMm !== null
              ? `F_p = ${result.greenAmptPondingDepthMm.toFixed(1)} mm`
              : `i (${config.stormIntensity}) ≤ K (${config.K})`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Green-Ampt Total F(T)</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {result.greenAmptTotalInfilMm.toFixed(1)} mm
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            ψ·Δθ = {result.psiDeltaTheta.toFixed(1)} mm
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Horton Total F(T)</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {result.hortonTotalInfilMm.toFixed(1)} mm
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            f₀={config.f0} → f_c={config.fc} mm/h
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Philip Two-Term F(T)</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {result.philipTotalInfilMm.toFixed(1)} mm
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            S={config.sorptivity} · A={config.transmissivityA}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-medium text-slate-500">Green-Ampt Runoff Excess</div>
          <div className="mt-1 font-mono text-xl font-bold text-teal-800 tabular-nums">
            {result.greenAmptExcessMm.toFixed(1)} mm
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            of {result.totalStormDepthMm.toFixed(1)} mm rain
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex flex-col xl:flex-row gap-6 items-start">
        {/* Left Controls */}
        <aside className="w-full xl:w-[340px] shrink-0 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Soil &amp; Storm Parameters</h2>
            <button
              type="button"
              onClick={() => {
                setSelectedPresetId(SOIL_PRESETS[1].id);
                setConfig(createInitialConfig());
              }}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#1E2A78] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="soil-preset" className="block text-xs font-medium text-slate-700">
              USDA / Rawls Soil Texture Preset
            </label>
            <select
              id="soil-preset"
              value={selectedPresetId}
              onChange={(e) => applySoilPreset(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-2 focus:outline-[#1E2A78]"
            >
              {SOIL_PRESETS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Storm Intensity i (mm/h)
              </label>
              <input
                type="number"
                step="1"
                min="0"
                max="200"
                value={config.stormIntensity}
                onChange={(e) => setConfig((c) => ({ ...c, stormIntensity: Number(e.target.value) || 0 }))}
                className="w-full px-2.5 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Duration T (h)
              </label>
              <input
                type="number"
                step="0.5"
                min="1"
                max="12"
                value={config.durationHours}
                onChange={(e) => setConfig((c) => ({ ...c, durationHours: Math.max(0.5, Number(e.target.value) || 1) }))}
                className="w-full px-2.5 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
              />
            </div>
          </div>

          {/* Green-Ampt Group */}
          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            <div className="text-xs font-semibold text-[#1E2A78]">Green-Ampt Physical Parameters</div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Conductivity K (mm/h)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.1"
                  value={config.K}
                  onChange={(e) => setConfig((c) => ({ ...c, K: Math.max(0.1, Number(e.target.value) || 0.1) }))}
                  className="w-full px-2.5 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Suction Head ψ (mm)</label>
                <input
                  type="number"
                  step="5"
                  min="1"
                  value={config.psi}
                  onChange={(e) => setConfig((c) => ({ ...c, psi: Math.max(1, Number(e.target.value) || 1) }))}
                  className="w-full px-2.5 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Porosity θ_s</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.1"
                  max="0.7"
                  value={config.thetaS}
                  onChange={(e) => setConfig((c) => ({ ...c, thetaS: Number(e.target.value) || 0.4 }))}
                  className="w-full px-2.5 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Initial Moisture θ_i</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.02"
                  max="0.6"
                  value={config.thetaI}
                  onChange={(e) => setConfig((c) => ({ ...c, thetaI: Number(e.target.value) || 0.15 }))}
                  className="w-full px-2.5 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Horton & Philip Group */}
          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            <div className="text-xs font-semibold text-teal-800">Horton &amp; Philip Parameters</div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">f₀ (mm/h)</label>
                <input
                  type="number"
                  step="2"
                  value={config.f0}
                  onChange={(e) => setConfig((c) => ({ ...c, f0: Number(e.target.value) || 1 }))}
                  className="w-full px-2 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">f_c (mm/h)</label>
                <input
                  type="number"
                  step="0.5"
                  value={config.fc}
                  onChange={(e) => setConfig((c) => ({ ...c, fc: Number(e.target.value) || 0 }))}
                  className="w-full px-2 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">k (1/h)</label>
                <input
                  type="number"
                  step="0.1"
                  value={config.k}
                  onChange={(e) => setConfig((c) => ({ ...c, k: Math.max(0.05, Number(e.target.value) || 0.1) }))}
                  className="w-full px-2 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Philip Sorptivity S</label>
                <input
                  type="number"
                  step="1"
                  value={config.sorptivity}
                  onChange={(e) => setConfig((c) => ({ ...c, sorptivity: Number(e.target.value) || 0 }))}
                  className="w-full px-2.5 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Philip Transmissivity A</label>
                <input
                  type="number"
                  step="0.5"
                  value={config.transmissivityA}
                  onChange={(e) => setConfig((c) => ({ ...c, transmissivityA: Number(e.target.value) || 0 }))}
                  className="w-full px-2.5 py-1.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md tabular-nums"
                />
              </div>
            </div>
          </div>
        </aside>

        {/* Right Interactive Visualization & Exports */}
        <section className="flex-1 min-w-0 w-full bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Multi-Model Infiltration Comparison
              </h2>
              <p className="text-xs text-slate-500">
                Simultaneous Horton, Green-Ampt (Newton-Raphson), and Philip curves with ponding onset marker
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode('rate')}
                  className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                    viewMode === 'rate' ? 'bg-white text-[#1E2A78] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Capacity Rate f(t)
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cumulative')}
                  className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                    viewMode === 'cumulative' ? 'bg-white text-[#1E2A78] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Cumulative F(t)
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  exportModulePng(
                    svgRef.current,
                    'Infiltration Dynamics Comparison',
                    `Horton / Green-Ampt / Philip · i = ${config.stormIntensity} mm/h · K = ${config.K} mm/h`,
                    `kntu-infiltration-${viewMode}`
                  )
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>PNG</span>
              </button>
              <button
                type="button"
                onClick={() => exportModuleSvg(svgRef.current, `kntu-infiltration-${viewMode}`)}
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

          {/* Chart Legend */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 bg-[#1E2A78] inline-block" /> Green-Ampt (Implicit Newton-Raphson)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 bg-[#0F766E] inline-block" /> Horton Exponential
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 bg-[#D97706] inline-block" /> Philip Two-Term
            </span>
            {viewMode === 'rate' && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-0.5 border-t-2 border-dashed border-[#DC2626] inline-block" /> Rainfall Intensity i
              </span>
            )}
          </div>

          <div className="w-full max-w-full overflow-hidden">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${W} ${H}`}
              className="w-full h-auto max-w-full"
              role="img"
              aria-label="Infiltration dynamics chart comparing Green-Ampt, Horton, and Philip models"
            >
              {/* Grid lines */}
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

              {xTicks.map((val, i) => {
                const x = toX(val);
                return (
                  <g key={i}>
                    <line x1={x} y1={padT} x2={x} y2={padT + plotH} stroke="#F1F5F9" strokeWidth="1" />
                    <text
                      x={x}
                      y={padT + plotH + 20}
                      textAnchor="middle"
                      fill="#64748B"
                      fontSize="11"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {val.toFixed(1)} h
                    </text>
                  </g>
                );
              })}

              {/* Axes */}
              <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#94A3B8" strokeWidth="1.2" />
              <line x1={padL} y1={padT + plotH} x2={W - padR} y2={padT + plotH} stroke="#94A3B8" strokeWidth="1.2" />

              {/* Storm intensity reference line & ponding marker */}
              {viewMode === 'rate' && config.stormIntensity > 0 && (
                <>
                  <line
                    x1={padL}
                    y1={toY(config.stormIntensity)}
                    x2={W - padR}
                    y2={toY(config.stormIntensity)}
                    stroke="#DC2626"
                    strokeWidth="1.8"
                    strokeDasharray="6 4"
                  />
                  <text
                    x={W - padR - 6}
                    y={toY(config.stormIntensity) - 6}
                    textAnchor="end"
                    fill="#B91C1C"
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    i = {config.stormIntensity.toFixed(1)} mm/h
                  </text>
                </>
              )}

              {result.greenAmptPondingTimeHours !== null &&
                result.greenAmptPondingTimeHours <= maxT && (
                  <g>
                    <line
                      x1={toX(result.greenAmptPondingTimeHours)}
                      y1={padT}
                      x2={toX(result.greenAmptPondingTimeHours)}
                      y2={padT + plotH}
                      stroke="#1E2A78"
                      strokeWidth="1.2"
                      strokeDasharray="3 3"
                    />
                    <rect
                      x={Math.min(W - padR - 115, toX(result.greenAmptPondingTimeHours) + 6)}
                      y={padT + 8}
                      width="112"
                      height="22"
                      rx="4"
                      fill="#EEF1FA"
                      stroke="#1E2A78"
                      strokeWidth="0.8"
                    />
                    <text
                      x={Math.min(W - padR - 115, toX(result.greenAmptPondingTimeHours) + 6) + 56}
                      y={padT + 22}
                      textAnchor="middle"
                      fill="#1E2A78"
                      fontSize="10.5"
                      fontWeight="600"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      Ponding t_p={result.greenAmptPondingTimeHours.toFixed(2)}h
                    </text>
                  </g>
                )}

              {/* Curves */}
              <path d={philipPath} fill="none" stroke="#D97706" strokeWidth="2.2" strokeLinejoin="round" />
              <path d={hortonPath} fill="none" stroke="#0F766E" strokeWidth="2.4" strokeLinejoin="round" />
              <path d={gaPath} fill="none" stroke="#1E2A78" strokeWidth="2.8" strokeLinejoin="round" />

              {/* Axis Labels */}
              <text
                x={18}
                y={padT + plotH / 2}
                transform={`rotate(-90 18 ${padT + plotH / 2})`}
                textAnchor="middle"
                fill="#334155"
                fontSize="11.5"
                fontWeight="600"
              >
                {viewMode === 'rate' ? 'Infiltration Rate f(t) (mm/h)' : 'Cumulative Infiltration F(t) (mm)'}
              </text>
              <text
                x={padL + plotW / 2}
                y={H - 10}
                textAnchor="middle"
                fill="#334155"
                fontSize="11.5"
                fontWeight="600"
              >
                Elapsed Storm Time t (hours)
              </text>
            </svg>
          </div>

          {/* Analytical Summary Box */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5 text-slate-700">
              {result.greenAmptPondingTimeHours !== null ? (
                <CheckCircle2 className="w-4 h-4 text-[#1E2A78] shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <div>
                <span className="font-semibold text-slate-900">Ponding Diagnostic: </span>
                {result.greenAmptPondingTimeHours !== null
                  ? `Surface ponding initiates at t_p = ${result.greenAmptPondingTimeHours.toFixed(3)} h (F_p = ${result.greenAmptPondingDepthMm?.toFixed(2)} mm) because rainfall intensity (${config.stormIntensity} mm/h) exceeds saturated hydraulic conductivity K (${config.K} mm/h).`
                  : `All rainfall infiltrates without surface ponding because intensity i (${config.stormIntensity} mm/h) does not exceed hydraulic conductivity K (${config.K} mm/h).`}
              </div>
            </div>
            <div className="font-mono text-[11px] text-slate-600 shrink-0">
              Δθ = {result.deltaTheta.toFixed(3)} · M = {result.psiDeltaTheta.toFixed(1)} mm
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
