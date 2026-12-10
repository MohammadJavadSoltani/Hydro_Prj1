import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Compass } from 'lucide-react';
import { PRESET_PROBLEMS } from './data/presets';
import { LabModuleId } from './data/storyScenes';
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
import { CinematicWaterStory } from './components/story/CinematicWaterStory';
import { InfiltrationModule } from './components/modules/InfiltrationModule';
import { UnitHydrographModule } from './components/modules/UnitHydrographModule';
import { ScsConvolutionModule } from './components/modules/ScsConvolutionModule';
import { MuskingumModule } from './components/modules/MuskingumModule';
import { HydraulicsModule } from './components/modules/HydraulicsModule';

const STORAGE_KEY = 'kntu-hydrolab-saved-scenarios-v1';

interface LabModuleMeta {
  id: LabModuleId;
  code: string;
  shortTitle: string;
  fullTitle: string;
  subtitle: string;
}

const LAB_MODULES: LabModuleMeta[] = [
  {
    id: 'runoff',
    code: '01',
    shortTitle: 'Direct Runoff & φ-Index',
    fullTitle: 'Direct Runoff & φ-Index Determination',
    subtitle: 'Baseflow separation, DRH volume & depth, iterative φ-index convergence, and ERH derivation',
  },
  {
    id: 'infiltration',
    code: '02',
    shortTitle: 'Infiltration Dynamics',
    fullTitle: 'Subsurface Infiltration Dynamics (Horton · Green-Ampt · Philip)',
    subtitle: 'Rawls soil presets, Newton-Raphson Green-Ampt wetting front, ponding onset & rainfall excess',
  },
  {
    id: 'unithydrograph',
    code: '03',
    shortTitle: 'Unit Hydrograph Lab',
    fullTitle: 'Unit Hydrograph Derivation, Calibration & Design Forecast',
    subtitle: 'Matrix deconvolution [P]{U} = {Q}, NNLS regularization, S-hydrograph duration shift, and storm convolution',
  },
  {
    id: 'scs',
    code: '04',
    shortTitle: 'SCS-CN & Synthetic UH',
    fullTitle: 'SCS Curve Number & Synthetic Unit Hydrograph Convolution',
    subtitle: 'AMC I/II/III adjustment, weighted land-use CN, NRCS synthetic UH, and multi-pulse superposition',
  },
  {
    id: 'routing',
    code: '05',
    shortTitle: 'Muskingum Calibration',
    fullTitle: 'Muskingum Parameter Calibration (K, X) & Flood Routing',
    subtitle: 'Storage-loop collapse & NSE optimization, Wilson Ex. 8.1/8.2 hypothetical flood routing, and stability checks',
  },
  {
    id: 'hydraulics',
    code: '06',
    shortTitle: 'Open-Channel Hydraulics',
    fullTitle: 'Open-Channel Uniform & Critical Flow Hydraulics',
    subtitle: 'Manning normal depth, critical energy E(y), Froude regimes, and Belanger hydraulic jumps',
  },
];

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

function parseInitialView(): { mode: 'story' | 'lab'; moduleId: LabModuleId } {
  if (typeof window === 'undefined') return { mode: 'story', moduleId: 'runoff' };
  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart') === '1' || params.get('mode') === 'lab';
  const mod = params.get('module') as LabModuleId | null;
  const validMod: LabModuleId =
    mod && LAB_MODULES.some((m) => m.id === mod) ? mod : 'runoff';
  return { mode: autostart ? 'lab' : 'story', moduleId: validMod };
}

