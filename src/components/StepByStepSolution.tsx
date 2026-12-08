import { ComputationResult, ProblemConfig } from '../types/hydrology';

interface StepByStepSolutionProps {
  config: ProblemConfig;
  result: ComputationResult;
}

export function StepByStepSolution({ config, result }: StepByStepSolutionProps) {
  const u = result.units;
  const dtSec = config.timeStepHours * 3600;
  const activePulses = result.rows.filter((r) => r.isEffectivePulse);

  return (
    <section
      id="derivation"
      aria-labelledby="derivation-heading"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-slate-200">
        <h2 id="derivation-heading" className="text-base font-semibold text-slate-900">
          Step-by-Step Analytical Derivation
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Live hydrological mass balance and iterative φ-index convergence trace for the current parameters.
        </p>
      </div>

      <div className="divide-y divide-slate-200">
        {/* Step 01 */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 min-w-0">
            <h3 className="text-sm font-semibold text-slate-900">
              01. Baseflow Separation &amp; DRH
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Subtract baseflow ordinates from observed streamflow at each Δt = {config.timeStepHours} h interval to isolate direct surface runoff.
            </p>
          </div>
          <div className="lg:col-span-8 min-w-0 bg-slate-50 border border-slate-200 rounded-lg p-4 font-mono tabular-nums text-xs text-slate-800 space-y-2 break-words">
            <div>
              <span className="text-slate-500">Method:</span>{' '}
              <span className="font-semibold text-slate-900">{config.baseflowMethod}</span>
              {config.baseflowMethod === 'constant' && (
                <span> (Q_b = {config.constantBaseflow.toLocaleString()} {u.flow})</span>
              )}
            </div>
            <div>
              Q_d(t) = max(0, Q_obs(t) − Q_b(t))
            </div>
            <div className="pt-1 border-t border-slate-200 flex flex-wrap gap-x-6 gap-y-1">
              <span>
                ΣQ_d = <strong className="text-[#1E2A78]">{result.sumDirectRunoff.toLocaleString(undefined, { maximumFractionDigits: 2 })} {u.flow}</strong>
              </span>
              <span>
                Peak DRH = <strong className="text-[#0284C7]">{result.peakDirectRunoff.toLocaleString(undefined, { maximumFractionDigits: 2 })} {u.flow}</strong>
              </span>
              <span>
                DRH Duration = <strong>{result.drhDurationHours.toFixed(1)} h</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Step 02 */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 min-w-0">
            <h3 className="text-sm font-semibold text-slate-900">
              02. Direct Runoff Volume &amp; Depth
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Integrate DRH ordinates across Δt = {dtSec.toLocaleString()} s and distribute evenly over watershed area A = {config.watershedArea} {u.area}.
            </p>
          </div>
          <div className="lg:col-span-8 min-w-0 bg-slate-50 border border-slate-200 rounded-lg p-4 font-mono tabular-nums text-xs text-slate-800 space-y-2 break-words">
            <div>
              V_d = (ΣQ_d) × Δt = {result.sumDirectRunoff.toLocaleString(undefined, { maximumFractionDigits: 1 })} × {dtSec.toLocaleString()} s ={' '}
              <strong className="text-[#1E2A78]">
                {result.directRunoffVolume.toLocaleString(undefined, { maximumFractionDigits: 0 })} {u.volume}
              </strong>{' '}
              ({result.directRunoffVolumeAlt.toLocaleString(undefined, { maximumFractionDigits: 2 })} {u.volumeAlt})
            </div>
            {config.unitSystem === 'US' ? (
              <div>
                r_d = [V_d / (A × 5280²)] × 12 = [{result.directRunoffVolume.toLocaleString(undefined, { maximumFractionDigits: 0 })} / ({config.watershedArea} × 27,878,400)] × 12 ={' '}
                <strong className="text-[#0284C7]">{result.directRunoffDepth.toFixed(4)} in</strong>
              </div>
            ) : (
              <div>
                r_d = [V_d / (A × 10⁶)] × 1000 = [{result.directRunoffVolume.toLocaleString(undefined, { maximumFractionDigits: 0 })} / ({config.watershedArea} × 10⁶)] × 1000 ={' '}
                <strong className="text-[#0284C7]">{result.directRunoffDepth.toFixed(4)} mm</strong>
              </div>
            )}
          </div>
        </div>

        {/* Step 03: Iterative φ-Index Convergence Log */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 min-w-0">
            <h3 className="text-sm font-semibold text-slate-900">
              03. Iterative φ-Index Convergence
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Solve Σ max(0, P_m − φ·Δt) = r_d by iteratively removing rainfall pulses with depth ≤ φ·Δt until all remaining pulses exceed the threshold.
            </p>
          </div>
          <div className="lg:col-span-8 min-w-0 overflow-x-auto">
            {result.phiIterations.length === 0 ? (
              <p className="text-xs text-slate-500 font-mono bg-slate-50 border border-slate-200 rounded-lg p-4">
                No valid rainfall pulses available for φ-index iteration.
              </p>
            ) : (
              <table className="w-full text-left border border-slate-200 rounded-lg overflow-hidden text-xs font-mono tabular-nums">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-3">Trial</th>
                    <th className="py-2 px-3 text-right">Pulses (M)</th>
                    <th className="py-2 px-3 text-right">ΣP_active ({u.depth})</th>
                    <th className="py-2 px-3 text-right">φ·Δt ({u.depth})</th>
                    <th className="py-2 px-3 text-right">φ ({u.intensity})</th>
                    <th className="py-2 px-3">Decision / Excluded</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.phiIterations.map((step) => (
                    <tr
                      key={step.iteration}
                      className={step.converged ? 'bg-amber-50/55 font-medium text-slate-900' : 'text-slate-600'}
                    >
                      <td className="py-2 px-3">#{step.iteration}</td>
                      <td className="py-2 px-3 text-right">{step.activeCount}</td>
                      <td className="py-2 px-3 text-right">{step.activePulseSum.toFixed(3)}</td>
                      <td className="py-2 px-3 text-right">{step.phiPerStep.toFixed(4)}</td>
                      <td className="py-2 px-3 text-right text-amber-800 font-semibold">
                        {step.phiRate.toFixed(4)}
                      </td>
                      <td className="py-2 px-3 font-sans text-[11px]">
                        {step.converged ? (
                          <span className="text-emerald-700 font-semibold">
                            ✓ Converged (all {step.activeCount} pulses &gt; φ·Δt)
                          </span>
                        ) : step.excludedLabels.length > 0 ? (
                          <span className="text-slate-600">Exclude: {step.excludedLabels.join(', ')}</span>
                        ) : (
                          <span className="text-rose-600">Infeasible (r_d &gt; ΣP)</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Step 04: Excess Rainfall Hyetograph Verification */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 min-w-0">
            <h3 className="text-sm font-semibold text-slate-900">
              04. Excess Rainfall (ERH) Balance
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Subtract converged abstraction φ·Δt = {result.phiPerStep.toFixed(3)} {u.depth} from each effective storm interval to verify mass conservation.
            </p>
          </div>
          <div className="lg:col-span-8 min-w-0 bg-slate-50 border border-slate-200 rounded-lg p-4 font-mono tabular-nums text-xs text-slate-800 space-y-2 break-words">
            {activePulses.length > 0 ? (
              <>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {activePulses.map((p) => (
                    <span key={p.id}>
                      {p.timeLabel}: {p.observedRainfallDepth.toFixed(2)} − {result.phiPerStep.toFixed(2)} ={' '}
                      <strong className="text-[#0284C7]">{p.excessRainfall.toFixed(2)} {u.depth}</strong>
                    </span>
                  ))}
                </div>
                <div className="pt-2 border-t border-slate-200 flex flex-wrap gap-x-6 gap-y-1">
                  <span>
                    ΣERH = <strong className="text-[#0284C7]">{result.totalExcessRainfall.toFixed(3)} {u.depth}</strong>
                  </span>
                  <span>
                    r_d = <strong>{result.directRunoffDepth.toFixed(3)} {u.depth}</strong>
                  </span>
                  <span>
                    W-Index = <strong>{result.wIndexRate.toFixed(3)} {u.intensity}</strong>
                  </span>
                </div>
              </>
            ) : (
              <p className="text-slate-500">No effective rainfall pulses identified under current parameters.</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
