import {
  Check,
  Clock,
  FolderOpen,
  History,
  Maximize2,
  Minimize2,
  Moon,
  Pin,
  Search,
  ShieldCheck,
  Sun,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {DataManagerModal} from './components/DataManagerModal';
import {DesktopSetupModal} from './components/DesktopSetupModal';
import {FolderRow} from './components/FolderRow';
import {PWAInstallButton} from './components/PWAInstallButton';
import {DEFAULT_BASE_PATH, PRESET_FOLDERS} from './data/presetFolders';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {
  DirectoryHandleLike,
  loadDirectoryHandle,
  pickAndScanDirectory,
  readSubfoldersFromHandle,
  supportsDirectoryPicker,
} from './utils/directoryHandleDb';
import {
  FolderEntry,
  SearchMatch,
  SortMode,
  buildWindowsPath,
  searchFolders,
} from './utils/folderParser';
import {
  RecentFolderItem,
  RecentQueryItem,
  ThemeMode,
  loadBasePath,
  loadCompactMode,
  loadFolders,
  loadPinnedIds,
  loadRecentFolders,
  loadRecentQueries,
  loadSortBy,
  loadTheme,
  saveBasePath,
  saveCompactMode,
  saveFolders,
  savePinnedIds,
  saveRecentFolders,
  saveRecentQueries,
  saveSortBy,
  saveTheme,
} from './utils/storage';

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export default function App() {
  const [folders, setFolders] = useState<FolderEntry[]>(() => loadFolders());
  const [basePath, setBasePath] = useState<string>(() => loadBasePath());
  const [recentQueries, setRecentQueries] = useState<RecentQueryItem[]>(() => loadRecentQueries());
  const [recentFolders, setRecentFolders] = useState<RecentFolderItem[]>(() => loadRecentFolders());
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => loadPinnedIds());
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [compactMode, setCompactMode] = useState<boolean>(() => loadCompactMode());
  const [sortBy, setSortBy] = useState<SortMode>(() => loadSortBy());

  const [query, setQuery] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [viewFilter, setViewFilter] = useState<'all' | 'pinned'>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [copiedInfo, setCopiedInfo] = useState<{id: string; path: string} | null>(null);
  const [savedHandle, setSavedHandle] = useState<DirectoryHandleLike | null>(null);

  const [isDataModalOpen, setIsDataModalOpen] = useState(false);
  const [isSetupModalOpen, setIsSetupModalOpen] = useState(false);

  const isOnline = useOnlineStatus();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  // Load persisted directory handle (if previously linked via Chrome/Edge)
  useEffect(() => {
    loadDirectoryHandle().then((h) => {
      if (h) setSavedHandle(h);
    });
  }, []);

  // Global keyboard shortcuts (Ctrl+K or / to focus search)
  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }
      if (
        e.key === '/' &&
        !isDataModalOpen &&
        !isSetupModalOpen &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [isDataModalOpen, isSetupModalOpen]);

  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    for (const f of folders) {
      if (f.yearGroup) set.add(f.yearGroup);
    }
    const years = Array.from(set).sort((a, b) => {
      if (a === 'Khusus') return 1;
      if (b === 'Khusus') return -1;
      if (a === 'Lainnya') return 1;
      if (b === 'Lainnya') return -1;
      return b.localeCompare(a);
    });
    return years;
  }, [folders]);

  const matches = useMemo(
    () =>
      searchFolders(folders, query, {
        yearFilter,
        onlyPinned: viewFilter === 'pinned',
        pinnedIds: pinnedSet,
        sortBy,
      }),
    [folders, query, yearFilter, viewFilter, pinnedSet, sortBy]
  );

  // Reset highlighted keyboard index when results change
  useEffect(() => {
    setActiveIndex(0);
  }, [query, yearFilter, viewFilter, sortBy, folders.length]);

  const recordQueryHistory = useCallback((rawQuery: string) => {
    const clean = rawQuery.trim();
    if (clean.length < 2) return;
    setRecentQueries((prev) => {
      const filtered = prev.filter((q) => q.query.toLowerCase() !== clean.toLowerCase());
      const next = [{query: clean, timestamp: Date.now()}, ...filtered].slice(0, 8);
      saveRecentQueries(next);
      return next;
    });
  }, []);

  // Auto-save meaningful search query after brief typing pause
  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 2) return;
    const timer = window.setTimeout(() => {
      recordQueryHistory(clean);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [query, recordQueryHistory]);

  const handleCopyPath = useCallback(
    async (match: SearchMatch) => {
      const fullPath = buildWindowsPath(basePath, match.entry.rawName);
      await copyTextToClipboard(fullPath);

      if (query.trim().length >= 2) {
        recordQueryHistory(query);
      }

      setRecentFolders((prev) => {
        const filtered = prev.filter((item) => item.id !== match.entry.id);
        const next: RecentFolderItem[] = [
          {
            id: match.entry.id,
            rawName: match.entry.rawName,
            name: match.entry.name,
            code: match.entry.code,
            accessedAt: Date.now(),
          },
          ...filtered,
        ].slice(0, 8);
        saveRecentFolders(next);
        return next;
      });

      setCopiedInfo({id: match.entry.id, path: fullPath});
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedInfo(null);
      }, 3200);
    },
    [basePath, query, recordQueryHistory]
  );

  const handleTogglePin = useCallback((id: string) => {
    setPinnedIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [id, ...prev];
      savePinnedIds(next);
      return next;
    });
  }, []);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (matches.length > 0) {
        setActiveIndex((prev) => (prev + 1) % matches.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (matches.length > 0) {
        setActiveIndex((prev) => (prev - 1 + matches.length) % matches.length);
      }
    } else if (e.key === 'Enter') {
      if (matches[activeIndex]) {
        e.preventDefault();
        handleCopyPath(matches[activeIndex]);
      }
    } else if (e.key === 'Escape') {
      if (query) {
        e.preventDefault();
        setQuery('');
      }
    }
  };

  const handleUpdateFolders = useCallback((nextFolders: FolderEntry[]) => {
    setFolders(nextFolders);
    saveFolders(nextFolders);
  }, []);

  const handleSaveBasePath = useCallback((nextPath: string) => {
    setBasePath(nextPath);
    saveBasePath(nextPath);
  }, []);

  const handleResetAll = useCallback(() => {
    setFolders(PRESET_FOLDERS);
    saveFolders(PRESET_FOLDERS);
    setBasePath(DEFAULT_BASE_PATH);
    saveBasePath(DEFAULT_BASE_PATH);
    setQuery('');
    setYearFilter('all');
    setViewFilter('all');
  }, []);

  const handleQuickScanButton = async () => {
    if (savedHandle) {
      try {
        const entries = await readSubfoldersFromHandle(savedHandle);
        if (entries.length > 0) {
          handleUpdateFolders(entries);
          setCopiedInfo({
            id: '__sync__',
            path: `${entries.length} folder disinkronkan dari "${savedHandle.name}"`,
          });
          if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
          copyTimerRef.current = window.setTimeout(() => setCopiedInfo(null), 3200);
          return;
        }
      } catch {
        // Fall through to open Data Manager
      }
    }
    if (supportsDirectoryPicker()) {
      try {
        const {handle, entries} = await pickAndScanDirectory();
        if (entries.length > 0) {
          setSavedHandle(handle);
          handleUpdateFolders(entries);
          return;
        }
      } catch {
        // Open DataManagerModal for manual / fallback options
      }
    }
    setIsDataModalOpen(true);
  };

  const pinnedEntries = useMemo(
    () => folders.filter((f) => pinnedSet.has(f.id)),
    [folders, pinnedSet]
  );

  const handleClearRecentQueries = () => {
    setRecentQueries([]);
    saveRecentQueries([]);
  };

  const handleClearRecentFolders = () => {
    setRecentFolders([]);
    saveRecentFolders([]);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#111318] dark:text-slate-100">
      {/* Top Bar: strict 3-zone contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800/90 dark:bg-[#111318]/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 h-14">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => {
              setViewFilter('all');
              setYearFilter('all');
              setQuery('');
              searchInputRef.current?.focus();
            }}
            className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded"
          >
            Pencari Proyek M41
          </button>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setViewFilter('all')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                viewFilter === 'all'
                  ? 'border-amber-500 text-slate-900 dark:text-slate-100'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Direktori
            </button>
            <button
              type="button"
              onClick={() => setViewFilter('pinned')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                viewFilter === 'pinned'
                  ? 'border-amber-500 text-slate-900 dark:text-slate-100'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Disematkan
            </button>
            <button
              type="button"
              onClick={() => setIsDataModalOpen(true)}
              className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
            >
              Sumber Data
            </button>
            <button
              type="button"
              onClick={() => setIsSetupModalOpen(true)}
              className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
            >
              Pasang di PC
            </button>
          </nav>

          {/* Zone 3: 1 primary CTA button */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleQuickScanButton}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{savedHandle ? 'Sinkron Folder' : 'Scan Folder PC'}</span>
            </button>
          </div>
        </div>
      </header>

      <main
        className={`mx-auto px-4 sm:px-6 py-6 transition-all duration-150 ${
          compactMode ? 'max-w-2xl' : 'max-w-6xl'
        }`}
      >
        {/* Mobile quick nav row */}
        <div className="mb-4 grid grid-cols-4 gap-1.5 md:hidden text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setViewFilter('all')}
            className={`rounded-md px-2 py-2 text-center truncate ${
              viewFilter === 'all'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'bg-slate-200/70 text-slate-700 dark:bg-[#181B22] dark:text-slate-300'
            }`}
          >
            Direktori
          </button>
          <button
            type="button"
            onClick={() => setViewFilter('pinned')}
            className={`rounded-md px-2 py-2 text-center truncate ${
              viewFilter === 'pinned'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'bg-slate-200/70 text-slate-700 dark:bg-[#181B22] dark:text-slate-300'
            }`}
          >
            Disematkan
          </button>
          <button
            type="button"
            onClick={() => setIsDataModalOpen(true)}
            className="rounded-md bg-slate-200/70 px-2 py-2 text-center truncate text-slate-700 dark:bg-[#181B22] dark:text-slate-300"
          >
            Sumber
          </button>
          <button
            type="button"
            onClick={() => setIsSetupModalOpen(true)}
            className="rounded-md bg-slate-200/70 px-2 py-2 text-center truncate text-slate-700 dark:bg-[#181B22] dark:text-slate-300"
          >
            Pasang PC
          </button>
        </div>

        {/* Focal Anchor: Instant Name Search Bar */}
        <section aria-label="Pencarian cepat folder proyek" className="mb-5">
          <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 dark:border-slate-800 dark:bg-[#181B22]">
            <label htmlFor="folder-search-input" className="sr-only">
              Cari folder berdasarkan nama proyek atau klien
            </label>
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3.5 h-5 w-5 text-amber-500"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                id="folder-search-input"
                type="text"
                role="searchbox"
                inputMode="search"
                autoComplete="off"
                spellCheck={false}
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Ketik nama proyek atau klien (contoh: Indofood, Nabati, Mie Gacoan, Cimory)..."
                className="h-12 w-full rounded-lg border border-slate-200 bg-slate-50 pl-11 pr-24 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-[#111318] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-500 dark:focus:bg-[#0D0F14]"
              />
              <div className="absolute right-2.5 flex items-center gap-1.5">
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Bersihkan kata kunci pencarian"
                    className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                <kbd className="hidden sm:inline-block rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-500 dark:border-slate-700 dark:bg-[#181B22] dark:text-slate-400">
                  Ctrl+K
                </kbd>
              </div>
            </div>

            {/* Workspace Filter & View Controls */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                aria-label="Filter tahun folder"
                className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#111318]"
              >
                <button
                  type="button"
                  onClick={() => setYearFilter('all')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    yearFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-[#222630] dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  Semua
                </button>
                {availableYears.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setYearFilter(yr)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                      yearFilter === yr
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#222630] dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {yr}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <PWAInstallButton />

                <select
                  aria-label="Urutkan daftar folder"
                  value={sortBy}
                  onChange={(e) => {
                    const next = e.target.value as SortMode;
                    setSortBy(next);
                    saveSortBy(next);
                  }}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-amber-500 focus:outline-none dark:border-slate-700/80 dark:bg-[#111318] dark:text-slate-200"
                >
                  <option value="name-asc">Urut: Nama (A–Z)</option>
                  <option value="name-desc">Urut: Nama (Z–A)</option>
                  <option value="code-desc">Urut: Kode Terbaru</option>
                  <option value="modified-desc">Urut: Terakhir Diubah</option>
                </select>

                <button
                  type="button"
                  onClick={() => {
                    const next = !compactMode;
                    setCompactMode(next);
                    saveCompactMode(next);
                  }}
                  title={compactMode ? 'Buka tampilan lengkap' : 'Mode Widget Ringkas'}
                  aria-label={compactMode ? 'Ubah ke tampilan lengkap' : 'Ubah ke mode widget ringkas'}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-[#111318] dark:text-slate-200 dark:hover:bg-[#1E222B] whitespace-nowrap shrink-0"
                >
                  {compactMode ? (
                    <>
                      <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Penuh</span>
                    </>
                  ) : (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Ringkas</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                  aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                  title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-[#111318] dark:text-slate-200 dark:hover:bg-[#1E222B]"
                >
                  {theme === 'dark' ? (
                    <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {/* Compact Mode inline recent history strip */}
            {compactMode && recentQueries.length > 0 && !query && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                  Terakhir:
                </span>
                {recentQueries.slice(0, 5).map((item) => (
                  <button
                    key={item.query}
                    type="button"
                    onClick={() => {
                      setQuery(item.query);
                      searchInputRef.current?.focus();
                    }}
                    className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-amber-500/15 hover:text-amber-700 dark:bg-[#111318] dark:text-slate-300 dark:hover:bg-amber-500/15 dark:hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
                  >
                    {item.query}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Main Grid: Directory Results + Quick History Sidebar */}
        <div
          className={
            compactMode
              ? 'space-y-4'
              : 'grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start'
          }
        >
          {/* Directory Results Panel */}
          <section
            aria-label="Daftar hasil pencarian folder"
            className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#181B22]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#14171D] dark:text-slate-400">
              <div className="flex items-center gap-2">
                <span data-testid="result-count" className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                  {matches.length} folder
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {query.trim()
                    ? `Hasil pencarian "${query.trim()}"`
                    : viewFilter === 'pinned'
                      ? 'Menampilkan folder disematkan'
                      : 'Diurutkan berdasarkan nama'}
                </span>
              </div>
              <span
                title={basePath}
                className="max-w-[260px] sm:max-w-[360px] truncate font-mono text-[11px] text-slate-500 dark:text-slate-400"
              >
                {basePath}
              </span>
            </div>

            {matches.length > 0 ? (
              <div data-testid="folder-list" className="max-h-[64vh] overflow-y-auto">
                {matches.map((match, idx) => (
                  <FolderRow
                    key={match.entry.id}
                    match={match}
                    isActive={idx === activeIndex}
                    isCopied={copiedInfo?.id === match.entry.id}
                    isPinned={pinnedSet.has(match.entry.id)}
                    fullPath={buildWindowsPath(basePath, match.entry.rawName)}
                    onCopyPath={handleCopyPath}
                    onTogglePin={handleTogglePin}
                  />
                ))}
              </div>
            ) : (
              <div data-testid="empty-state" className="px-6 py-14 text-center">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {viewFilter === 'pinned' && pinnedIds.length === 0
                    ? 'Belum ada folder yang disematkan'
                    : `Tidak ditemukan folder untuk "${query || yearFilter}"`}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {viewFilter === 'pinned' && pinnedIds.length === 0
                    ? 'Klik ikon pin pada folder mana saja untuk menaruhnya di akses cepat.'
                    : 'Coba ketik sebagian nama klien/proyek, ubah filter tahun, atau tambahkan folder baru.'}
                </p>
                <div className="mt-4 flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setYearFilter('all');
                      setViewFilter('all');
                      searchInputRef.current?.focus();
                    }}
                    className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                  >
                    Reset Pencarian
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsDataModalOpen(true)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Tambah Folder
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Right Sidebar: Recent Search History, Recent Folders, Pinned & Local Storage */}
          {!compactMode && (
            <aside aria-label="Riwayat dan akses cepat" className="space-y-4">
              {/* Recent Search History */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#181B22]">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <History className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                    <span>Riwayat Pencarian Terakhir</span>
                  </h2>
                  {recentQueries.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearRecentQueries}
                      aria-label="Hapus semua riwayat pencarian"
                      className="text-[11px] text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
                    >
                      Hapus
                    </button>
                  )}
                </div>

                {recentQueries.length > 0 ? (
                  <ul data-testid="recent-queries-list" className="mt-3 space-y-1">
                    {recentQueries.map((item) => (
                      <li key={item.query}>
                        <button
                          type="button"
                          onClick={() => {
                            setViewFilter('all');
                            setYearFilter('all');
                            setQuery(item.query);
                            searchInputRef.current?.focus();
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#222630] transition-colors"
                        >
                          <span className="truncate font-medium">{item.query}</span>
                          <span className="ml-2 shrink-0 text-[11px] text-slate-400">Cari</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Ketik nama proyek untuk menyimpan riwayat pencarian agar bisa diakses ulang dengan satu klik.
                  </p>
                )}
              </section>

              {/* Recently Accessed Folders */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#181B22]">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <Clock className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                    <span>Baru Disalin / Dibuka</span>
                  </h2>
                  {recentFolders.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearRecentFolders}
                      aria-label="Hapus daftar folder baru dibuka"
                      className="text-[11px] text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {recentFolders.length > 0 ? (
                  <ul data-testid="recent-folders-list" className="mt-3 space-y-1.5">
                    {recentFolders.map((item) => {
                      const entry = folders.find((f) => f.id === item.id);
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => {
                              if (entry) {
                                handleCopyPath({
                                  entry,
                                  score: 0,
                                  nameRanges: [],
                                  codeRanges: [],
                                  matchedIn: 'none',
                                });
                              }
                            }}
                            className="flex w-full flex-col rounded-lg border border-slate-200/70 px-2.5 py-2 text-left hover:border-amber-500/50 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-amber-500/40 dark:hover:bg-[#222630] transition-colors"
                          >
                            <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                              {item.name}
                            </span>
                            <span className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {item.code || 'Folder Sistem'} · Salin ulang
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Folder yang Anda klik atau salin path-nya akan muncul di sini untuk akses cepat berikutnya.
                  </p>
                )}
              </section>

              {/* Pinned Folders */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#181B22]">
                <h2 className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <Pin className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                  <span>Folder Disematkan</span>
                </h2>
                {pinnedEntries.length > 0 ? (
                  <ul data-testid="pinned-folders-list" className="mt-3 space-y-1">
                    {pinnedEntries.map((entry) => (
                      <li key={entry.id}>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyPath({
                              entry,
                              score: 0,
                              nameRanges: [],
                              codeRanges: [],
                              matchedIn: 'none',
                            })
                          }
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-[#222630] transition-colors"
                        >
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                            {entry.name}
                          </span>
                          <span className="ml-2 shrink-0 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {entry.code || 'Khusus'}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Belum ada sematan. Klik ikon pin pada proyek penting agar selalu berada di atas.
                  </p>
                )}
              </section>

              {/* Local Data Security Info */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#181B22]">
                <h2 className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  <span>Penyimpanan Lokal Aman</span>
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Seluruh indeks (<span className="font-semibold text-slate-700 dark:text-slate-300 tabular-nums">{folders.length}</span> folder) dan riwayat pencarian tersimpan lokal di perangkat Anda.
                </p>
                <div className="mt-3 flex items-center gap-3 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setIsDataModalOpen(true)}
                    className="text-amber-600 hover:underline dark:text-amber-400"
                  >
                    Kelola Data
                  </button>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                  <button
                    type="button"
                    onClick={() => setIsSetupModalOpen(true)}
                    className="text-slate-600 hover:underline dark:text-slate-300"
                  >
                    Unduh Widget PC
                  </button>
                </div>
              </section>
            </aside>
          )}
        </div>
      </main>

      {/* Path Copied Notification Toast */}
      {copiedInfo && (
        <div
          role="status"
          aria-live="polite"
          data-testid="copy-toast"
          className="fixed bottom-4 right-4 z-40 flex max-w-md items-center gap-2.5 rounded-xl border border-emerald-300 bg-white px-4 py-3 text-xs shadow-lg dark:border-emerald-500/40 dark:bg-[#181B22]"
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {copiedInfo.id === '__sync__' ? 'Sinkronisasi Selesai' : 'Path Folder Disalin'}
            </p>
            <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {copiedInfo.path}
            </p>
          </div>
        </div>
      )}

      {/* Offline Status Notice */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-[#181B22] dark:text-amber-300"
        >
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Mode Offline — Data lokal tetap aktif.</span>
        </div>
      )}

      <DataManagerModal
        isOpen={isDataModalOpen}
        onClose={() => setIsDataModalOpen(false)}
        folders={folders}
        basePath={basePath}
        savedHandle={savedHandle}
        onSaveBasePath={handleSaveBasePath}
        onUpdateFolders={handleUpdateFolders}
        onHandleChanged={setSavedHandle}
        onResetAll={handleResetAll}
      />

      <DesktopSetupModal
        isOpen={isSetupModalOpen}
        onClose={() => setIsSetupModalOpen(false)}
        basePath={basePath}
        folders={folders}
      />
    </div>
  );
}