export default function App() {
  const initial = useMemo(() => parseInitialView(), []);
  const [viewMode, setViewMode] = useState<'story' | 'lab'>(initial.mode);
  const [activeModule, setActiveModule] = useState<LabModuleId>(initial.moduleId);

  // Module 1 (Direct Runoff & φ-Index) State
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

  const handleEnterLab = (moduleId?: LabModuleId) => {
    if (moduleId) setActiveModule(moduleId);
    setViewMode('lab');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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

  if (viewMode === 'story') {
    return <CinematicWaterStory onEnterLab={handleEnterLab} />;
  }

  const activeMeta = LAB_MODULES.find((m) => m.id === activeModule) ?? LAB_MODULES[0];
  const u = result.units;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A] overflow-x-clip">
      <Header
        onOpenExport={() => setIsExportOpen(true)}
        onReturnToStory={() => {
          setViewMode('story');
          window.scrollTo({ top: 0 });
        }}
        showExportAction={activeModule === 'runoff'}
      />

      <main
        id="workspace"
        className="no-print flex-1 max-w-[1440px] w-full min-w-0 mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5"
      >
        {/* University Context & Active Module Header */}
        <section className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-3 border-b border-slate-200">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#1E2A78]">
              <span>K. N. Toosi University of Technology</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="text-slate-500">Faculty of Civil Engineering · Water &amp; Hydrology Lab</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              {activeMeta.fullTitle}
            </h1>
            {activeModule === 'runoff' ? (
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
            ) : (
              <p className="text-xs text-slate-500">{activeMeta.subtitle}</p>
            )}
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

        {/* 5-Module Scientific Engineering Workbench Switcher */}
        <nav
          aria-label="Hydrology engineering modules"
          className="bg-white border border-slate-200 rounded-xl p-1.5 flex items-center gap-1 overflow-x-auto"
        >
          {LAB_MODULES.map((mod) => {
            const isActive = mod.id === activeModule;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => setActiveModule(mod.id)}
                className={`flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-[#1E2A78] text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span
                  className={`font-mono text-[11px] ${
                    isActive ? 'text-sky-200' : 'text-slate-400'
                  }`}
                >
                  {mod.code}
                </span>
                <span>{mod.shortTitle}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setViewMode('story');
              window.scrollTo({ top: 0 });
            }}
            className="ml-auto hidden 2xl:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1E2A78] hover:bg-[#EEF1FA] rounded-lg whitespace-nowrap cursor-pointer shrink-0"
          >
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Classical Water Journey</span>
          </button>
        </nav>

        {/* Active Module Workspace */}
        {activeModule === 'runoff' && (
          <>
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

            <KpiStrip result={result} timeStepHours={config.timeStepHours} />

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

            <DataEditorTable config={config} result={result} onUpdateRows={handleUpdateRows} />

            <StepByStepSolution config={config} result={result} />
          </>
        )}

        {activeModule === 'infiltration' && <InfiltrationModule />}
        {activeModule === 'unithydrograph' && <UnitHydrographModule />}
        {activeModule === 'scs' && <ScsConvolutionModule />}
        {activeModule === 'routing' && <MuskingumModule />}
        {activeModule === 'hydraulics' && <HydraulicsModule />}

        {/* Expanded Engineering Methodology & Reference Grid */}
        <section
          id="methodology"
          aria-labelledby="methodology-heading"
          className="bg-white border border-slate-200 rounded-xl p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-200">
            <h2 id="methodology-heading" className="text-base font-semibold text-slate-900">
              Applied Hydrology &amp; Hydraulics Governing Formulations
            </h2>
            <span className="text-xs text-slate-500">
              Standardized for Applied Hydrology (Chow, Maidment &amp; Mays) &amp; Open-Channel Hydraulics
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pt-5 text-xs leading-relaxed text-slate-600">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">01. Direct Runoff &amp; φ-Index</h3>
              <p>
                Separate baseflow across 5 methods, integrate direct runoff depth <span className="font-mono">r_d</span>, and iteratively solve <span className="font-mono">φ</span>.
              </p>
              <p className="font-mono text-[11px] text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-2">
                Σ max(0, Pₘ − φ·Δt) = r_d
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">02. Subsurface Infiltration</h3>
              <p>
                Horton exponential decay, Newton-Raphson implicit Green-Ampt wetting front, and Philip two-term sorptivity.
              </p>
              <p className="font-mono text-[11px] text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-2">
                F − M·ln(1 + F/M) = K·t
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">03. Unit Hydrograph Deconvolution</h3>
              <p>
                Calibrate watershed unit response <span className="font-mono">U</span> from multi-pulse storms, shift duration via S-curve, and forecast design runoff.
              </p>
              <p className="font-mono text-[11px] text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-2">
                U = (PᵀP)⁻¹PᵀQ  |  Q_n = Σ P_m·U_(n−m)
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">04. SCS-CN &amp; Synthetic UH</h3>
              <p>
                Weighted composite Curve Numbers adjusted for AMC I/II/III, convolved with normalized NRCS dimensionless UH.
              </p>
              <p className="font-mono text-[11px] text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-2">
                Q = (P − I_a)² / (P − I_a + S)
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">05. Muskingum Calibration &amp; Routing</h3>
              <p>
                Collapse reach storage loops to extract <span className="font-mono">(K, X)</span>, optimize NSE fit, and route hypothetical floods with stability checks.
              </p>
              <p className="font-mono text-[11px] text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-2">
                S = K·[X·I + (1−X)·O]  |  2KX ≤ Δt ≤ 2K(1−X)
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">06. Open-Channel Hydraulics</h3>
              <p>
                Manning uniform flow depth <span className="font-mono">y_n</span>, critical depth <span className="font-mono">y_c</span>, specific energy, and Belanger jumps.
              </p>
              <p className="font-mono text-[11px] text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-2">
                Q = (1/n)·A·R^(2/3)·√S₀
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
            <button
              type="button"
              onClick={() => {
                setViewMode('story');
                window.scrollTo({ top: 0 });
              }}
              className="hover:text-[#1E2A78] transition-colors cursor-pointer"
            >
              Classical Water Journey
            </button>
            {activeModule === 'runoff' && (
              <button
                type="button"
                onClick={() => setIsExportOpen(true)}
                className="hover:text-[#1E2A78] transition-colors cursor-pointer"
              >
                Export Report
              </button>
            )}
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
