import { useMemo, useRef, useState } from 'react';
import { Download, Image as ImageIcon } from 'lucide-react';
import { ComputationResult, ProblemConfig } from '../types/hydrology';
import { exportChartPng, exportChartSvg } from '../utils/exportUtils';

export type ChartMode = 'combined' | 'unit-hydrograph' | 'mass-curve';

interface HydrologyChartProps {
  config: ProblemConfig;
  result: ComputationResult;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  activeMode: ChartMode;
  onChangeMode: (mode: ChartMode) => void;
}

function niceMax(value: number, fallback = 10): number {
  if (!Number.isFinite(value) || value <= 0) return fallback;
  const exp = Math.floor(Math.log10(value));
  const mag = Math.pow(10, exp);
  const norm = value / mag;
  let niceNorm = 1;
  if (norm <= 1) niceNorm = 1;
  else if (norm <= 1.2) niceNorm = 1.2;
  else if (norm <= 1.5) niceNorm = 1.5;
  else if (norm <= 2) niceNorm = 2;
  else if (norm <= 2.5) niceNorm = 2.5;
  else if (norm <= 3) niceNorm = 3;
  else if (norm <= 4) niceNorm = 4;
  else if (norm <= 5) niceNorm = 5;
  else if (norm <= 6) niceNorm = 6;
  else if (norm <= 8) niceNorm = 8;
  else niceNorm = 10;
  return niceNorm * mag;
}

function formatAxisTick(v: number, maxRef: number): string {
  if (maxRef >= 10000) return `${(v / 1000).toFixed(1)}k`;
  if (maxRef >= 1000) return `${(v / 1000).toFixed(1)}k`;
  if (maxRef >= 20) return v.toFixed(0);
  if (maxRef >= 2) return v.toFixed(1);
  return v.toFixed(2);
}

