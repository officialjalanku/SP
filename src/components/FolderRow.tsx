import {Check, Copy, Folder, FolderCog, Pin} from 'lucide-react';
import React from 'react';
import {SearchMatch} from '../utils/folderParser';
import {SearchHighlight} from './SearchHighlight';

interface FolderRowProps {
  match: SearchMatch;
  isActive: boolean;
  isCopied: boolean;
  isPinned: boolean;
  fullPath: string;
  onCopyPath: (match: SearchMatch) => void;
  onTogglePin: (id: string) => void;
}

export const FolderRow: React.FC<FolderRowProps> = ({
  match,
  isActive,
  isCopied,
  isPinned,
  fullPath,
  onCopyPath,
  onTogglePin,
}) => {
  const {entry, nameRanges, codeRanges} = match;

  return (
    <div
      data-testid="folder-row"
      aria-selected={isActive}
      className={`group flex items-center justify-between gap-4 px-4 py-3 border-b border-slate-200/80 dark:border-slate-800/80 transition-colors duration-150 ${
        isActive
          ? 'bg-amber-50/90 dark:bg-amber-500/10'
          : 'hover:bg-slate-100/80 dark:hover:bg-[#1E222B]'
      }`}
    >
      <button
        type="button"
        onClick={() => onCopyPath(match)}
        title={`Klik untuk menyalin path: ${fullPath}`}
        className="flex min-w-0 flex-1 items-center gap-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-md py-0.5"
      >
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
            entry.isSpecial
              ? 'border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700/70 dark:bg-slate-800/80 dark:text-slate-400'
              : 'border-amber-200/80 bg-amber-50 text-amber-600 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-400'
          }`}
        >
          {entry.isSpecial ? (
            <FolderCog className="h-4.5 w-4.5" aria-hidden="true" />
          ) : (
            <Folder className="h-4.5 w-4.5 fill-current/15" aria-hidden="true" />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2.5">
            <span className="truncate text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              <SearchHighlight text={entry.name} ranges={nameRanges} />
            </span>
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
              {entry.code ? (
                <SearchHighlight text={entry.code} ranges={codeRanges} />
              ) : (
                'Folder Sistem'
              )}
            </span>
            {entry.tag && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {entry.tag}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{entry.yearGroup}</span>
            {entry.modifiedAt && (
              <span className="hidden sm:inline-flex items-center gap-2">
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {entry.modifiedAt}
                </span>
              </span>
            )}
          </div>
        </div>
      </button>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => onTogglePin(entry.id)}
          aria-label={isPinned ? `Lepas sematan ${entry.name}` : `Sematkan ${entry.name}`}
          aria-pressed={isPinned}
          title={isPinned ? 'Lepas sematan' : 'Sematkan untuk akses cepat'}
          className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            isPinned
              ? 'border-amber-300 bg-amber-50 text-amber-600 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300'
              : 'border-transparent text-slate-400 hover:border-slate-200 hover:bg-white hover:text-slate-700 dark:text-slate-500 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Pin className={`h-4 w-4 ${isPinned ? 'fill-current' : ''}`} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onCopyPath(match)}
          aria-label={`Salin path ${entry.name}`}
          className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            isCopied
              ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-[#1E222B] dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-[#262B36]'
          }`}
        >
          {isCopied ? (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tersalin</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Salin Path</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
