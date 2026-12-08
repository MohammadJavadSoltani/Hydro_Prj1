import { useRef, useState } from 'react';
import { Download, FileJson, FileSpreadsheet, Image as ImageIcon, Printer, Upload, X } from 'lucide-react';
import { ComputationResult, ProblemConfig } from '../types/hydrology';
import { exportChartPng, exportChartSvg, exportCsvReport, exportJsonScenario } from '../utils/exportUtils';
import { ChartMode } from './HydrologyChart';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ProblemConfig;
  result: ComputationResult;
  svgRef: React.RefObject<SVGSVGElement | null>;
  activeChartMode: ChartMode;
  onImportJsonConfig: (config: ProblemConfig) => void;
}

export function ExportModal({
  isOpen,
  onClose,
  config,
  result,
  svgRef,
  activeChartMode,
  onImportJsonConfig,
}: ExportModalProps) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const jsonFileRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const chartLabel =
    activeChartMode === 'combined'
      ? 'Combined Hyetograph & Hydrograph'
      : activeChartMode === 'unit-hydrograph'
      ? 'Direct Runoff & Unit Hydrograph'
      : 'Mass Curve & φ-Index Convergence';

  const flash = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2600);
  };

  const handlePng = async () => {
    const ok = await exportChartPng(svgRef.current, config, result, chartLabel);
    flash(ok ? 'High-resolution PNG downloaded.' : 'Could not render chart PNG.');
  };

  const handleSvg = () => {
    exportChartSvg(svgRef.current, config, chartLabel);
    flash('Vector SVG chart downloaded.');
  };

  const handleCsv = () => {
    exportCsvReport(config, result);
    flash('Excel-ready CSV table downloaded.');
  };

  const handleJson = () => {
    exportJsonScenario(config);
    flash('Scenario JSON configuration downloaded.');
  };

  const handlePrint = () => {
    onClose();
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.rows) || typeof parsed.watershedArea !== 'number') {
          setImportError('Invalid scenario JSON format.');
          return;
        }
        onImportJsonConfig(parsed as ProblemConfig);
        setImportError(null);
        flash('Scenario imported successfully.');
      } catch {
        setImportError('Could not parse JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="no-print fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 id="export-modal-title" className="text-base font-semibold text-slate-900">
              Export Visualizations &amp; Calculation Report
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Publication-ready files branded for K. N. Toosi University of Technology (KNTU).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-3">
          {feedback && (
            <div role="status" className="px-3.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
              {feedback}
            </div>
          )}
          {importError && (
            <div role="alert" className="px-3.5 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {importError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handlePng}
              className="flex items-start gap-3 p-4 text-left border border-slate-200 hover:border-[#1E2A78] hover:bg-slate-50/60 rounded-lg transition-colors cursor-pointer"
            >
              <ImageIcon className="w-5 h-5 text-[#1E2A78] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-sm font-semibold text-slate-900">Chart Image (PNG)</div>
                <div className="text-xs text-slate-500 mt-0.5">2× Retina PNG with KNTU title &amp; metrics</div>
              </div>
            </button>

            <button
              type="button"
              onClick={handleSvg}
              className="flex items-start gap-3 p-4 text-left border border-slate-200 hover:border-[#1E2A78] hover:bg-slate-50/60 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-5 h-5 text-[#0284C7] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-sm font-semibold text-slate-900">Vector Graphic (SVG)</div>
                <div className="text-xs text-slate-500 mt-0.5">Lossless vector plot for LaTeX &amp; reports</div>
              </div>
            </button>

            <button
              type="button"
              onClick={handleCsv}
              className="flex items-start gap-3 p-4 text-left border border-slate-200 hover:border-[#1E2A78] hover:bg-slate-50/60 rounded-lg transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-sm font-semibold text-slate-900">Full Data Table (CSV)</div>
                <div className="text-xs text-slate-500 mt-0.5">Excel-ready ordinates, ERH, DRH &amp; UH</div>
              </div>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="flex items-start gap-3 p-4 text-left border border-slate-200 hover:border-[#1E2A78] hover:bg-slate-50/60 rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-sm font-semibold text-slate-900">Academic Report (PDF)</div>
                <div className="text-xs text-slate-500 mt-0.5">Formatted A4 KNTU print stylesheet</div>
              </div>
            </button>
          </div>

          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Save Scenario JSON</span>
              </button>
              <input
                ref={jsonFileRef}
                type="file"
                accept=".json"
                onChange={handleImportJson}
                className="hidden"
                aria-label="Import scenario JSON"
              />
              <button
                type="button"
                onClick={() => jsonFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Load Scenario JSON</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-medium text-white bg-[#1E2A78] hover:bg-[#151E58] rounded-lg transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