export function HydrologyChart({
  config,
  result,
  svgRef: externalRef,
  activeMode,
  onChangeMode,
}: HydrologyChartProps) {
  const internalRef = useRef<SVGSVGElement | null>(null);
  const svgRef = externalRef ?? internalRef;

  const [showBaseflow, setShowBaseflow] = useState(true);
  const [showPhiLine, setShowPhiLine] = useState(true);
  const [showMarkers, setShowMarkers] = useState(true);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const u = result.units;
  const rows = result.rows;
  const n = rows.length;

  const width = 920;
  const height = 520;
  const padLeft = 72;
  const padRight = 68;
  const plotW = width - padLeft - padRight;

  // Compute scales cleanly
  const maxRain = useMemo(
    () => niceMax(Math.max(...rows.map((r) => r.observedRainfallDepth), result.phiPerStep * 1.25, 0.5) * 1.12, 1),
    [rows, result.phiPerStep]
  );

  const maxFlow = useMemo(
    () => niceMax(Math.max(...rows.map((r) => r.observedStreamflow), 10) * 1.12, 100),
    [rows]
  );

  const maxDrh = useMemo(
    () => niceMax(Math.max(...rows.map((r) => r.directRunoff), 10) * 1.15, 100),
    [rows]
  );

  const maxUh = useMemo(
    () => niceMax(Math.max(...rows.map((r) => r.unitHydrographOrdinate), 1) * 1.15, 10),
    [rows]
  );

  const maxCumRain = useMemo(
    () => niceMax(Math.max(result.totalObservedRainfall, 1) * 1.12, 5),
    [result.totalObservedRainfall]
  );

  const xForIndex = (i: number) => {
    if (n <= 1) return padLeft + plotW / 2;
    return padLeft + (i / (n - 1)) * plotW;
  };

  // Label stride so X-axis timestamps never collide
  const labelStride = n > 18 ? Math.ceil(n / 10) : n > 12 ? 2 : 1;

  // Interactive hover handler
  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (n === 0 || activeMode === 'mass-curve') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    if (relX < padLeft - 12 || relX > width - padRight + 12) {
      setHoveredIdx(null);
      return;
    }
    const frac = Math.max(0, Math.min(1, (relX - padLeft) / plotW));
    const idx = Math.round(frac * Math.max(0, n - 1));
    setHoveredIdx(idx);
  };

  const chartTitle =
    activeMode === 'combined'
      ? 'Combined Hyetograph & Streamflow Hydrograph'
      : activeMode === 'unit-hydrograph'
      ? 'Direct Runoff & Storm Unit Hydrograph'
      : 'Cumulative Mass Curve & φ-Index Convergence';

  const handleQuickPng = async () => {
    const ok = await exportChartPng(svgRef.current, config, result, chartTitle);
    setExportStatus(ok ? 'PNG saved' : 'Export failed');
    setTimeout(() => setExportStatus(null), 2200);
  };

  const handleQuickSvg = () => {
    exportChartSvg(svgRef.current, config, chartTitle);
    setExportStatus('SVG saved');
    setTimeout(() => setExportStatus(null), 2200);
  };

  const inspectedRow = hoveredIdx !== null && rows[hoveredIdx] ? rows[hoveredIdx] : rows[result.peakDirectRunoffIndex] ?? rows[0];

  // Geometry constants for Combined view
  const hyetTop = 32;
  const hyetBottom = 184;
  const hyetH = hyetBottom - hyetTop;
  const hydroTop = 224;
  const hydroBottom = 456;
  const hydroH = hydroBottom - hydroTop;

  const yHyet = (depth: number) => hyetTop + (depth / maxRain) * hyetH;
  const yHydro = (flow: number) => hydroBottom - (flow / maxFlow) * hydroH;

  const barWidth = n > 1 ? Math.max(8, Math.min(34, (plotW / (n - 1)) * 0.62)) : 28;

  // Build paths for combined hydrograph
  const obsPoints = rows.map((r, i) => `${xForIndex(i).toFixed(1)},${yHydro(r.observedStreamflow).toFixed(1)}`).join(' ');
  const basePoints = rows.map((r, i) => `${xForIndex(i).toFixed(1)},${yHydro(r.baseflow).toFixed(1)}`).join(' ');

  const drhAreaPath = useMemo(() => {
    if (n === 0) return '';
    const topEdge = rows
      .map((r, i) => `${i === 0 ? 'M' : 'L'} ${xForIndex(i).toFixed(1)} ${yHydro(r.observedStreamflow).toFixed(1)}`)
      .join(' ');
    const bottomEdge = [...rows]
      .reverse()
      .map((r, revIdx) => {
        const origIdx = n - 1 - revIdx;
        return `L ${xForIndex(origIdx).toFixed(1)} ${yHydro(r.baseflow).toFixed(1)}`;
      })
      .join(' ');
    return `${topEdge} ${bottomEdge} Z`;
  }, [rows, n, maxFlow]);

  const baseAreaPath = useMemo(() => {
    if (n === 0) return '';
    const topEdge = rows
      .map((r, i) => `${i === 0 ? 'M' : 'L'} ${xForIndex(i).toFixed(1)} ${yHydro(r.baseflow).toFixed(1)}`)
      .join(' ');
    return `${topEdge} L ${xForIndex(n - 1).toFixed(1)} ${hydroBottom} L ${xForIndex(0).toFixed(1)} ${hydroBottom} Z`;
  }, [rows, n, maxFlow]);

  // Unit hydrograph view coordinates
  const uhTop = 44;
  const uhBottom = 448;
  const uhH = uhBottom - uhTop;
  const yDrhUh = (q: number) => uhBottom - (q / maxDrh) * uhH;
  const yUh = (val: number) => uhBottom - (val / maxUh) * uhH;

  const drhLineUh = rows.map((r, i) => `${xForIndex(i).toFixed(1)},${yDrhUh(r.directRunoff).toFixed(1)}`).join(' ');
  const uhLine = rows.map((r, i) => `${xForIndex(i).toFixed(1)},${yUh(r.unitHydrographOrdinate).toFixed(1)}`).join(' ');
  const uhArea =
    n > 0
      ? `M ${xForIndex(0).toFixed(1)} ${uhBottom} ` +
        rows.map((r, i) => `L ${xForIndex(i).toFixed(1)} ${yUh(r.unitHydrographOrdinate).toFixed(1)}`).join(' ') +
        ` L ${xForIndex(n - 1).toFixed(1)} ${uhBottom} Z`
      : '';

  // Mass curve & φ-iteration coordinates
  const massLeft = 72;
  const massWidth = 490;
  const massTop = 50;
  const massBottom = 444;
  const massH = massBottom - massTop;
  const xMass = (i: number) => (n <= 1 ? massLeft + massWidth / 2 : massLeft + (i / (n - 1)) * massWidth);
  const yMass = (val: number) => massBottom - (val / maxCumRain) * massH;

  const convLeft = 625;
  const convWidth = 250;
  const convTop = 50;
  const convBottom = 444;
  const convH = convBottom - convTop;
  const maxIterPhi = niceMax(Math.max(...result.phiIterations.map((it) => it.phiRate), result.phiIndexRate, 0.5) * 1.25, 1);

  return (
    <div className="w-full max-w-full flex-1 min-w-0 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="no-print px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full"
          role="tablist"
          aria-label="Hydrological chart views"
        >
          {(
            [
              { id: 'combined', label: 'Hyetograph & Hydrograph' },
              { id: 'unit-hydrograph', label: 'DRH & Unit Hydrograph' },
              { id: 'mass-curve', label: 'Mass Curve & φ-Trials' },
            ] as { id: ChartMode; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeMode === tab.id}
              onClick={() => {
                onChangeMode(tab.id);
                setHoveredIdx(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeMode === tab.id
                  ? 'bg-white text-[#1E2A78] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {exportStatus && (
            <span className="text-xs font-medium text-emerald-700" role="status">
              {exportStatus}
            </span>
          )}
          <button
            type="button"
            onClick={handleQuickPng}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>PNG</span>
          </button>
          <button
            type="button"
            onClick={handleQuickSvg}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>SVG</span>
          </button>
        </div>
      </div>

      {/* Live Inspection Readout & Layer Controls */}
      <div className="no-print px-4 sm:px-5 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
        {activeMode === 'mass-curve' ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-slate-700">
            <span className="font-sans font-semibold text-slate-900">Mass Balance:</span>
            <span>
              ΣP <strong className="text-[#1E2A78]">{result.totalObservedRainfall.toFixed(2)}</strong> {u.depth}
            </span>
            <span>
              ΣERH <strong className="text-[#0284C7]">{result.totalExcessRainfall.toFixed(2)}</strong> {u.depth}
            </span>
            <span>
              Abstractions <strong className="text-amber-700">{result.totalAbstraction.toFixed(2)}</strong> {u.depth}
            </span>
            <span>
              Converged φ <strong className="text-amber-700">{result.phiIndexRate.toFixed(3)}</strong> {u.intensity}
            </span>
          </div>
        ) : inspectedRow ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-slate-700">
            <span className="font-sans font-semibold text-slate-900">
              {hoveredIdx !== null ? 'Inspect' : 'Peak'}: {inspectedRow.timeLabel}
            </span>
            <span>
              Rain <strong className="text-slate-900">{inspectedRow.observedRainfallDepth.toFixed(2)}</strong> {u.depth}
            </span>
            <span>
              ERH <strong className="text-[#0284C7]">{inspectedRow.excessRainfall.toFixed(2)}</strong> {u.depth}
            </span>
            <span>
              Flow <strong className="text-[#1E2A78]">{inspectedRow.observedStreamflow.toLocaleString(undefined, { maximumFractionDigits: 1 })}</strong> {u.flow}
            </span>
            <span>
              DRH <strong className="text-[#0284C7]">{inspectedRow.directRunoff.toLocaleString(undefined, { maximumFractionDigits: 1 })}</strong> {u.flow}
            </span>
          </div>
        ) : (
          <span className="text-slate-500">Add data rows to inspect hydrograph ordinates.</span>
        )}

        {activeMode === 'combined' && (
          <div className="flex flex-wrap items-center gap-4 text-slate-600">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showBaseflow}
                onChange={(e) => setShowBaseflow(e.target.checked)}
                className="accent-[#1E2A78] rounded"
              />
              <span>Baseflow</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showPhiLine}
                onChange={(e) => setShowPhiLine(e.target.checked)}
                className="accent-[#1E2A78] rounded"
              />
              <span>φ-Index line</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showMarkers}
                onChange={(e) => setShowMarkers(e.target.checked)}
                className="accent-[#1E2A78] rounded"
              />
              <span>Points</span>
            </label>
          </div>
        )}
      </div>

      {/* SVG Plot Stage */}
      <div className="p-4 sm:p-5 flex-1 min-w-0 w-full flex flex-col justify-between gap-4 overflow-x-auto">
        {n === 0 ? (
          <div className="h-[420px] flex flex-col items-center justify-center text-center text-slate-500 border border-dashed border-slate-200 rounded-lg">
            <p className="text-sm font-medium text-slate-700">No hydrological records available</p>
            <p className="text-xs mt-1">Add rows in the Data Table below or load a benchmark dataset.</p>
          </div>
        ) : (
          <svg
            ref={svgRef}
            data-testid="hydrology-svg-chart"
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={chartTitle}
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setHoveredIdx(null)}
            className="block w-full max-w-full h-auto max-h-[540px] select-none cursor-crosshair"
          >
            {/* ==================== MODE 1: COMBINED INVERTED HYETOGRAPH + HYDROGRAPH ==================== */}
            {activeMode === 'combined' && (
              <g>
                {/* Top Hyetograph Gridlines & Y-Axis */}
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const val = maxRain * frac;
                  const y = yHyet(val);
                  return (
                    <g key={`hyet-grid-${frac}`}>
                      <line
                        x1={padLeft}
                        y1={y}
                        x2={width - padRight}
                        y2={y}
                        stroke={frac === 0 ? '#94A3B8' : '#E2E8F0'}
                        strokeWidth={frac === 0 ? 1.2 : 1}
                        strokeDasharray={frac === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={padLeft - 10}
                        y={y + 4}
                        textAnchor="end"
                        fill="#64748B"
                        fontSize="11"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {val.toFixed(val >= 10 ? 0 : 2)}
                      </text>
                    </g>
                  );
                })}

                {/* Hyetograph Y-Axis Title */}
                <text
                  x={18}
                  y={(hyetTop + hyetBottom) / 2}
                  transform={`rotate(-90 18 ${(hyetTop + hyetBottom) / 2})`}
                  textAnchor="middle"
                  fill="#475569"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="DM Sans, sans-serif"
                >
                  Rainfall ({u.depth})
                </text>

                {/* Inverted Rainfall Bars (Abstractions + Excess Rainfall) */}
                {rows.map((r, i) => {
                  if (r.observedRainfallDepth <= 0) return null;
                  const cx = xForIndex(i);
                  const x = cx - barWidth / 2;
                  const totalH = (r.observedRainfallDepth / maxRain) * hyetH;
                  const absDepth = Math.min(r.observedRainfallDepth, r.abstraction);
                  const absH = (absDepth / maxRain) * hyetH;
                  const excessH = Math.max(0, totalH - absH);

                  return (
                    <g key={`bar-${r.id}`}>
                      {/* Abstraction portion (top, from 0 to min(P, phi*dt)) */}
                      {absH > 0 && (
                        <rect
                          x={x}
                          y={hyetTop}
                          width={barWidth}
                          height={absH}
                          fill="#FEF3C7"
                          stroke="#D97706"
                          strokeWidth="1"
                        />
                      )}
                      {/* Excess Rainfall (ERH) portion (below phi*dt) */}
                      {excessH > 0 && (
                        <rect
                          x={x}
                          y={hyetTop + absH}
                          width={barWidth}
                          height={excessH}
                          fill="#0284C7"
                          stroke="#0369A1"
                          strokeWidth="1"
                        />
                      )}
                      {/* Clean ERH numeric callout below excess bars */}
                      {r.excessRainfall > 0 && n <= 20 && (
                        <text
                          x={cx}
                          y={hyetTop + totalH + 13}
                          textAnchor="middle"
                          fill="#0369A1"
                          fontSize="10"
                          fontWeight="600"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {r.excessRainfall.toFixed(2)}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* φ-Index Horizontal Threshold Line */}
                {showPhiLine && result.phiPerStep > 0 && result.phiPerStep <= maxRain && (
                  <g>
                    <line
                      x1={padLeft}
                      y1={yHyet(result.phiPerStep)}
                      x2={width - padRight}
                      y2={yHyet(result.phiPerStep)}
                      stroke="#D97706"
                      strokeWidth="1.75"
                      strokeDasharray="6 4"
                    />
                    <rect
                      x={width - padRight - 216}
                      y={Math.min(hyetBottom - 22, yHyet(result.phiPerStep) + 4)}
                      width={212}
                      height={20}
                      rx="4"
                      fill="#FFFBEB"
                      stroke="#F59E0B"
                      strokeWidth="1"
                    />
                    <text
                      x={width - padRight - 10}
                      y={Math.min(hyetBottom - 8, yHyet(result.phiPerStep) + 18)}
                      textAnchor="end"
                      fill="#B45309"
                      fontSize="10.5"
                      fontWeight="600"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      φ·Δt = {result.phiPerStep.toFixed(2)} {u.depth} (φ = {result.phiIndexRate.toFixed(2)} {u.intensity})
                    </text>
                  </g>
                )}

                {/* Subtle Separator between Hyetograph and Hydrograph */}
                <line
                  x1={padLeft}
                  y1={206}
                  x2={width - padRight}
                  y2={206}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />

                {/* Bottom Hydrograph Gridlines & Y-Axis */}
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const val = maxFlow * frac;
                  const y = yHydro(val);
                  return (
                    <g key={`hydro-grid-${frac}`}>
                      <line
                        x1={padLeft}
                        y1={y}
                        x2={width - padRight}
                        y2={y}
                        stroke={frac === 0 ? '#94A3B8' : '#E2E8F0'}
                        strokeWidth={frac === 0 ? 1.2 : 1}
                        strokeDasharray={frac === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={padLeft - 10}
                        y={y + 4}
                        textAnchor="end"
                        fill="#64748B"
                        fontSize="11"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {formatAxisTick(val, maxFlow)}
                      </text>
                    </g>
                  );
                })}

                {/* Hydrograph Y-Axis Title */}
                <text
                  x={18}
                  y={(hydroTop + hydroBottom) / 2}
                  transform={`rotate(-90 18 ${(hydroTop + hydroBottom) / 2})`}
                  textAnchor="middle"
                  fill="#475569"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="DM Sans, sans-serif"
                >
                  Streamflow ({u.flow})
                </text>

                {/* Shaded Direct Runoff Hydrograph (DRH) Area */}
                <path d={drhAreaPath} fill="rgba(2, 132, 199, 0.16)" />

                {/* Shaded Baseflow Area */}
                {showBaseflow && <path d={baseAreaPath} fill="rgba(100, 116, 139, 0.12)" />}

                {/* Baseflow Separation Curve */}
                {showBaseflow && (
                  <polyline
                    points={basePoints}
                    fill="none"
                    stroke="#64748B"
                    strokeWidth="1.75"
                    strokeDasharray="6 4"
                  />
                )}

                {/* Observed Streamflow Curve */}
                <polyline
                  points={obsPoints}
                  fill="none"
                  stroke="#1E2A78"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />

                {/* Data Point Markers */}
                {showMarkers &&
                  rows.map((r, i) => (
                    <circle
                      key={`pt-${r.id}`}
                      cx={xForIndex(i)}
                      cy={yHydro(r.observedStreamflow)}
                      r={hoveredIdx === i ? 5 : 3}
                      fill={r.directRunoff > 0 ? '#0284C7' : '#FFFFFF'}
                      stroke="#1E2A78"
                      strokeWidth="1.75"
                    />
                  ))}

                {/* Peak Direct Runoff Annotation */}
                {result.peakDirectRunoff > 0 && rows[result.peakDirectRunoffIndex] && (
                  <g>
                    {(() => {
                      const pk = rows[result.peakDirectRunoffIndex];
                      const px = xForIndex(result.peakDirectRunoffIndex);
                      const py = yHydro(pk.observedStreamflow);
                      const placeRight = px < width - padRight - 175;
                      const bx = placeRight ? px + 12 : px - 168;
                      const by = Math.max(hydroTop + 4, py - 12);
                      return (
                        <>
                          <circle cx={px} cy={py} r="5.5" fill="#1E2A78" stroke="#FFFFFF" strokeWidth="2" />
                          <rect
                            x={bx}
                            y={by}
                            width={156}
                            height={34}
                            rx="5"
                            fill="#FFFFFF"
                            stroke="#CBD5E1"
                            strokeWidth="1"
                          />
                          <text
                            x={bx + 8}
                            y={by + 14}
                            fill="#0F172A"
                            fontSize="10"
                            fontWeight="600"
                            fontFamily="DM Sans, sans-serif"
                          >
                            Peak DRH ({pk.timeLabel})
                          </text>
                          <text
                            x={bx + 8}
                            y={by + 27}
                            fill="#0284C7"
                            fontSize="10.5"
                            fontWeight="600"
                            fontFamily="IBM Plex Mono, monospace"
                          >
                            {pk.directRunoff.toLocaleString(undefined, { maximumFractionDigits: 1 })} {u.flow}
                          </text>
                        </>
                      );
                    })()}
                  </g>
                )}

                {/* Hover Crosshair */}
                {hoveredIdx !== null && rows[hoveredIdx] && (
                  <line
                    x1={xForIndex(hoveredIdx)}
                    y1={hyetTop}
                    x2={xForIndex(hoveredIdx)}
                    y2={hydroBottom}
                    stroke="#1E2A78"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    opacity="0.6"
                  />
                )}

                {/* Shared X-Axis Timestamps & DRH Step Indices */}
                {rows.map((r, i) => {
                  const x = xForIndex(i);
                  const showTick = i % labelStride === 0 || i === n - 1;
                  return (
                    <g key={`xtick-${r.id}`}>
                      <line x1={x} y1={hydroBottom} x2={x} y2={hydroBottom + 5} stroke="#94A3B8" strokeWidth="1" />
                      {showTick && (
                        <text
                          x={x}
                          y={hydroBottom + 19}
                          textAnchor="middle"
                          fill="#475569"
                          fontSize="10"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {r.timeLabel.replace(/^24 May |^25 May /, '')}
                        </text>
                      )}
                      {r.drhStepNumber !== null && n <= 22 && (
                        <text
                          x={x}
                          y={hydroBottom + 34}
                          textAnchor="middle"
                          fill="#0284C7"
                          fontSize="9.5"
                          fontWeight="600"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {r.drhStepNumber}
                        </text>
                      )}
                    </g>
                  );
                })}

                <text
                  x={padLeft + plotW / 2}
                  y={height - 8}
                  textAnchor="middle"
                  fill="#64748B"
                  fontSize="10.5"
                  fontFamily="DM Sans, sans-serif"
                >
                  Observation Time (DRH step index shown in blue)
                </text>
              </g>
            )}

            {/* ==================== MODE 2: DRH & STORM UNIT HYDROGRAPH ==================== */}
            {activeMode === 'unit-hydrograph' && (
              <g>
                {/* Gridlines + Left Y (DRH) + Right Y (UH) */}
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const drhVal = maxDrh * frac;
                  const uhVal = maxUh * frac;
                  const y = yDrhUh(drhVal);
                  return (
                    <g key={`uh-grid-${frac}`}>
                      <line
                        x1={padLeft}
                        y1={y}
                        x2={width - padRight}
                        y2={y}
                        stroke={frac === 0 ? '#94A3B8' : '#E2E8F0'}
                        strokeWidth={frac === 0 ? 1.2 : 1}
                        strokeDasharray={frac === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={padLeft - 10}
                        y={y + 4}
                        textAnchor="end"
                        fill="#1E2A78"
                        fontSize="11"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {formatAxisTick(drhVal, maxDrh)}
                      </text>
                      <text
                        x={width - padRight + 10}
                        y={y + 4}
                        textAnchor="start"
                        fill="#0284C7"
                        fontSize="11"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {formatAxisTick(uhVal, maxUh)}
                      </text>
                    </g>
                  );
                })}

                <text
                  x={18}
                  y={(uhTop + uhBottom) / 2}
                  transform={`rotate(-90 18 ${(uhTop + uhBottom) / 2})`}
                  textAnchor="middle"
                  fill="#1E2A78"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="DM Sans, sans-serif"
                >
                  Direct Runoff DRH ({u.flow})
                </text>

                <text
                  x={width - 14}
                  y={(uhTop + uhBottom) / 2}
                  transform={`rotate(90 ${width - 14} ${(uhTop + uhBottom) / 2})`}
                  textAnchor="middle"
                  fill="#0284C7"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="DM Sans, sans-serif"
                >
                  Unit Hydrograph ({u.uhFlow})
                </text>

                <path d={uhArea} fill="rgba(2, 132, 199, 0.14)" />

                <polyline
                  points={drhLineUh}
                  fill="none"
                  stroke="#1E2A78"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />

                <polyline
                  points={uhLine}
                  fill="none"
                  stroke="#0284C7"
                  strokeWidth="2.25"
                  strokeDasharray="6 4"
                  strokeLinejoin="round"
                />

                {rows.map((r, i) => (
                  <g key={`uh-pt-${r.id}`}>
                    <circle
                      cx={xForIndex(i)}
                      cy={yDrhUh(r.directRunoff)}
                      r={hoveredIdx === i ? 5 : 3}
                      fill="#1E2A78"
                    />
                    <circle
                      cx={xForIndex(i)}
                      cy={yUh(r.unitHydrographOrdinate)}
                      r={hoveredIdx === i ? 4.5 : 2.5}
                      fill="#FFFFFF"
                      stroke="#0284C7"
                      strokeWidth="1.75"
                    />
                  </g>
                ))}

                {hoveredIdx !== null && rows[hoveredIdx] && (
                  <line
                    x1={xForIndex(hoveredIdx)}
                    y1={uhTop}
                    x2={xForIndex(hoveredIdx)}
                    y2={uhBottom}
                    stroke="#1E2A78"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    opacity="0.6"
                  />
                )}

                {rows.map((r, i) => {
                  const x = xForIndex(i);
                  const showTick = i % labelStride === 0 || i === n - 1;
                  return (
                    <g key={`uh-x-${r.id}`}>
                      <line x1={x} y1={uhBottom} x2={x} y2={uhBottom + 5} stroke="#94A3B8" strokeWidth="1" />
                      {showTick && (
                        <text
                          x={x}
                          y={uhBottom + 20}
                          textAnchor="middle"
                          fill="#475569"
                          fontSize="10"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {r.timeLabel.replace(/^24 May |^25 May /, '')}
                        </text>
                      )}
                    </g>
                  );
                })}

                <text
                  x={padLeft + plotW / 2}
                  y={height - 16}
                  textAnchor="middle"
                  fill="#475569"
                  fontSize="11"
                  fontFamily="DM Sans, sans-serif"
                >
                  Storm Unit Hydrograph derived as U_n = Q_d,n / ({u.uhDepthRef} equivalent depth ratio)
                </text>
              </g>
            )}

            {/* ==================== MODE 3: MASS CURVE & φ-INDEX CONVERGENCE ==================== */}
            {activeMode === 'mass-curve' && (
              <g>
                {/* Left Panel Title */}
                <text
                  x={massLeft}
                  y={28}
                  fill="#0F172A"
                  fontSize="12.5"
                  fontWeight="700"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  Cumulative Rainfall & Excess Mass Curve ({u.depth})
                </text>

                {/* Mass Curve Gridlines */}
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const val = maxCumRain * frac;
                  const y = yMass(val);
                  return (
                    <g key={`mass-grid-${frac}`}>
                      <line
                        x1={massLeft}
                        y1={y}
                        x2={massLeft + massWidth}
                        y2={y}
                        stroke={frac === 0 ? '#94A3B8' : '#E2E8F0'}
                        strokeWidth={frac === 0 ? 1.2 : 1}
                        strokeDasharray={frac === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={massLeft - 10}
                        y={y + 4}
                        textAnchor="end"
                        fill="#64748B"
                        fontSize="10.5"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {val.toFixed(val >= 10 ? 0 : 1)}
                      </text>
                    </g>
                  );
                })}

                {/* Shaded Abstraction Area between Cumulative Observed & Cumulative Excess */}
                <path
                  d={
                    rows
                      .map((r, i) => `${i === 0 ? 'M' : 'L'} ${xMass(i).toFixed(1)} ${yMass(r.cumulativeRainfall).toFixed(1)}`)
                      .join(' ') +
                    ' ' +
                    [...rows]
                      .reverse()
                      .map((r, revIdx) => {
                        const origIdx = n - 1 - revIdx;
                        return `L ${xMass(origIdx).toFixed(1)} ${yMass(r.cumulativeExcess).toFixed(1)}`;
                      })
                      .join(' ') +
                    ' Z'
                  }
                  fill="rgba(217, 119, 6, 0.14)"
                />

                {/* Cumulative Excess Fill */}
                <path
                  d={
                    `M ${xMass(0).toFixed(1)} ${massBottom} ` +
                    rows.map((r, i) => `L ${xMass(i).toFixed(1)} ${yMass(r.cumulativeExcess).toFixed(1)}`).join(' ') +
                    ` L ${xMass(n - 1).toFixed(1)} ${massBottom} Z`
                  }
                  fill="rgba(2, 132, 199, 0.16)"
                />

                <polyline
                  points={rows.map((r, i) => `${xMass(i).toFixed(1)},${yMass(r.cumulativeRainfall).toFixed(1)}`).join(' ')}
                  fill="none"
                  stroke="#1E2A78"
                  strokeWidth="2.5"
                />

                <polyline
                  points={rows.map((r, i) => `${xMass(i).toFixed(1)},${yMass(r.cumulativeExcess).toFixed(1)}`).join(' ')}
                  fill="none"
                  stroke="#0284C7"
                  strokeWidth="2.25"
                />

                {rows.map((r, i) => {
                  const massStride = Math.max(2, labelStride);
                  const isLast = i === n - 1;
                  const tooCloseToLast = !isLast && n - 1 - i < Math.ceil(massStride * 0.75);
                  if (!isLast && (i % massStride !== 0 || tooCloseToLast)) return null;
                  return (
                    <text
                      key={`mx-${r.id}`}
                      x={xMass(i)}
                      y={massBottom + 18}
                      textAnchor="middle"
                      fill="#475569"
                      fontSize="9.5"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {r.timeLabel.replace(/^24 May |^25 May /, '')}
                    </text>
                  );
                })}

                <text
                  x={massLeft + massWidth - 4}
                  y={yMass(result.totalObservedRainfall) - 8}
                  textAnchor="end"
                  fill="#1E2A78"
                  fontSize="10.5"
                  fontWeight="600"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  ΣP = {result.totalObservedRainfall.toFixed(2)} {u.depth}
                </text>
                <text
                  x={massLeft + massWidth - 4}
                  y={yMass(result.totalExcessRainfall) + 14}
                  textAnchor="end"
                  fill="#0284C7"
                  fontSize="10.5"
                  fontWeight="600"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  ΣERH = {result.totalExcessRainfall.toFixed(2)} {u.depth}
                </text>

                {/* Right Panel: φ-Index Iterative Convergence */}
                <text
                  x={convLeft}
                  y={28}
                  fill="#0F172A"
                  fontSize="12.5"
                  fontWeight="700"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  φ-Index Convergence ({u.intensity})
                </text>

                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const val = maxIterPhi * frac;
                  const y = convBottom - frac * convH;
                  return (
                    <g key={`cgrid-${frac}`}>
                      <line
                        x1={convLeft}
                        y1={y}
                        x2={convLeft + convWidth}
                        y2={y}
                        stroke={frac === 0 ? '#94A3B8' : '#E2E8F0'}
                        strokeWidth={frac === 0 ? 1.2 : 1}
                        strokeDasharray={frac === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={convLeft - 8}
                        y={y + 4}
                        textAnchor="end"
                        fill="#64748B"
                        fontSize="10"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {val.toFixed(maxIterPhi >= 10 ? 1 : 2)}
                      </text>
                    </g>
                  );
                })}

                {result.phiIterations.map((step, idx) => {
                  const count = Math.max(1, result.phiIterations.length);
                  const slotW = convWidth / count;
                  const bw = Math.min(46, slotW * 0.56);
                  const bx = convLeft + idx * slotW + (slotW - bw) / 2;
                  const bh = (step.phiRate / maxIterPhi) * convH;
                  const by = convBottom - bh;
                  return (
                    <g key={`iter-bar-${step.iteration}`}>
                      <rect
                        x={bx}
                        y={by}
                        width={bw}
                        height={bh}
                        rx="3"
                        fill={step.converged ? '#D97706' : '#CBD5E1'}
                        stroke={step.converged ? '#B45309' : '#94A3B8'}
                        strokeWidth="1"
                      />
                      <text
                        x={bx + bw / 2}
                        y={by - 7}
                        textAnchor="middle"
                        fill={step.converged ? '#B45309' : '#475569'}
                        fontSize="10.5"
                        fontWeight="600"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {step.phiRate.toFixed(3)}
                      </text>
                      <text
                        x={bx + bw / 2}
                        y={convBottom + 18}
                        textAnchor="middle"
                        fill="#475569"
                        fontSize="10"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        Trial {step.iteration}
                      </text>
                      <text
                        x={bx + bw / 2}
                        y={convBottom + 32}
                        textAnchor="middle"
                        fill="#64748B"
                        fontSize="9.5"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        M={step.activeCount}
                      </text>
                    </g>
                  );
                })}
              </g>
            )}
          </svg>
        )}

        {/* Clean Unboxed Chart Legend */}
        <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          {activeMode === 'combined' && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 rounded-xs bg-[#0284C7] inline-block" aria-hidden="true" />
                <span>Excess Rainfall (ERH)</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 rounded-xs bg-[#FEF3C7] border border-[#D97706] inline-block" aria-hidden="true" />
                <span>Abstractions (≤ φ·Δt)</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-0.5 bg-[#1E2A78] inline-block" aria-hidden="true" />
                <span>Observed Streamflow</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-0 border-t-2 border-dashed border-[#64748B] inline-block" aria-hidden="true" />
                <span>Baseflow Separation</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 rounded-xs bg-[#0284C7]/20 border border-[#0284C7]/50 inline-block" aria-hidden="true" />
                <span>Direct Runoff (DRH)</span>
              </span>
            </div>
          )}

          {activeMode === 'unit-hydrograph' && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-0.5 bg-[#1E2A78] inline-block" aria-hidden="true" />
                <span>Direct Runoff Hydrograph ({u.flow})</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-0 border-t-2 border-dashed border-[#0284C7] inline-block" aria-hidden="true" />
                <span>Storm Unit Hydrograph ({u.uhFlow})</span>
              </span>
            </div>
          )}

          {activeMode === 'mass-curve' && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-0.5 bg-[#1E2A78] inline-block" aria-hidden="true" />
                <span>Cumulative Observed Rainfall</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-0.5 bg-[#0284C7] inline-block" aria-hidden="true" />
                <span>Cumulative Excess Rainfall</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 rounded-xs bg-[#D97706] inline-block" aria-hidden="true" />
                <span>Converged φ-Index</span>
              </span>
            </div>
          )}

          <span className="text-slate-400 font-mono text-[11px]">
            {activeMode === 'mass-curve'
              ? `Converged in ${result.phiIterations.length} ${result.phiIterations.length === 1 ? 'trial' : 'trials'}`
              : 'Hover plot to inspect step values'}
          </span>
        </div>

        {/* Storm Water-Balance Proportion Bar */}
        {result.totalObservedRainfall > 0 && (
          <div className="pt-2 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600">
              <span>
                Excess Runoff (ERH): {(result.runoffCoefficient * 100).toFixed(1)}% ({result.totalExcessRainfall.toFixed(2)} {u.depth})
              </span>
              <span>
                Abstractions: {((1 - result.runoffCoefficient) * 100).toFixed(1)}% ({result.totalAbstraction.toFixed(2)} {u.depth})
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-amber-100 overflow-hidden flex border border-slate-200/70">
              <div
                className="h-full bg-[#0284C7] transition-all duration-200"
                style={{ width: `${Math.min(100, Math.max(0, result.runoffCoefficient * 100))}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
