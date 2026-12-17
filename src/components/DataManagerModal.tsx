import {
  CheckCircle2,
  ClipboardPaste,
  Download,
  FolderOpen,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {DEFAULT_BASE_PATH, PRESET_FOLDERS} from '../data/presetFolders';
import {
  clearDirectoryHandle,
  DirectoryHandleLike,
  pickAndScanDirectory,
  readSubfoldersFromHandle,
  supportsDirectoryPicker,
} from '../utils/directoryHandleDb';
import {
  FolderEntry,
  mergeFolderLists,
  parseBulkFolderInput,
  parseFolderName,
} from '../utils/folderParser';

interface DataManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  folders: FolderEntry[];
  basePath: string;
  savedHandle: DirectoryHandleLike | null;
  onSaveBasePath: (nextPath: string) => void;
  onUpdateFolders: (nextFolders: FolderEntry[]) => void;
  onHandleChanged: (handle: DirectoryHandleLike | null) => void;
  onResetAll: () => void;
}

type TabId = 'pc-scan' | 'manual' | 'backup';

export const DataManagerModal: React.FC<DataManagerModalProps> = ({
  isOpen,
  onClose,
  folders,
  basePath,
  savedHandle,
  onSaveBasePath,
  onUpdateFolders,
  onHandleChanged,
  onResetAll,
}) => {
  const [activeTab, setActiveTab] = useState<TabId>('pc-scan');
  const [singleInput, setSingleInput] = useState('');
  const [singleError, setSingleError] = useState('');
  const [bulkInput, setBulkInput] = useState('');
  const [bulkError, setBulkError] = useState('');
  const [basePathDraft, setBasePathDraft] = useState(basePath);
  const [scanStatus, setScanStatus] = useState<{type: 'ok' | 'err'; msg: string} | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  useEffect(() => {
    setBasePathDraft(basePath);
  }, [basePath]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const parsedBulkPreview = useMemo(() => {
    if (!bulkInput.trim()) return [];
    return parseBulkFolderInput(bulkInput, 'manual');
  }, [bulkInput]);

  if (!isOpen) return null;

  const handleScanFolder = async () => {
    setScanStatus(null);
    setIsScanning(true);
    try {
      const {handle, folderName, entries} = await pickAndScanDirectory();
      if (entries.length === 0) {
        setScanStatus({
          type: 'err',
          msg: `Folder "${folderName}" tidak memiliki subfolder proyek.`,
        });
      } else {
        onHandleChanged(handle);
        onUpdateFolders(entries);
        setScanStatus({
          type: 'ok',
          msg: `Berhasil memuat ${entries.length} subfolder langsung dari "${folderName}".`,
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'AbortError'
          ? 'Pemilihan folder dibatalkan.'
          : err instanceof Error
            ? err.message
            : 'Gagal membaca folder PC.';
      setScanStatus({type: 'err', msg});
    } finally {
      setIsScanning(false);
    }
  };

  const handleResyncHandle = async () => {
    if (!savedHandle) return;
    setScanStatus(null);
    setIsScanning(true);
    try {
      const entries = await readSubfoldersFromHandle(savedHandle);
      onUpdateFolders(entries);
      setScanStatus({
        type: 'ok',
        msg: `Sinkronisasi ulang berhasil: ${entries.length} folder diperbarui dari "${savedHandle.name}".`,
      });
    } catch (err) {
      setScanStatus({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Gagal sinkronisasi ulang.',
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleDisconnectHandle = async () => {
    await clearDirectoryHandle();
    onHandleChanged(null);
    setScanStatus({type: 'ok', msg: 'Tautan folder PC dilepas. Data tersimpan tetap aman di lokal.'});
  };

  const handleAddSingle = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = singleInput.trim();
    if (!trimmed) {
      setSingleError('Masukkan nama folder atau kode + nama terlebih dahulu.');
      return;
    }
    setSingleError('');
    const parsed = parseFolderName(trimmed, '', 'manual');
    const next = mergeFolderLists(folders, [parsed]);
    onUpdateFolders(next);
    setSingleInput('');
    setScanStatus({
      type: 'ok',
      msg: `Folder "${parsed.name}" ditambahkan ke indeks lokal.`,
    });
  };

  const handleImportBulk = (replaceAll: boolean) => {
    if (!bulkInput.trim()) {
      setBulkError('Tempel daftar folder terlebih dahulu sebelum mengimpor.');
      return;
    }
    const parsed = parseBulkFolderInput(bulkInput, 'manual');
    if (parsed.length === 0) {
      setBulkError('Tidak ada nama folder valid yang terbaca.');
      return;
    }
    setBulkError('');
    const next = replaceAll ? parsed : mergeFolderLists(folders, parsed);
    onUpdateFolders(next);
    setBulkInput('');
    setScanStatus({
      type: 'ok',
      msg: `${parsed.length} folder berhasil ${replaceAll ? 'menggantikan daftar' : 'ditambahkan ke indeks lokal'}.`,
    });
  };

  const handleSaveBasePath = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = basePathDraft.trim() || DEFAULT_BASE_PATH;
    onSaveBasePath(cleaned);
    setBasePathDraft(cleaned);
    setScanStatus({type: 'ok', msg: 'Lokasi folder induk berhasil disimpan.'});
  };

  const handleExportJson = () => {
    const payload = JSON.stringify({basePath, folders}, null, 2);
    const blob = new Blob([payload], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pencari-proyek-m41-backup.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed.folders)) {
          onUpdateFolders(parsed.folders);
          if (typeof parsed.basePath === 'string' && parsed.basePath.trim()) {
            onSaveBasePath(parsed.basePath);
          }
          setScanStatus({
            type: 'ok',
            msg: `Cadangan dipulihkan (${parsed.folders.length} folder).`,
          });
        } else {
          setScanStatus({type: 'err', msg: 'Format file JSON cadangan tidak valid.'});
        }
      } catch {
        setScanStatus({type: 'err', msg: 'Gagal membaca file JSON.'});
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDeleteFolder = (id: string) => {
    onUpdateFolders(folders.filter((f) => f.id !== id));
  };

  const canPickDir = supportsDirectoryPicker();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-manager-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#161920]">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 id="data-manager-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Kelola Sumber Data & Folder PC
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Semua data folder dan riwayat disimpan aman di perangkat ini tanpa dikirim ke server.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kelola sumber data"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex gap-1 border-b border-slate-200 bg-slate-50 px-6 py-2 dark:border-slate-800 dark:bg-[#111318]">
          <button
            type="button"
            onClick={() => setActiveTab('pc-scan')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'pc-scan'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#222630] dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Scan Folder PC
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('manual')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'manual'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#222630] dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Tambah & Tempel Daftar
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'backup'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#222630] dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Lokasi Drive & Cadangan
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {scanStatus && (
            <div
              role="status"
              className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
                scanStatus.type === 'ok'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                  : 'border-red-300 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{scanStatus.msg}</span>
            </div>
          )}

          {activeTab === 'pc-scan' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#111318]">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Hubungkan Langsung ke Google Drive (G:) atau Folder PC
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Pilih folder <span className="font-mono text-slate-800 dark:text-slate-200">mulia41-2026</span> di komputer kantor agar seluruh daftar proyek terbaca otomatis dan dapat disinkronkan ulang dengan satu klik.
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!canPickDir || isScanning}
                    onClick={handleScanFolder}
                    className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors"
                  >
                    <FolderOpen className="h-4 w-4" aria-hidden="true" />
                    <span>{isScanning ? 'Membaca Folder...' : 'Pilih Folder di PC'}</span>
                  </button>

                  {savedHandle && (
                    <>
                      <button
                        type="button"
                        disabled={isScanning}
                        onClick={handleResyncHandle}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1E222B] dark:text-slate-200 dark:hover:bg-[#262B36]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sinkron Ulang ({savedHandle.name})</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDisconnectHandle}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
                      >
                        Lepas Tautan
                      </button>
                    </>
                  )}
                </div>

                {!canPickDir && (
                  <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
                    Browser Anda belum mendukung akses folder langsung. Gunakan Google Chrome / Microsoft Edge di PC Windows, atau gunakan tab <strong>Tambah &amp; Tempel Daftar</strong>.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Daftar Terindeks Saat Ini (<span className="tabular-nums">{folders.length}</span> folder)
                  </span>
                </div>
                <div className="max-h-52 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {folders.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate block">
                          {item.name}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {item.rawName}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteFolder(item.id)}
                        aria-label={`Hapus ${item.name} dari daftar`}
                        className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'manual' && (
            <div className="space-y-6">
              <form onSubmit={handleAddSingle} className="space-y-2.5">
                <label
                  htmlFor="single-folder-input"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  Tambah Satu Folder Proyek
                </label>
                <div className="flex gap-2">
                  <input
                    id="single-folder-input"
                    type="text"
                    value={singleInput}
                    onChange={(e) => {
                      setSingleInput(e.target.value);
                      if (singleError) setSingleError('');
                    }}
                    placeholder="Contoh: 26-0030 - Astra Honda Motor Cikarang (SD)"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#111318] dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Tambah</span>
                  </button>
                </div>
                {singleError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{singleError}</p>
                )}
              </form>

              <div className="border-t border-slate-200 pt-5 dark:border-slate-800 space-y-2.5">
                <label
                  htmlFor="bulk-folder-input"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  Tempel Banyak Folder Sekaligus (Copy as Path / Output <code className="font-mono">dir /b</code>)
                </label>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Di Windows Explorer, blok semua folder (Ctrl+A), klik <strong>Copy path</strong>, lalu tempel di bawah ini.
                </p>
                <textarea
                  id="bulk-folder-input"
                  rows={5}
                  value={bulkInput}
                  onChange={(e) => {
                    setBulkInput(e.target.value);
                    if (bulkError) setBulkError('');
                  }}
                  placeholder={'"G:\\Shared drives\\DRAWING M41\\mulia41-2026\\26-0030 - Astra Honda Motor"\n26-0031 - Mayora Indah Tbk (SD)'}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#111318] dark:text-slate-100"
                />
                {bulkError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{bulkError}</p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Terbaca: {parsedBulkPreview.length} folder unik
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleImportBulk(false)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1E222B] dark:text-slate-200 dark:hover:bg-[#262B36]"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Gabungkan ke Daftar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleImportBulk(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                    >
                      <span>Ganti Semua Daftar</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'backup' && (
            <div className="space-y-6">
              <form onSubmit={handleSaveBasePath} className="space-y-2.5">
                <label
                  htmlFor="base-path-input"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  Lokasi Folder Induk di Komputer Kantor
                </label>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Path ini digabung otomatis saat Anda menekan tombol <strong>Salin Path</strong>.
                </p>
                <div className="flex gap-2">
                  <input
                    id="base-path-input"
                    type="text"
                    value={basePathDraft}
                    onChange={(e) => setBasePathDraft(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#111318] dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0"
                  >
                    Simpan Lokasi
                  </button>
                </div>
              </form>

              <div className="border-t border-slate-200 pt-5 dark:border-slate-800 space-y-3">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Cadangan & Pemulihan Data Lokal
                </h3>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1E222B] dark:text-slate-200 dark:hover:bg-[#262B36]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ekspor Cadangan (.json)</span>
                  </button>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1E222B] dark:text-slate-200 dark:hover:bg-[#262B36]">
                    <span>Impor Cadangan (.json)</span>
                    <input
                      type="file"
                      accept="application/json,.json"
                      onChange={handleImportJson}
                      className="sr-only"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      onResetAll();
                      setScanStatus({
                        type: 'ok',
                        msg: `Daftar dipulihkan ke ${PRESET_FOLDERS.length} folder bawaan mulia41-2026.`,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-300/80 px-3.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pulihkan Data Awal</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
