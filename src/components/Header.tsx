import { useState } from 'react';
import { Download } from 'lucide-react';

interface HeaderProps {
  onOpenExport: () => void;
}

export const KNTU_LOGO_URL = `${import.meta.env.BASE_URL}assets/aistudio/_____________66ef463b.png`;

export function Header({ onOpenExport }: HeaderProps) {
  const [logoFailed, setLogoFailed] = useState(false);

  return (
    <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark (single line, clean) */}
        <a
          href="#workspace"
          className="flex items-center gap-3 text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E2A78] rounded"
        >
          {!logoFailed ? (
            <img
              src={KNTU_LOGO_URL}
              alt="K. N. Toosi University of Technology crest"
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="h-9 w-9 object-contain shrink-0"
            />
          ) : (
            <span className="h-9 w-9 rounded-md bg-[#1E2A78] text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
              KNTU
            </span>
          )}
          <span className="font-display text-lg font-bold tracking-tight text-[#1E2A78] whitespace-nowrap shrink-0">
            KNTU HydroLab
          </span>
        </a>

        {/* Zone 2: 4 single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          <a
            href="#workspace"
            className="hover:text-[#1E2A78] transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-[#1E2A78]"
          >
            Workspace
          </a>
          <a
            href="#data-table"
            className="hover:text-[#1E2A78] transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-[#1E2A78]"
          >
            Data Table
          </a>
          <a
            href="#derivation"
            className="hover:text-[#1E2A78] transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-[#1E2A78]"
          >
            Step-by-Step
          </a>
          <a
            href="#methodology"
            className="hover:text-[#1E2A78] transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-[#1E2A78]"
          >
            Reference
          </a>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenExport}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1E2A78] hover:bg-[#151E58] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E2A78]"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Export Report</span>
          </button>
        </div>
      </div>
    </header>
  );
}
