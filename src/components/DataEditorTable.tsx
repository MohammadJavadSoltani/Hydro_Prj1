import { useRef, useState } from 'react';
import { ClipboardPaste, Plus, Trash2, Upload } from 'lucide-react';
import { ComputationResult, DataRowInput, ProblemConfig } from '../types/hydrology';
import { parseTabularImport } from '../utils/hydrology';

interface DataEditorTableProps {
  config: ProblemConfig;
  result: ComputationResult;
  onUpdateRows: (rows: DataRowInput[]) => void;
}

export function DataEditorTable({ config, result, onUpdateRows }: DataEditorTableProps) {
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const u = result.units;
  const isCustomBaseflow = config.baseflowMethod === 'custom';

  const rainfallColumnHeader =
    config.rainfallInputMode === 'depth'
      ? `Observed Rain (${u.depth})`
      : config.rainfallInputMode === 'intensity'
      ? `Rain Intensity (${u.intensity})`
      : `Cumulative Rain (${u.depth})`;

  const handleCellChange = (
    idx: number,
    field: 'timeLabel' | 'rainfallInput' | 'streamflow' | 'customBaseflow',
    rawValue: string
  ) => {
    const next = config.rows.map((row, i) => {
      if (i !== idx) return row;
      if (field === 'timeLabel') {
        return { ...row, timeLabel: rawValue };
      }
      if (field === 'rainfallInput') {
        const trimmed = rawValue.trim();
        if (trimmed === '') return { ...row, rainfallInput: null };
        const n = parseFloat(trimmed);
        return { ...row, rainfallInput: Number.isFinite(n) ? Math.max(0, n) : null };
      }
      if (field === 'streamflow') {
        const n = parseFloat(rawValue);
        return { ...row, streamflow: Number.isFinite(n) ? Math.max(0, n) : 0 };
      }
      const trimmed = rawValue.trim();
      if (trimmed === '') return { ...row, customBaseflow: null };
      const n = parseFloat(trimmed);
      return { ...row, customBaseflow: Number.isFinite(n) ? Math.max(0, n) : null };
    });
    onUpdateRows(next);
  };

  const handleAddRow = () => {
    const last = config.rows[config.rows.length - 1];
    const nextRow: DataRowInput = {
      id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timeLabel: `Step ${config.rows.length + 1}`,
      rainfallInput: null,
      streamflow: last ? Math.max(0, Math.round(last.streamflow * 0.9)) : 0,
      customBaseflow: last?.customBaseflow ?? config.constantBaseflow,
    };
    onUpdateRows([...config.rows, nextRow]);
  };

  const handleDeleteRow = (idx: number) => {
    if (config.rows.length <= 2) return;
    onUpdateRows(config.rows.filter((_, i) => i !== idx));
  };

  const handleApplyPaste = (e: React.FormEvent) => {
    e.preventDefault();
    const { rows, error } = parseTabularImport(pasteText);
    if (error) {
      setPasteError(error);
      return;
    }
    onUpdateRows(rows);
    setPasteText('');
    setPasteError(null);
    setShowPasteModal(false);
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const { rows, error } = parseTabularImport(text);
      if (error) {
        setPasteText(text);
        setPasteError(error);
        setShowPasteModal(true);
      } else {
        onUpdateRows(rows);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <section id="data-table" aria-labelledby="data-table-heading" className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Header Bar */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="data-table-heading" className="text-base font-semibold text-slate-900">
            Observed & Derived Hydrological Data Table
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Edit any cell inline to recalculate DRH, φ-index, ERH, and Unit Hydrograph in real time.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.txt"
            onChange={handleCsvFileUpload}
            className="hidden"
            aria-label="Upload CSV or TSV file"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPasteError(null);
              setShowPasteModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Paste Data</span>
          </button>
          <button
            type="button"
            onClick={handleAddRow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1E2A78] hover:bg-[#151E58] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Row</span>
          </button>
        </div>
      </div>

      {/* Responsive Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
              <th scope="col" className="py-2.5 pl-5 pr-3 whitespace-nowrap">
                Time
              </th>
              <th scope="col" className="py-2.5 px-3 text-right whitespace-nowrap">
                {rainfallColumnHeader}
              </th>
              <th scope="col" className="py-2.5 px-3 text-right whitespace-nowrap">
                Streamflow ({u.flow})
              </th>
              <th scope="col" className="py-2.5 px-3 text-right whitespace-nowrap">
                Baseflow ({u.flow})
              </th>
              <th scope="col" className="py-2.5 px-3 text-center whitespace-nowrap">
                Time ({config.timeStepHours}h)
              </th>
              <th scope="col" className="py-2.5 px-3 text-right whitespace-nowrap text-[#0369A1]">
                ERH ({u.depth})
              </th>
              <th scope="col" className="py-2.5 px-3 text-right whitespace-nowrap text-amber-700">
                Loss ({u.depth})
              </th>
              <th scope="col" className="py-2.5 px-3 text-right whitespace-nowrap text-[#1E2A78]">
                DRH ({u.flow})
              </th>
              <th scope="col" className="py-2.5 px-3 text-right whitespace-nowrap">
                Unit Hydro ({u.uhFlow})
              </th>
              <th scope="col" className="no-print py-2.5 pl-2 pr-4 w-10">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {result.rows.map((row, idx) => {
              const rawRow = config.rows[idx];
              const isPeak = row.directRunoff > 0 && idx === result.peakDirectRunoffIndex;
              return (
                <tr
                  key={row.id}
                  className={`transition-colors hover:bg-slate-50/80 ${
                    isPeak ? 'bg-[#EEF1FA]/45' : ''
                  }`}
                >
                  {/* Time Label */}
                  <td className="py-1.5 pl-5 pr-3">
                    <input
                      type="text"
                      aria-label={`Time label for row ${idx + 1}`}
                      value={rawRow?.timeLabel ?? row.timeLabel}
                      onChange={(e) => handleCellChange(idx, 'timeLabel', e.target.value)}
                      className="w-32 bg-transparent border border-transparent hover:border-slate-300 focus:border-[#1E2A78] focus:bg-white rounded px-1.5 py-1 font-mono text-xs text-slate-800 focus:outline-none"
                    />
                  </td>

                  {/* Rainfall Input */}
                  <td className="py-1.5 px-3 text-right">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="—"
                      aria-label={`Rainfall for ${row.timeLabel}`}
                      value={rawRow?.rainfallInput === null || rawRow?.rainfallInput === undefined ? '' : rawRow.rainfallInput}
                      onChange={(e) => handleCellChange(idx, 'rainfallInput', e.target.value)}
                      className="w-20 text-right bg-transparent border border-transparent hover:border-slate-300 focus:border-[#1E2A78] focus:bg-white rounded px-1.5 py-1 font-mono tabular-nums text-xs text-slate-900 focus:outline-none"
                    />
                  </td>

                  {/* Observed Streamflow */}
                  <td className="py-1.5 px-3 text-right">
                    <input
                      type="number"
                      step="1"
                      min="0"
                      aria-label={`Streamflow for ${row.timeLabel}`}
                      value={rawRow?.streamflow ?? 0}
                      onChange={(e) => handleCellChange(idx, 'streamflow', e.target.value)}
                      className="w-24 text-right bg-transparent border border-transparent hover:border-slate-300 focus:border-[#1E2A78] focus:bg-white rounded px-1.5 py-1 font-mono tabular-nums text-xs text-slate-900 font-medium focus:outline-none"
                    />
                  </td>

                  {/* Baseflow (Editable if Custom mode) */}
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-xs text-slate-500">
                    {isCustomBaseflow ? (
                      <input
                        type="number"
                        step="1"
                        min="0"
                        aria-label={`Custom baseflow for ${row.timeLabel}`}
                        value={
                          rawRow?.customBaseflow === null || rawRow?.customBaseflow === undefined
                            ? ''
                            : rawRow.customBaseflow
                        }
                        onChange={(e) => handleCellChange(idx, 'customBaseflow', e.target.value)}
                        className="w-20 text-right bg-amber-50/40 border border-amber-300/70 focus:border-[#1E2A78] focus:bg-white rounded px-1.5 py-1 font-mono tabular-nums text-xs text-slate-900 focus:outline-none"
                      />
                    ) : (
                      row.baseflow.toLocaleString(undefined, { maximumFractionDigits: 1 })
                    )}
                  </td>

                  {/* DRH Time Index */}
                  <td className="py-1.5 px-3 text-center font-mono tabular-nums text-xs text-slate-500">
                    {row.drhStepNumber ?? ''}
                  </td>

                  {/* Excess Rainfall (ERH) */}
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-[#0284C7]">
                    {row.excessRainfall > 0 ? row.excessRainfall.toFixed(2) : ''}
                  </td>

                  {/* Abstractions */}
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-xs text-amber-700/90">
                    {row.abstraction > 0 ? row.abstraction.toFixed(2) : ''}
                  </td>

                  {/* Direct Runoff Hydrograph (DRH) */}
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-[#1E2A78]">
                    {row.directRunoff > 0
                      ? row.directRunoff.toLocaleString(undefined, { maximumFractionDigits: 1 })
                      : ''}
                  </td>

                  {/* Unit Hydrograph */}
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600">
                    {row.unitHydrographOrdinate > 0
                      ? row.unitHydrographOrdinate.toLocaleString(undefined, { maximumFractionDigits: 1 })
                      : ''}
                  </td>

                  {/* Row Delete */}
                  <td className="no-print py-1.5 pl-2 pr-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleDeleteRow(idx)}
                      disabled={config.rows.length <= 2}
                      aria-label={`Delete row ${row.timeLabel}`}
                      className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 border-t border-slate-200 font-mono tabular-nums text-xs font-semibold text-slate-900">
              <td className="py-3 pl-5 pr-3 font-sans">Total</td>
              <td className="py-3 px-3 text-right">{result.totalObservedRainfall.toFixed(2)}</td>
              <td className="py-3 px-3 text-right text-slate-400">—</td>
              <td className="py-3 px-3 text-right text-slate-400">—</td>
              <td className="py-3 px-3 text-center text-slate-500">
                {result.rows.filter((r) => r.drhStepNumber !== null).length} steps
              </td>
              <td className="py-3 px-3 text-right text-[#0284C7]">{result.totalExcessRainfall.toFixed(2)}</td>
              <td className="py-3 px-3 text-right text-amber-700">{result.totalAbstraction.toFixed(2)}</td>
              <td className="py-3 px-3 text-right text-[#1E2A78]">
                {result.sumDirectRunoff.toLocaleString(undefined, { maximumFractionDigits: 1 })}
              </td>
              <td className="py-3 px-3 text-right text-slate-600">
                {result.rows
                  .reduce((acc, r) => acc + r.unitHydrographOrdinate, 0)
                  .toLocaleString(undefined, { maximumFractionDigits: 1 })}
              </td>
              <td className="no-print" />
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Paste Data Modal */}
      {showPasteModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="paste-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 id="paste-modal-title" className="text-base font-semibold text-slate-900">
                Paste Tabular Rainfall & Streamflow Data
              </h3>
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="text-sm text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleApplyPaste} className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Paste rows directly from Excel, Google Sheets, or CSV. Format each line as{' '}
                <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">Time, Rainfall, Streamflow</code>{' '}
                (tab, comma, or semicolon separated). Use <code className="font-mono">-</code> for zero rainfall.
              </p>
              <label htmlFor="paste-textarea" className="sr-only">
                Tabular data input
              </label>
              <textarea
                id="paste-textarea"
                rows={8}
                value={pasteText}
                onChange={(e) => {
                  setPasteText(e.target.value);
                  setPasteError(null);
                }}
                placeholder={`8:30 PM, -, 203\n9:00 PM, 0.15, 246\n9:30 PM, 0.26, 283\n10:00 PM, 1.33, 828\n10:30 PM, 2.20, 2323`}
                className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-800 focus:border-[#1E2A78] focus:outline-none"
                autoFocus
              />
              {pasteError && (
                <p role="alert" className="text-xs font-medium text-rose-600">
                  {pasteError}
                </p>
              )}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPasteModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1E2A78] hover:bg-[#151E58] rounded-lg transition-colors cursor-pointer"
                >
                  Apply Imported Rows
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
