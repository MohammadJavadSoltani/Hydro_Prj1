import { ComputationResult } from '../types/hydrology';

interface KpiStripProps {
  result: ComputationResult;
  timeStepHours: number;
}

function formatCompactVolume(val: number): string {
  if (val >= 1e9) return `${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `${(val / 1e6).toFixed(2)}M`;
  if (val >= 1e3) return `${(val / 1e3).toFixed(1)}k`;
  return val.toFixed(0);
}

export function KpiStrip({ result, timeStepHours }: KpiStripProps) {
  const u = result.units;
  const hasInfeasible = result.warnings.some((w) => w.code === 'EXCESS_EXCEEDS_RAINFALL');

  const items = [
    {
      label: 'φ-Index (Loss Rate)',
      value: hasInfeasible ? '—' : result.phiIndexRate.toFixed(3),
      unit: u.intensity,
      detail: hasInfeasible
        ? 'Runoff exceeds rainfall'
        : `${result.phiPerStep.toFixed(3)} ${u.depth}/${timeStepHours}h · ${result.phiIterations.length} ${result.phiIterations.length === 1 ? 'trial' : 'trials'}`,
      accent: 'text-amber-700',
    },
    {
      label: 'Direct Runoff Depth (r_d)',
      value: result.directRunoffDepth.toFixed(2),
      unit: u.depth,
      detail: `ERH ${result.totalExcessRainfall.toFixed(2)} ${u.depth} · ${result.effectivePulseCount} pulses`,
      accent: 'text-[#0284C7]',
    },
    {
      label: 'Direct Runoff Volume (V_d)',
      value: formatCompactVolume(result.directRunoffVolume),
      unit: u.volume,
      detail: `${result.directRunoffVolumeAlt.toLocaleString(undefined, { maximumFractionDigits: 1 })} ${u.volumeAlt} · Σ${result.sumDirectRunoff.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
      accent: 'text-[#1E2A78]',
    },
    {
      label: 'Peak Direct Runoff (Q_p)',
      value: result.peakDirectRunoff.toLocaleString(undefined, { maximumFractionDigits: 1 }),
      unit: u.flow,
      detail: `t_p ${result.timeToPeakHours.toFixed(1)}h · Obs ${result.peakObservedFlow.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
      accent: 'text-slate-900',
    },
    {
      label: 'Runoff Coefficient (C)',
      value: `${(result.runoffCoefficient * 100).toFixed(1)}%`,
      unit: 'r_d / P',
      detail: `W ${result.wIndexRate.toFixed(3)} ${u.intensity} · Loss ${result.totalAbstraction.toFixed(2)}`,
      accent: 'text-slate-900',
    },
  ];

  return (
    <section aria-label="Key hydrological results" className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        {items.map((item) => (
          <div key={item.label} className="px-4 py-3.5 flex flex-col justify-between min-w-0">
            <span className="text-xs font-medium text-slate-500">{item.label}</span>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className={`font-mono tabular-nums text-2xl font-semibold tracking-tight ${item.accent}`}>
                {item.value}
              </span>
              <span className="font-mono text-xs text-slate-500">{item.unit}</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums leading-snug">
              {item.detail}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
