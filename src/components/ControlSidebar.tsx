import { useState } from 'react';
import { BookmarkPlus, RotateCcw, Trash2 } from 'lucide-react';
import {
  BaseflowMethod,
  ComputationResult,
  ProblemConfig,
  RainfallInputMode,
  SavedScenario,
  UnitSystem,
} from '../types/hydrology';
import { PRESET_PROBLEMS } from '../data/presets';

interface ControlSidebarProps {
  config: ProblemConfig;
  result: ComputationResult;
  savedScenarios: SavedScenario[];
  onSelectPreset: (preset: ProblemConfig) => void;
  onUpdateConfig: (updater: (prev: ProblemConfig) => ProblemConfig) => void;
  onConvertUnits: (targetUnit: UnitSystem) => void;
  onSaveScenario: (customName: string) => void;
  onDeleteScenario: (id: string) => void;
  onResetCurrent: () => void;
}

const BASEFLOW_METHODS: { id: BaseflowMethod; label: string; hint: string }[] = [
  {
    id: 'constant',
    label: 'Constant Discharge',
    hint: 'Horizontal line Q_b (as in Table 5.3.1 = 400 cfs).',
  },
  {
    id: 'straight-line',
    label: 'Straight-Line (A → B)',
    hint: 'Linear rise from rising limb start (A) to recession inflection (B).',
  },
  {
    id: 'fixed-base',
    label: 'Fixed-Base (N = A⁰·²)',
    hint: 'Pre-storm slope to peak, then linear to N days past peak.',
  },
  {
    id: 'variable-slope',
    label: 'Variable-Slope',
    hint: 'Extrapolates pre-storm & post-storm trends around inflection.',
  },
  {
    id: 'custom',
    label: 'Custom Per-Step',
    hint: 'Edit baseflow directly for each time step in the Data Table.',
  },
];

