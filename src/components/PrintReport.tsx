import { ComputationResult, ProblemConfig } from '../types/hydrology';
import { KNTU_LOGO_URL } from './Header';

interface PrintReportProps {
  config: ProblemConfig;
  result: ComputationResult;
}

export function PrintReport({ config, result }: PrintReportProps) {
  const u = result.units;

  return (
    <div className="print-only hidden bg-white text-slate-900">
      <div className="flex items-center justify-between border-b-2 border-[#1E2A78] pb-4 mb-6">
        <div className="flex items-center gap-4">
          <img
            src={KNTU_LOGO_URL}
            alt="K. N. Toosi University of Technology"
            referrerPolicy="no-referrer"
            className="h-16 w-16 object-contain"
          />
          <div>
            <p className="text-xs font-semibold text-[#1E2A78]">
              K. N. Toosi University of Technology (KNTU)
            </p>
            <h1 className="text-xl font-bold text-slate-900">
              Direct Runoff, φ-Index &amp; Excess Rainfall Hyetograph Report
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              {config.name} · {config.location}
            </p>
          </div>
        </div>
        <div className="text-right font-mono text-xs text-slate-600">
          <div>Area: {config.watershedArea} {u.area}</div>
          <div>Δt: {config.timeStepHours} h</div>
          <div>Method: {config.baseflowMethod}</div>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3 mb-6 font-mono text-xs">
        <div className="border border-slate-300 p-3">
          <div className="text-slate-500 font-sans">φ-Index Rate</div>
          <div className="text-lg font-bold mt-1">{result.phiIndexRate.toFixed(3)} {u.intensity}</div>
          <div className="text-slate-500">φ·Δt = {result.phiPerStep.toFixed(3)} {u.depth}</div>
        </div>
        <div className="border border-slate-300 p-3">
          <div className="text-slate-500 font-sans">Direct Runoff Depth</div>
          <div className="text-lg font-bold mt-1">{result.directRunoffDepth.toFixed(2)} {u.depth}</div>
          <div className="text-slate-500">ΣERH = {result.totalExcessRainfall.toFixed(2)} {u.depth}</div>
        </div>
        <div className="border border-slate-300 p-3">
          <div className="text-slate-500 font-sans">Direct Runoff Volume</div>
          <div className="text-lg font-bold mt-1">{result.directRunoffVolume.toLocaleString(undefined, { maximumFractionDigits: 0 })} {u.volume}</div>
          <div className="text-slate-500">ΣDRH = {result.sumDirectRunoff.toLocaleString(undefined, { maximumFractionDigits: 1 })} {u.flow}</div>
        </div>
        <div className="border border-slate-300 p-3">
          <div className="text-slate-500 font-sans">Peak Direct Runoff</div>
          <div className="text-lg font-bold mt-1">{result.peakDirectRunoff.toLocaleString(undefined, { maximumFractionDigits: 1 })} {u.flow}</div>
          <div className="text-slate-500">C = {(result.runoffCoefficient * 100).toFixed(1)}% · W = {result.wIndexRate.toFixed(3)}</div>
        </div>
      </div>

      <h2 className="text-sm font-bold mb-2">φ-Index Iterative Convergence</h2>
      <table className="w-full text-xs font-mono border-collapse border border-slate-300 mb-6">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-300 px-2 py-1 text-left">Trial</th>
            <th className="border border-slate-300 px-2 py-1 text-right">M</th>
            <th className="border border-slate-300 px-2 py-1 text-right">ΣP_active ({u.depth})</th>
            <th className="border border-slate-300 px-2 py-1 text-right">φ·Δt ({u.depth})</th>
            <th className="border border-slate-300 px-2 py-1 text-right">φ ({u.intensity})</th>
            <th className="border border-slate-300 px-2 py-1 text-left">Outcome</th>
          </tr>
        </thead>
        <tbody>
          {result.phiIterations.map((it) => (
            <tr key={it.iteration}>
              <td className="border border-slate-300 px-2 py-1">#{it.iteration}</td>
              <td className="border border-slate-300 px-2 py-1 text-right">{it.activeCount}</td>
              <td className="border border-slate-300 px-2 py-1 text-right">{it.activePulseSum.toFixed(3)}</td>
              <td className="border border-slate-300 px-2 py-1 text-right">{it.phiPerStep.toFixed(4)}</td>
              <td className="border border-slate-300 px-2 py-1 text-right">{it.phiRate.toFixed(4)}</td>
              <td className="border border-slate-300 px-2 py-1 font-sans">
                {it.converged ? 'Converged' : `Exclude ${it.excludedLabels.join(', ')}`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="text-sm font-bold mb-2">Computed Hydrological Table</h2>
      <table className="w-full text-xs font-mono border-collapse border border-slate-300">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-300 px-2 py-1 text-left">Time</th>
            <th className="border border-slate-300 px-2 py-1 text-right">Rain ({u.depth})</th>
            <th className="border border-slate-300 px-2 py-1 text-right">Flow ({u.flow})</th>
            <th className="border border-slate-300 px-2 py-1 text-right">Baseflow</th>
            <th className="border border-slate-300 px-2 py-1 text-center">Step</th>
            <th className="border border-slate-300 px-2 py-1 text-right">ERH ({u.depth})</th>
            <th className="border border-slate-300 px-2 py-1 text-right">DRH ({u.flow})</th>
          </tr>
        </thead>
        <tbody>
          {result.rows.map((r) => (
            <tr key={r.id}>
              <td className="border border-slate-300 px-2 py-1">{r.timeLabel}</td>
              <td className="border border-slate-300 px-2 py-1 text-right">
                {r.observedRainfallDepth > 0 ? r.observedRainfallDepth.toFixed(2) : ''}
              </td>
              <td className="border border-slate-300 px-2 py-1 text-right">{r.observedStreamflow.toFixed(1)}</td>
              <td className="border border-slate-300 px-2 py-1 text-right">{r.baseflow.toFixed(1)}</td>
              <td className="border border-slate-300 px-2 py-1 text-center">{r.drhStepNumber ?? ''}</td>
              <td className="border border-slate-300 px-2 py-1 text-right">
                {r.excessRainfall > 0 ? r.excessRainfall.toFixed(2) : ''}
              </td>
              <td className="border border-slate-300 px-2 py-1 text-right">
                {r.directRunoff > 0 ? r.directRunoff.toFixed(1) : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
