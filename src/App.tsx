import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { PRESET_PROBLEMS } from './data/presets';
import { DataRowInput, ProblemConfig, SavedScenario, UnitSystem } from './types/hydrology';
import { convertProblemUnits, solveHydrologyProblem } from './utils/hydrology';
import { Header, KNTU_LOGO_URL } from './components/Header';
import { KpiStrip } from './components/KpiStrip';
import { ControlSidebar } from './components/ControlSidebar';
import { ChartMode, HydrologyChart } from './components/HydrologyChart';
import { DataEditorTable } from './components/DataEditorTable';
import { StepByStepSolution } from './components/StepByStepSolution';
import { ExportModal } from './components/ExportModal';
import { PrintReport } from './components/PrintReport';

const STORAGE_KEY = 'kntu-hydrolab-saved-scenarios-v1';

function loadSavedScenarios(): SavedScenario[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [config, setConfig] = useState<ProblemConfig>(() => structuredClone(PRESET_PROBLEMS[0]));
  const [savedScenarios, setSavedScenarios] = useState<SavedScenario[]>(loadSavedScenarios);
  const [activeChartMode, setActiveChartMode] = useState<ChartMode>('combined');
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [bannerLogoFailed, setBannerLogoFailed] = useState(false);

  const chartSvgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedScenarios));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedScenarios]);

  const result = useMemo(() => solveHydrologyProblem(config), [config]);

  const handleSelectPreset = (preset: ProblemConfig) => {
    setConfig(structuredClone(preset));
  };

  const handleUpdateConfig = (updater: (prev: ProblemConfig) => ProblemConfig) => {
    setConfig((prev) => updater(prev));
  };

  const handleUpdateRows = (rows: DataRowInput[]) => {
    setConfig((prev) => ({
      ...prev,
      rows,
      risingStartIndex: Math.min(prev.risingStartIndex, Math.max(0, rows.length - 2)),
      recessionEndIndex: Math.min(prev.recessionEndIndex, Math.max(0, rows.length - 1)),
    }));
  };

  const handleConvertUnits = (targetUnit: UnitSystem) => {
    setConfig((prev) => convertProblemUnits(prev, targetUnit));
  };

  const handleSaveScenario = (customName: string) => {
    const newId = `custom-${Date.now()}`;
    const newConfig: ProblemConfig = {
      ...structuredClone(config),
      id: newId,
      name: customName,
      reference: 'Saved KNTU HydroLab Scenario',
    };
    setSavedScenarios((prev) => [{ savedAt: new Date().toISOString(), config: newConfig }, ...prev]);
    setConfig(newConfig);
  };

  const handleDeleteScenario = (id: string) => {
    setSavedScenarios((prev) => prev.filter((s) => s.config.id !== id));
    if (config.id === id) {
      setConfig(structuredClone(PRESET_PROBLEMS[0]));
    }
  };

  const handleResetCurrent = () => {
    const basePreset = PRESET_PROBLEMS.find((p) => p.id === config.id) ?? PRESET_PROBLEMS[0];
    setConfig(structuredClone(basePreset));
  };

  const u = result.units;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A] overflow-x-clip">
      <Header onOpenExport={() => setIsExportOpen(true)} />

      <main id="workspace" className="no-print flex-1 max-w-[1440px] w-full min-w-0 mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5">
        {/* University Context & Active Problem Header */}
        <section className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-3 border-b border-slate-200">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#1E2A78]">
              <span>K. N. Toosi University of Technology</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="text-slate-500">Faculty of Civil Engineering · Water &amp; Hydrology Lab</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              Direct Runoff &amp; φ-Index Determination
            </h1>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
              <span className="font-medium text-slate-700">{config.name}</span>
              <span aria-hidden="true">·</span>
              <span>{config.location}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                A = {config.watershedArea} {u.area}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Δt = {config.timeStepHours} h</span>
            </div>
          </div>

          {/* KNTU Institutional Provider Block */}
          <div className="flex items-center gap-3.5 px-4 py-2.5 bg-white border border-slate-200 rounded-xl shrink-0 self-start lg:self-auto">
            {!bannerLogoFailed ? (
              <img
                src={KNTU_LOGO_URL}
                alt="Khaje Nasir Toosi University of Technology Official Emblem"
                referrerPolicy="no-referrer"
                onError={() => setBannerLogoFailed(true)}
                className="h-12 w-12 object-contain shrink-0"
              />
            ) : (
              <div className="h-12 w-12 rounded-lg bg-[#1E2A78] text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                KNTU
              </div>
            )}
            <div className="text-xs leading-snug">
              <div className="font-display font-bold text-[#1E2A78]">Provided by KNTU</div>
              <div className="text-slate-600">Khaje Nasir Toosi University of Technology</div>
              <div className="text-slate-400 font-mono text-[11px]">Est. 1928 · Tehran, Iran</div>
            </div>
          </div>
        </section>

        {/* Active Hydrological Validation Warnings (Explicit Text + Icon, never hue-only) */}
        {result.warnings.length > 0 && (
          <div
            role="alert"
            className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex items-start gap-3 text-xs text-amber-950"
          >
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <div className="font-semibold text-amber-900">Hydrological Constraint Notice</div>
              {result.warnings.map((w) => (
                <p key={w.code}>{w.message}</p>
              ))}
            </div>
          </div>
        )}

        {/* Full-Width 5-Metric Scientific KPI Strip */}
        <KpiStrip result={result} timeStepHours={config.timeStepHours} />

        {/* Asymmetric Split Console: Left Controls + Right Interactive Visualization */}
        <div className="flex flex-col xl:flex-row gap-6 items-stretch">
          <ControlSidebar
            config={config}
            result={result}
            savedScenarios={savedScenarios}
            onSelectPreset={handleSelectPreset}
            onUpdateConfig={handleUpdateConfig}
            onConvertUnits={handleConvertUnits}
            onSaveScenario={handleSaveScenario}
            onDeleteScenario={handleDeleteScenario}
            onResetCurrent={handleResetCurrent}
          />

          <HydrologyChart
            config={config}
            result={result}
            svgRef={chartSvgRef}
            activeMode={activeChartMode}
            onChangeMode={setActiveChartMode}
          />
        </div>

        {/* Interactive Editable Table */}
        <DataEditorTable
          config={config}
          result={result}
          onUpdateRows={handleUpdateRows}
        />

        {/* Step-by-Step Mathematical Derivation & φ-Index Iterations */}
        <StepByStepSolution config={config} result={result} />

        {/* Concise Engineering Methodology & Reference Grid */}
        <section
          id="methodology"
          aria-labelledby="methodology-heading"
          className="bg-white border border-slate-200 rounded-xl p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-200">
            <h2 id="methodology-heading" className="text-base font-semibold text-slate-900">
              Hydrological Formulations &amp; Variant Reference
            </h2>
            <span className="text-xs text-slate-500">
              Standardized for Applied Hydrology (Chow, Maidment &amp; Mays)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-5 text-xs leading-relaxed text-slate-600">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">01. Direct Runoff &amp; Baseflow</h3>
              <p>
                Total observed hydrograph ordinates combine direct surface runoff and subsurface baseflow. Choose among Constant Discharge, Straight-Line, Fixed-Base (<span className="font-mono">N = A^0.2</span> in mi² or <span className="font-mono">0.827·A^0.2</span> in km²), Variable-Slope, or Custom per-step separation.
              </p>
              <p className="font-mono text-[11px] text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
                V_d = ΣQ_d · Δt &nbsp;&nbsp;|&nbsp;&nbsp; r_d = V_d / A
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">02. φ-Index &amp; W-Index</h3>
              <p>
                The φ-index represents the constant average rate of abstraction (infiltration, interception, depression storage) during effective rainfall intervals such that excess rainfall equals observed direct runoff depth <span className="font-mono">r_d</span>. Pulses with <span className="font-mono">P_m ≤ φ·Δt</span> are excluded iteratively.
              </p>
              <p className="font-mono text-[11px] text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
                Σ max(0, P_m − φ·Δt) = r_d
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">03. Excess Hyetograph &amp; Unit Hydrograph</h3>
              <p>
                Subtracting converged <span className="font-mono">φ·Δt</span> from active intervals yields the Excess Rainfall Hyetograph (ERH). Dividing DRH ordinates by equivalent runoff depth derives the Storm Unit Hydrograph per 1 in (US) or 1 cm (SI).
              </p>
              <p className="font-mono text-[11px] text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
                ERH_m = P_m − φ·Δt &nbsp;&nbsp;|&nbsp;&nbsp; U_n = Q_d,n / r_d
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Institutional Footer */}
      <footer className="no-print border-t border-slate-200 bg-white mt-8">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            {!bannerLogoFailed && (
              <img
                src={KNTU_LOGO_URL}
                alt="KNTU Logo"
                referrerPolicy="no-referrer"
                className="h-7 w-7 object-contain"
              />
            )}
            <span>
              K. N. Toosi University of Technology (KNTU) · Department of Civil &amp; Water Resources Engineering
            </span>
          </div>
          <div className="flex items-center gap-4">
            <a href="#workspace" className="hover:text-[#1E2A78] transition-colors">
              Back to top
            </a>
            <button
              type="button"
              onClick={() => setIsExportOpen(true)}
              className="hover:text-[#1E2A78] transition-colors cursor-pointer"
            >
              Export Report
            </button>
          </div>
        </div>
      </footer>

      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        config={config}
        result={result}
        svgRef={chartSvgRef}
        activeChartMode={activeChartMode}
        onImportJsonConfig={(imported) => setConfig(imported)}
      />

      <PrintReport config={config} result={result} />
    </div>
  );
}