export function ControlSidebar({
  config,
  result,
  savedScenarios,
  onSelectPreset,
  onUpdateConfig,
  onConvertUnits,
  onSaveScenario,
  onDeleteScenario,
  onResetCurrent,
}: ControlSidebarProps) {
  const [scenarioName, setScenarioName] = useState('');
  const [showSaveInput, setShowSaveInput] = useState(false);

  const u = result.units;
  const maxObservedFlow = Math.max(10, result.peakObservedFlow);
  const baseflowSliderMax = Math.max(
    config.constantBaseflow * 1.5,
    Math.round(maxObservedFlow * 0.45)
  );
  const rowCount = config.rows.length;

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = scenarioName.trim();
    if (!trimmed) return;
    onSaveScenario(trimmed);
    setScenarioName('');
    setShowSaveInput(false);
  };

  return (
    <aside
      aria-label="Hydrology parameters and model controls"
      className="no-print w-full xl:w-[356px] shrink-0 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 self-start"
    >
      {/* Section 1: Problem Preset & Saved Scenarios */}
      <div className="p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Problem Dataset</h2>
          <button
            type="button"
            onClick={onResetCurrent}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#1E2A78] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        <label htmlFor="preset-select" className="sr-only">
          Select hydrology benchmark problem
        </label>
        <select
          id="preset-select"
          value={config.id}
          onChange={(e) => {
            const foundPreset = PRESET_PROBLEMS.find((p) => p.id === e.target.value);
            if (foundPreset) {
              onSelectPreset(foundPreset);
              return;
            }
            const foundSaved = savedScenarios.find((s) => s.config.id === e.target.value);
            if (foundSaved) {
              onSelectPreset(foundSaved.config);
            }
          }}
          className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#1E2A78] focus:bg-white focus:outline-none"
        >
          <optgroup label="KNTU & Textbook Benchmarks">
            {PRESET_PROBLEMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </optgroup>
          {savedScenarios.length > 0 && (
            <optgroup label="Saved Custom Scenarios">
              {savedScenarios.map((s) => (
                <option key={s.config.id} value={s.config.id}>
                  {s.config.name}
                </option>
              ))}
            </optgroup>
          )}
        </select>

        <p className="text-xs leading-relaxed text-slate-500">{config.description}</p>

        {/* Save scenario bar */}
        {!showSaveInput ? (
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setShowSaveInput(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E2A78] hover:text-[#151E58] transition-colors cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save current configuration</span>
            </button>
            {savedScenarios.some((s) => s.config.id === config.id) && (
              <button
                type="button"
                onClick={() => onDeleteScenario(config.id)}
                aria-label={`Delete saved scenario ${config.name}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Delete</span>
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={handleSaveSubmit} className="flex items-center gap-2 pt-1">
            <label htmlFor="scenario-name-input" className="sr-only">
              Scenario name
            </label>
            <input
              id="scenario-name-input"
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="e.g. Lab 4 — Basin B"
              className="flex-1 min-w-0 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1E2A78] focus:outline-none"
              autoFocus
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-md bg-[#1E2A78] text-white text-xs font-medium hover:bg-[#151E58] whitespace-nowrap cursor-pointer"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setShowSaveInput(false)}
              className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
          </form>
        )}
      </div>

      {/* Section 2: Unit System & Rainfall Input Mode */}
      <div className="p-5 space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Unit System</span>
            <span className="text-xs font-mono text-slate-400">
              {config.unitSystem === 'US' ? 'in · cfs · mi²' : 'mm · m³/s · km²'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Unit system">
            <button
              type="button"
              onClick={() => onConvertUnits('US')}
              aria-pressed={config.unitSystem === 'US'}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                config.unitSystem === 'US'
                  ? 'bg-white text-[#1E2A78] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              US Customary
            </button>
            <button
              type="button"
              onClick={() => onConvertUnits('SI')}
              aria-pressed={config.unitSystem === 'SI'}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                config.unitSystem === 'SI'
                  ? 'bg-white text-[#1E2A78] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              SI Metric
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-medium text-slate-600">Rainfall Input Format</span>
          <div
            className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg"
            role="group"
            aria-label="Rainfall input format"
          >
            {(
              [
                { id: 'depth', label: `Depth (${u.depth})` },
                { id: 'intensity', label: `Rate (${u.intensity})` },
                { id: 'cumulative', label: 'Cumulative' },
              ] as { id: RainfallInputMode; label: string }[]
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    rainfallInputMode: mode.id,
                  }))
                }
                aria-pressed={config.rainfallInputMode === mode.id}
                className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  config.rainfallInputMode === mode.id
                    ? 'bg-white text-[#1E2A78] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Section 3: Watershed Geometry & Time Step */}
      <div className="p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">Basin Parameters</h3>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="watershed-area-input" className="text-xs font-medium text-slate-600">
              Watershed Area (A)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="watershed-area-input"
                type="number"
                step="0.01"
                min="0.01"
                value={config.watershedArea}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  onUpdateConfig((prev) => ({
                    ...prev,
                    watershedArea: Number.isFinite(val) ? val : 0,
                  }));
                }}
                className="w-24 rounded-md border border-slate-300 px-2.5 py-1 text-right font-mono tabular-nums text-sm text-slate-900 focus:border-[#1E2A78] focus:outline-none"
              />
              <span className="font-mono text-xs text-slate-500 w-7">{u.area}</span>
            </div>
          </div>
          <input
            type="range"
            aria-label="Watershed area slider"
            min={config.unitSystem === 'US' ? 1 : 2}
            max={config.unitSystem === 'US' ? Math.max(30, Math.ceil(config.watershedArea * 2)) : Math.max(250, Math.ceil(config.watershedArea * 2))}
            step={config.unitSystem === 'US' ? 0.01 : 0.5}
            value={Math.max(0.1, config.watershedArea)}
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              onUpdateConfig((prev) => ({ ...prev, watershedArea: val }));
            }}
            className="w-full accent-[#1E2A78] cursor-pointer"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="timestep-input" className="text-xs font-medium text-slate-600">
              Time Interval (Δt)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="timestep-input"
                type="number"
                step="0.05"
                min="0.05"
                value={config.timeStepHours}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  onUpdateConfig((prev) => ({
                    ...prev,
                    timeStepHours: Number.isFinite(val) ? val : 0,
                  }));
                }}
                className="w-24 rounded-md border border-slate-300 px-2.5 py-1 text-right font-mono tabular-nums text-sm text-slate-900 focus:border-[#1E2A78] focus:outline-none"
              />
              <span className="font-mono text-xs text-slate-500 w-7">h</span>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[0.25, 0.5, 1, 2].map((dt) => (
              <button
                key={dt}
                type="button"
                onClick={() => onUpdateConfig((prev) => ({ ...prev, timeStepHours: dt }))}
                className={`py-1 text-xs font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                  Math.abs(config.timeStepHours - dt) < 1e-6
                    ? 'border-[#1E2A78] bg-[#EEF1FA] text-[#1E2A78] font-medium'
                    : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {dt}h
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Section 4: Baseflow Separation Variant */}
      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Baseflow Separation</h3>
          <span className="text-xs font-mono text-slate-400">5 methods</span>
        </div>

        <label htmlFor="baseflow-method-select" className="sr-only">
          Baseflow separation method
        </label>
        <select
          id="baseflow-method-select"
          value={config.baseflowMethod}
          onChange={(e) =>
            onUpdateConfig((prev) => ({
              ...prev,
              baseflowMethod: e.target.value as BaseflowMethod,
            }))
          }
          className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#1E2A78] focus:bg-white focus:outline-none"
        >
          {BASEFLOW_METHODS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>

        <p className="text-xs text-slate-500">
          {BASEFLOW_METHODS.find((m) => m.id === config.baseflowMethod)?.hint}
        </p>

        {config.baseflowMethod === 'constant' && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="constant-baseflow-input" className="text-xs font-medium text-slate-600">
                Constant Baseflow (Q_b)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="constant-baseflow-input"
                  type="number"
                  step={config.unitSystem === 'US' ? 10 : 0.5}
                  min="0"
                  value={config.constantBaseflow}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    onUpdateConfig((prev) => ({
                      ...prev,
                      constantBaseflow: Number.isFinite(val) ? Math.max(0, val) : 0,
                    }));
                  }}
                  className="w-24 rounded-md border border-slate-300 px-2.5 py-1 text-right font-mono tabular-nums text-sm text-slate-900 focus:border-[#1E2A78] focus:outline-none"
                />
                <span className="font-mono text-xs text-slate-500 w-8">{u.flow}</span>
              </div>
            </div>
            <input
              type="range"
              aria-label="Constant baseflow slider"
              min="0"
              max={baseflowSliderMax}
              step={config.unitSystem === 'US' ? 5 : 0.5}
              value={Math.min(config.constantBaseflow, baseflowSliderMax)}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                onUpdateConfig((prev) => ({ ...prev, constantBaseflow: val }));
              }}
              className="w-full accent-[#1E2A78] cursor-pointer"
            />
          </div>
        )}

        {(config.baseflowMethod === 'straight-line' ||
          config.baseflowMethod === 'fixed-base' ||
          config.baseflowMethod === 'variable-slope') &&
          rowCount >= 2 && (
            <div className="space-y-3 pt-1">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="rising-start-select" className="font-medium text-slate-600">
                    Rising Limb Start (A)
                  </label>
                  <span className="font-mono text-slate-500">
                    {config.rows[Math.min(config.risingStartIndex, rowCount - 1)]?.timeLabel}
                  </span>
                </div>
                <select
                  id="rising-start-select"
                  value={Math.min(config.risingStartIndex, rowCount - 1)}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    onUpdateConfig((prev) => ({
                      ...prev,
                      risingStartIndex: idx,
                      recessionEndIndex: Math.max(prev.recessionEndIndex, Math.min(rowCount - 1, idx + 1)),
                    }));
                  }}
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono text-slate-800 focus:border-[#1E2A78] focus:outline-none"
                >
                  {config.rows.map((r, i) => (
                    <option key={r.id} value={i}>
                      [{i}] {r.timeLabel} — {r.streamflow} {u.flow}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="recession-end-select" className="font-medium text-slate-600">
                    Recession End (B)
                  </label>
                  <span className="font-mono text-slate-500">
                    {config.rows[Math.min(config.recessionEndIndex, rowCount - 1)]?.timeLabel}
                  </span>
                </div>
                <select
                  id="recession-end-select"
                  value={Math.min(config.recessionEndIndex, rowCount - 1)}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    onUpdateConfig((prev) => ({
                      ...prev,
                      recessionEndIndex: idx,
                      risingStartIndex: Math.min(prev.risingStartIndex, Math.max(0, idx - 1)),
                    }));
                  }}
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono text-slate-800 focus:border-[#1E2A78] focus:outline-none"
                >
                  {config.rows.map((r, i) => (
                    <option key={r.id} value={i}>
                      [{i}] {r.timeLabel} — {r.streamflow} {u.flow}
                    </option>
                  ))}
                </select>
              </div>

              {config.baseflowMethod === 'fixed-base' && (
                <p className="text-xs font-mono text-slate-500 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
                  Empirical N = {result.fixedBaseNDays.toFixed(2)} days ({(result.fixedBaseNDays * 24).toFixed(1)} h past peak)
                </p>
              )}
            </div>
          )}

        {config.baseflowMethod === 'custom' && (
          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
            Edit the Baseflow column directly in the Data Table below to assign custom per-step values.
          </p>
        )}
      </div>
    </aside>
  );
}
