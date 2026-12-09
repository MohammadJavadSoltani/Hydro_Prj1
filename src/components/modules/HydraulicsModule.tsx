import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Image as ImageIcon, RotateCcw } from 'lucide-react';
import {
  ChannelConfig,
  ChannelShape,
  DEFAULT_CHANNEL_CONFIG,
  MANNING_PRESETS,
  solveOpenChannelHydraulics,
} from '../../utils/hydraulics';
import { exportGenericCsv, exportModulePng, exportModuleSvg } from '../../utils/exportUtils';

const SHAPE_OPTIONS: { id: ChannelShape; label: string }[] = [
  { id: 'trapezoidal', label: 'Trapezoidal' },
  { id: 'rectangular', label: 'Rectangular' },
  { id: 'triangular', label: 'Triangular (V)' },
  { id: 'circular', label: 'Circular Pipe' },
];

export function HydraulicsModule() {
  const [config, setConfig] = useState<ChannelConfig>(() => structuredClone(DEFAULT_CHANNEL_CONFIG));
  const energySvgRef = useRef<SVGSVGElement | null>(null);

  const result = useMemo(() => solveOpenChannelHydraulics(config), [config]);

  // Specific Energy Curve SVG geometry
  const EW = 480;
  const EH = 330;
  const ePadL = 56;
  const ePadR = 24;
  const ePadT = 24;
  const ePadB = 44;
  const ePlotW = EW - ePadL - ePadR;
  const ePlotH = EH - ePadT - ePadB;

  const maxDepthPlot = Math.max(
    1,
    ...result.energyCurve.map((p) => p.depthM),
    result.normalDepthM * 1.2,
    result.criticalDepthM * 1.2
  );
  const maxEnergyPlot = Math.max(
    1,
    ...result.energyCurve.map((p) => p.energyM),
    result.specificEnergyM * 1.15
  );

  const toEX = (E: number) => ePadL + (Math.min(maxEnergyPlot, E) / maxEnergyPlot) * ePlotW;
  const toEY = (y: number) => ePadT + ePlotH - (Math.min(maxDepthPlot, y) / maxDepthPlot) * ePlotH;

  const energyPath = result.energyCurve
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${toEX(pt.energyM).toFixed(1)} ${toEY(pt.depthM).toFixed(1)}`)
    .join(' ');

  // 45° asymptote E = y
  const asymMax = Math.min(maxDepthPlot, maxEnergyPlot);

  // Scaled Cross-Section SVG geometry (360 x 260)
  const renderCrossSection = () => {
    const SW = 360;
    const SH = 260;
    const cx = SW / 2;
    const floorY = 210;

    if (config.shape === 'circular') {
      const D = Math.max(0.2, config.diameterM);
      const rPx = 76;
      const cy = floorY - rPx;
      const fillFrac = Math.min(1, result.normalDepthM / D);
      const waterY = floorY - fillFrac * (2 * rPx);
      const critY = floorY - Math.min(1, result.criticalDepthM / D) * (2 * rPx);
      return (
        <svg viewBox={`0 0 ${SW} ${SH}`} className="w-full h-auto max-w-full" role="img" aria-label="Circular channel cross-section">
          <defs>
            <clipPath id="circClip">
              <circle cx={cx} cy={cy} r={rPx} />
            </clipPath>
          </defs>
          <circle cx={cx} cy={cy} r={rPx} fill="#F8FAFC" stroke="#334155" strokeWidth="3.5" />
          <rect x={cx - rPx} y={waterY} width={rPx * 2} height={floorY - waterY + 2} fill="rgba(14, 165, 233, 0.34)" clipPath="url(#circClip)" />
          <line x1={cx - rPx} y1={waterY} x2={cx + rPx} y2={waterY} stroke="#0284C7" strokeWidth="2.4" clipPath="url(#circClip)" />
          <line x1={cx - rPx} y1={critY} x2={cx + rPx} y2={critY} stroke="#D97706" strokeWidth="1.6" strokeDasharray="5 3" clipPath="url(#circClip)" />
          <text x={cx} y={floorY + 24} textAnchor="middle" fill="#334155" fontSize="11" fontFamily="IBM Plex Mono, monospace">
            D = {D.toFixed(2)} m · y_n / D = {((result.normalDepthM / D) * 100).toFixed(1)}%
          </text>
        </svg>
      );
    }

    const wallDepth = Math.max(result.normalDepthM, result.criticalDepthM) * 1.35;
    const b = config.shape === 'triangular' ? 0 : Math.max(0.2, config.bottomWidthM);
    const z = config.shape === 'rectangular' ? 0 : Math.max(0, config.sideSlopeZ);
    const topWallW = b + 2 * z * wallDepth;
    const scale = Math.min(250 / Math.max(1, topWallW), 145 / Math.max(0.5, wallDepth));

    const bHalf = (b * scale) / 2;
    const wallTopHalf = (topWallW * scale) / 2;
    const wallTopY = floorY - wallDepth * scale;

    const ynY = floorY - result.normalDepthM * scale;
    const ynHalf = ((b + 2 * z * result.normalDepthM) * scale) / 2;

    const ycY = floorY - result.criticalDepthM * scale;
    const ycHalf = ((b + 2 * z * result.criticalDepthM) * scale) / 2;

    return (
      <svg viewBox={`0 0 ${SW} ${SH}`} className="w-full h-auto max-w-full" role="img" aria-label="Open channel cross-section">
        {/* Water polygon */}
        <polygon
          points={`${cx - ynHalf},${ynY} ${cx + ynHalf},${ynY} ${cx + bHalf},${floorY} ${cx - bHalf},${floorY}`}
          fill="rgba(14, 165, 233, 0.28)"
        />
        {/* Water surface line y_n */}
        <line x1={cx - ynHalf} y1={ynY} x2={cx + ynHalf} y2={ynY} stroke="#0284C7" strokeWidth="2.5" />
        {/* Critical depth line y_c */}
        <line x1={cx - ycHalf} y1={ycY} x2={cx + ycHalf} y2={ycY} stroke="#D97706" strokeWidth="1.8" strokeDasharray="5 3" />
        {/* Channel bed & walls */}
        <polyline
          points={`${cx - wallTopHalf},${wallTopY} ${cx - bHalf},${floorY} ${cx + bHalf},${floorY} ${cx + wallTopHalf},${wallTopY}`}
          fill="none"
          stroke="#334155"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <text x={cx + ynHalf + 6} y={ynY + 4} fill="#0369A1" fontSize="10.5" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
          y_n={result.normalDepthM.toFixed(2)}m
        </text>
        <text x={cx - ycHalf - 6} y={ycY + 4} textAnchor="end" fill="#B45309" fontSize="10.5" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
          y_c={result.criticalDepthM.toFixed(2)}m
        </text>
        <text x={cx} y={floorY + 24} textAnchor="middle" fill="#334155" fontSize="11" fontFamily="IBM Plex Mono, monospace">
          {config.shape === 'triangular' ? `V-Notch z=${z}:1` : `b = ${b.toFixed(2)} m · z = ${z}:1`}
        </text>
      </svg>
    );
  };

  const handleExportCsv = () => {
    exportGenericCsv(
      `kntu-open-channel-${config.shape}`,
      ['Depth y (m)', 'Specific Energy E(y) (m)'],
      result.energyCurve.map((pt) => [pt.depthM.toFixed(4), pt.energyM.toFixed(4)])
    );
  };

  return (
    <div className="space-y-5">
      {/* Flow Regime Banner (Explicit Icon + Text) */}
      <div
        role="status"
        className={`rounded-xl px-4 py-3 border flex items-start gap-3 text-xs ${
          result.exceedsCircularCapacity
            ? 'bg-amber-50 border-amber-300 text-amber-950'
            : 'bg-slate-50 border-slate-200 text-slate-800'
        }`}
      >
        {result.exceedsCircularCapacity ? (
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="w-4 h-4 text-[#1E2A78] shrink-0 mt-0.5" aria-hidden="true" />
        )}
        <div>
          <span className="font-semibold text-slate-900">
            Flow Regime: {result.flowRegime} (Fr = {result.froudeNumber.toFixed(3)}) —{' '}
          </span>
          {result.exceedsCircularCapacity
            ? 'Discharge exceeds full-pipe gravity Manning capacity (y/D ≈ 0.938); pressurized surcharge occurs.'
            : result.flowRegime === 'Supercritical' && result.sequentDepthM !== null
            ? `Rapid flow (y_n < y_c). A hydraulic jump transitions to sequent depth y₂ = ${result.sequentDepthM.toFixed(2)} m with head loss ΔE = ${result.jumpEnergyLossM?.toFixed(2)} m.`
            : `Tranquil gravity flow (y_n > y_c, S₀ < S_c = ${result.criticalSlope.toFixed(5)}).`}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Normal Depth y_n</div>
          <div className="mt-1 font-mono text-xl font-bold text-[#1E2A78] tabular-nums">
            {result.normalDepthM.toFixed(3)} m
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            A={result.normalGeom.areaM2.toFixed(2)} m² · R={result.normalGeom.hydraulicRadiusM.toFixed(2)} m
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Critical Depth y_c</div>
          <div className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">
            {result.criticalDepthM.toFixed(3)} m
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            E_min = {result.criticalEnergyM.toFixed(3)} m
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Mean Velocity V</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {result.velocityMs.toFixed(2)} m/s
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            V²/2g = {((result.velocityMs * result.velocityMs) / (2 * 9.80665)).toFixed(3)} m
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Froude Number Fr</div>
          <div className="mt-1 font-mono text-xl font-bold text-teal-800 tabular-nums">
            {result.froudeNumber.toFixed(3)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-medium">
            {result.flowRegime}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-medium text-slate-500">Specific Energy E</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {result.specificEnergyM.toFixed(3)} m
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            {result.sequentDepthM !== null ? `Jump y₂=${result.sequentDepthM.toFixed(2)} m` : `S_c=${result.criticalSlope.toFixed(4)}`}
          </div>
        </div>
      </div>

      <div className="flex flex-col xl:flex-row gap-6 items-start">
        {/* Left Controls */}
        <aside className="w-full xl:w-[340px] shrink-0 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Channel Geometry &amp; Roughness</h2>
            <button
              type="button"
              onClick={() => setConfig(structuredClone(DEFAULT_CHANNEL_CONFIG))}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#1E2A78] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {SHAPE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setConfig((c) => ({ ...c, shape: opt.id }))}
                className={`py-2 px-2.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                  config.shape === opt.id
                    ? 'bg-[#1E2A78] text-white border-[#1E2A78]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="space-y-3 pt-2">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-700 font-medium">Discharge Q</span>
                <span className="font-mono font-semibold text-[#1E2A78] tabular-nums">{config.dischargeCms.toFixed(1)} m³/s</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="80"
                step="0.5"
                value={config.dischargeCms}
                onChange={(e) => setConfig((c) => ({ ...c, dischargeCms: Number(e.target.value) }))}
                className="w-full accent-[#1E2A78]"
              />
            </div>

            {(config.shape === 'trapezoidal' || config.shape === 'rectangular') && (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">Bottom Width b</span>
                  <span className="font-mono font-semibold text-[#1E2A78] tabular-nums">{config.bottomWidthM.toFixed(1)} m</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="16"
                  step="0.5"
                  value={config.bottomWidthM}
                  onChange={(e) => setConfig((c) => ({ ...c, bottomWidthM: Number(e.target.value) }))}
                  className="w-full accent-[#1E2A78]"
                />
              </div>
            )}

            {(config.shape === 'trapezoidal' || config.shape === 'triangular') && (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">Side Slope z (H:1V)</span>
                  <span className="font-mono font-semibold text-[#1E2A78] tabular-nums">{config.sideSlopeZ.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.25"
                  max="4"
                  step="0.25"
                  value={config.sideSlopeZ}
                  onChange={(e) => setConfig((c) => ({ ...c, sideSlopeZ: Number(e.target.value) }))}
                  className="w-full accent-[#1E2A78]"
                />
              </div>
            )}

            {config.shape === 'circular' && (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">Pipe Diameter D</span>
                  <span className="font-mono font-semibold text-[#1E2A78] tabular-nums">{config.diameterM.toFixed(2)} m</span>
                </div>
                <input
                  type="range"
                  min="0.6"
                  max="6"
                  step="0.2"
                  value={config.diameterM}
                  onChange={(e) => setConfig((c) => ({ ...c, diameterM: Number(e.target.value) }))}
                  className="w-full accent-[#1E2A78]"
                />
              </div>
            )}

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-700 font-medium">Bed Slope S₀</span>
                <span className="font-mono font-semibold text-[#1E2A78] tabular-nums">{config.bedSlope.toFixed(4)} m/m</span>
              </div>
              <input
                type="range"
                min="0.0002"
                max="0.03"
                step="0.0002"
                value={config.bedSlope}
                onChange={(e) => setConfig((c) => ({ ...c, bedSlope: Number(e.target.value) }))}
                className="w-full accent-[#1E2A78]"
              />
            </div>

            <div className="pt-2 border-t border-slate-200 space-y-1.5">
              <label htmlFor="manning-preset" className="block text-xs font-medium text-slate-700">
                Manning Roughness n ({config.manningN.toFixed(3)})
              </label>
              <select
                id="manning-preset"
                value={config.manningN}
                onChange={(e) => setConfig((c) => ({ ...c, manningN: Number(e.target.value) }))}
                className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
              >
                {MANNING_PRESETS.map((p) => (
                  <option key={p.label} value={p.n}>
                    {p.label} (n = {p.n})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </aside>

        {/* Right Dual Visuals: Scaled Cross-Section + Specific Energy Curve */}
        <section className="flex-1 min-w-0 w-full bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Cross-Section Profile &amp; Specific Energy Diagram E(y)
              </h2>
              <p className="text-xs text-slate-500">
                Manning uniform flow solution paired with critical depth and Belanger hydraulic jump diagnostics
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  exportModulePng(
                    energySvgRef.current,
                    'Open-Channel Specific Energy Curve',
                    `${config.shape} · Q=${config.dischargeCms} m³/s · y_n=${result.normalDepthM.toFixed(2)} m · Fr=${result.froudeNumber.toFixed(2)}`,
                    `kntu-hydraulics-${config.shape}`
                  )
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>PNG</span>
              </button>
              <button
                type="button"
                onClick={() => exportModuleSvg(energySvgRef.current, `kntu-hydraulics-${config.shape}`)}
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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-center">
            {/* Scaled Channel Section */}
            <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-800">Scaled Channel Section</div>
              {renderCrossSection()}
            </div>

            {/* Specific Energy E(y) Curve */}
            <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-800">Specific Energy Curve E = y + V²/2g</div>
              <svg
                ref={energySvgRef}
                viewBox={`0 0 ${EW} ${EH}`}
                className="w-full h-auto max-w-full"
                role="img"
                aria-label="Specific Energy Curve E(y)"
              >
                {/* Numeric gridlines & axis ticks */}
                {[0, 0.25, 0.5, 0.75, 1].map((f, idx) => {
                  const yVal = f * maxDepthPlot;
                  const yPos = toEY(yVal);
                  const eVal = f * maxEnergyPlot;
                  const ePos = toEX(eVal);
                  return (
                    <g key={idx}>
                      <line x1={ePadL} y1={yPos} x2={EW - ePadR} y2={yPos} stroke="#E2E8F0" strokeWidth="1" />
                      <text x={ePadL - 8} y={yPos + 3.5} textAnchor="end" fill="#64748B" fontSize="10" fontFamily="IBM Plex Mono, monospace">
                        {yVal.toFixed(1)}
                      </text>
                      <text x={ePos} y={ePadT + ePlotH + 16} textAnchor="middle" fill="#64748B" fontSize="10" fontFamily="IBM Plex Mono, monospace">
                        {eVal.toFixed(1)}
                      </text>
                    </g>
                  );
                })}

                {/* 45-deg asymptote E = y */}
                <line
                  x1={toEX(0)}
                  y1={toEY(0)}
                  x2={toEX(asymMax)}
                  y2={toEY(asymMax)}
                  stroke="#CBD5E1"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                />

                <line x1={ePadL} y1={ePadT} x2={ePadL} y2={ePadT + ePlotH} stroke="#94A3B8" strokeWidth="1.2" />
                <line x1={ePadL} y1={ePadT + ePlotH} x2={EW - ePadR} y2={ePadT + ePlotH} stroke="#94A3B8" strokeWidth="1.2" />

                <path d={energyPath} fill="none" stroke="#1E2A78" strokeWidth="2.6" strokeLinejoin="round" />

                {/* Critical point (E_min, y_c) */}
                <circle cx={toEX(result.criticalEnergyM)} cy={toEY(result.criticalDepthM)} r="4.5" fill="#D97706" />
                <text
                  x={toEX(result.criticalEnergyM) + 8}
                  y={toEY(result.criticalDepthM) + 4}
                  fill="#B45309"
                  fontSize="10.5"
                  fontWeight="600"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  Critical (E_min={result.criticalEnergyM.toFixed(2)}m)
                </text>

                {/* Normal flow operating point (E_n, y_n) */}
                <circle cx={toEX(result.specificEnergyM)} cy={toEY(result.normalDepthM)} r="5" fill="#0284C7" />
                <text
                  x={Math.min(EW - 120, toEX(result.specificEnergyM) + 8)}
                  y={Math.max(ePadT + 14, toEY(result.normalDepthM) - 8)}
                  fill="#0369A1"
                  fontSize="10.5"
                  fontWeight="600"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  Normal ({result.specificEnergyM.toFixed(2)}m)
                </text>

                <text x={ePadL + ePlotW / 2} y={EH - 10} textAnchor="middle" fill="#334155" fontSize="11" fontWeight="600">
                  Specific Energy E (m)
                </text>
                <text
                  x={16}
                  y={ePadT + ePlotH / 2}
                  transform={`rotate(-90 16 ${ePadT + ePlotH / 2})`}
                  textAnchor="middle"
                  fill="#334155"
                  fontSize="11"
                  fontWeight="600"
                >
                  Flow Depth y (m)
                </text>
              </svg>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
