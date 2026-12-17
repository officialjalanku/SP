import {DEFAULT_BASE_PATH, PRESET_FOLDERS} from '../data/presetFolders';
import {FolderEntry, SortMode} from './folderParser';

const KEYS = {
  folders: 'm41_search_v1_folders',
  basePath: 'm41_search_v1_base_path',
  recentQueries: 'm41_search_v1_recent_queries',
  recentFolders: 'm41_search_v1_recent_folders',
  pinnedIds: 'm41_search_v1_pinned_ids',
  theme: 'm41_search_v1_theme',
  compactMode: 'm41_search_v1_compact_mode',
  sortBy: 'm41_search_v1_sort_by',
} as const;

export interface RecentQueryItem {
  query: string;
  timestamp: number;
}

export interface RecentFolderItem {
  id: string;
  rawName: string;
  name: string;
  code: string;
  accessedAt: number;
}

export type ThemeMode = 'dark' | 'light';

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadFolders(): FolderEntry[] {
  const stored = safeReadJson<FolderEntry[] | null>(KEYS.folders, null);
  if (Array.isArray(stored) && stored.length > 0) {
    return stored;
  }
  return PRESET_FOLDERS;
}

export function saveFolders(folders: FolderEntry[]): void {
  safeWriteJson(KEYS.folders, folders);
}

export function loadBasePath(): string {
  if (typeof window === 'undefined') return DEFAULT_BASE_PATH;
  try {
    const val = window.localStorage.getItem(KEYS.basePath);
    return val !== null && val.trim() ? val : DEFAULT_BASE_PATH;
  } catch {
    return DEFAULT_BASE_PATH;
  }
}

export function saveBasePath(basePath: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KEYS.basePath, basePath.trim() || DEFAULT_BASE_PATH);
  } catch {
    // ignore
  }
}

export function loadRecentQueries(): RecentQueryItem[] {
  const items = safeReadJson<RecentQueryItem[]>(KEYS.recentQueries, []);
  return Array.isArray(items) ? items : [];
}

export function saveRecentQueries(items: RecentQueryItem[]): void {
  safeWriteJson(KEYS.recentQueries, items.slice(0, 8));
}

export function loadRecentFolders(): RecentFolderItem[] {
  const items = safeReadJson<RecentFolderItem[]>(KEYS.recentFolders, []);
  return Array.isArray(items) ? items : [];
}

export function saveRecentFolders(items: RecentFolderItem[]): void {
  safeWriteJson(KEYS.recentFolders, items.slice(0, 8));
}

export function loadPinnedIds(): string[] {
  const items = safeReadJson<string[]>(KEYS.pinnedIds, []);
  return Array.isArray(items) ? items : [];
}

export function savePinnedIds(ids: string[]): void {
  safeWriteJson(KEYS.pinnedIds, ids);
}

export function loadTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const stored = window.localStorage.getItem(KEYS.theme);
    return stored === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme: ThemeMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KEYS.theme, theme);
  } catch {
    // ignore
  }
}

export function loadCompactMode(): boolean {
  return safeReadJson<boolean>(KEYS.compactMode, false);
}

export function saveCompactMode(compact: boolean): void {
  safeWriteJson(KEYS.compactMode, compact);
}

export function loadSortBy(): SortMode {
  const stored = safeReadJson<SortMode>(KEYS.sortBy, 'name-asc');
  const valid: SortMode[] = ['name-asc', 'name-desc', 'code-desc', 'modified-desc'];
  return valid.includes(stored) ? stored : 'name-asc';
}

export function saveSortBy(sortBy: SortMode): void {
  safeWriteJson(KEYS.sortBy, sortBy);
}
