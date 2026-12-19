import {Download} from 'lucide-react';
import type {AppView} from '../types';

interface TopBarProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  onDownload: () => void;
  downloading: boolean;
}

const NAV_ITEMS: Array<{id: AppView; label: string; shortLabel: string}> = [
  {id: 'studio', label: 'Studio', shortLabel: 'Studio'},
  {id: 'files', label: 'Extension Files', shortLabel: 'Files'},
  {id: 'guide', label: 'Install Guide', shortLabel: 'Guide'},
];

export function TopBar({activeView, onChangeView, onDownload, downloading}: TopBarProps) {
  return (
    <header className="sticky top-0 z-40 h-14 border-b border-white/[0.08] bg-[#0D0F12]/95 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 sm:gap-8 px-4 sm:px-6">
        <a
          href="#studio"
          onClick={(e) => {
            e.preventDefault();
            onChangeView('studio');
          }}
          className="font-display text-lg font-bold tracking-tight text-[#E8EBF0] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] rounded-sm"
        >
          SubFlow
        </a>

        <nav className="flex items-center gap-4 sm:gap-7" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-4 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] rounded-sm ${
                  isActive ? 'text-[#E8EBF0]' : 'text-[#9AA3B2] hover:text-[#E8EBF0]'
                }`}
              >
                <span className="hidden sm:inline">{item.label}</span>
                <span className="sm:hidden">{item.shortLabel}</span>
                {isActive && (
                  <span
                    className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#E5A93C]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onDownload}
          disabled={downloading}
          className="inline-flex items-center gap-2 rounded-md bg-[#E5A93C] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0D0F12] transition-colors hover:bg-[#F0B84F] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D0F12]"
        >
          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">{downloading ? 'Packaging...' : 'Download Extension'}</span>
          <span className="sm:hidden">{downloading ? 'Saving...' : 'Download'}</span>
        </button>
      </div>
    </header>
  );
}
