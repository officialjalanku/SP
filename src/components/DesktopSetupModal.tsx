import {AppWindow, Download, FileCode2, Keyboard, Monitor, Terminal, X} from 'lucide-react';
import React, {useEffect} from 'react';
import {
  FolderEntry,
  generateWindowsBatLauncher,
  generateWindowsExeBuilderBat,
  generateWindowsWidgetHta,
} from '../utils/folderParser';
import {PWAInstallButton} from './PWAInstallButton';

interface DesktopSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  basePath: string;
  folders: FolderEntry[];
}

export const DesktopSetupModal: React.FC<DesktopSetupModalProps> = ({
  isOpen,
  onClose,
  basePath,
  folders,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], {type: mime});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="desktop-setup-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#161920]">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 id="desktop-setup-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Pasang Shortcut & Widget di PC / Laptop
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Pilih instalasi widget native Windows (.exe), aplikasi desktop, atau widget cepat.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan pasang di PC"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <section className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 dark:border-amber-500/30 dark:bg-amber-500/5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-3">
                <FileCode2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    1. Pembuat Aplikasi Widget Windows (.exe) — Tinggal Klik 2x
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Unduh installer pembuat otomatis (<span className="font-mono">Buat_Widget_M41_EXE.bat</span>). Saat dijalankan di laptop Windows 10/11, skrip ini otomatis mengompilasi aplikasi widget native <span className="font-mono">CariProyekM41.exe</span> memakai .NET bawaan Windows, membuat shortcut di Desktop, dan langsung membuka Explorer saat nama proyek dipilih.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    'Buat_Widget_M41_EXE.bat',
                    generateWindowsExeBuilderBat(basePath),
                    'text/plain'
                  )
                }
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Unduh Pembuat .exe</span>
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#111318]">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <Monitor className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    2. Aplikasi Desktop Browser (Chrome / Microsoft Edge)
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Pasang aplikasi ini ke Taskbar &amp; Desktop Windows sehingga berjalan ringan sebagai jendela desktop terpisah dan tetap aktif secara offline.
                  </p>
                </div>
              </div>
              <PWAInstallButton />
            </div>
            <div className="mt-3 border-t border-slate-200/80 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
              Jika tombol pasang otomatis belum muncul: klik menu <strong>⋮ (pojok kanan atas browser)</strong> → <strong>Apps / Simpan dan bagikan</strong> → <strong>Pasang halaman ini sebagai aplikasi</strong> → centang <em>Create Desktop Shortcut</em>.
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#111318]">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-3">
                <AppWindow className="mt-0.5 h-5 w-5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    3. Widget Desktop Windows (.hta)
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Simpan file ini di Desktop PC. Klik 2x untuk membuka widget pencarian ringan yang otomatis membaca <span className="font-mono">{basePath}</span> dan langsung membuka Windows Explorer saat diklik.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    'Cari_Proyek_M41_Widget.hta',
                    generateWindowsWidgetHta(basePath, folders),
                    'application/hta'
                  )
                }
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1E222B] dark:text-slate-200 dark:hover:bg-[#262B36] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Unduh Widget (.hta)</span>
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#111318]">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-3">
                <Terminal className="mt-0.5 h-5 w-5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    4. Pintasan Cepat Windows (.bat)
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Skrip ringan untuk langsung mencari nama folder secara live di drive dan membuka Explorer. Anda bisa menambahkan shortcut keyboard (mis. <kbd className="font-mono">Ctrl + Alt + M</kbd>) lewat Properties shortcut Windows.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    'Cari_Folder_M41.bat',
                    generateWindowsBatLauncher(basePath),
                    'text/plain'
                  )
                }
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1E222B] dark:text-slate-200 dark:hover:bg-[#262B36] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Unduh Skrip (.bat)</span>
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <Keyboard className="h-4 w-4 text-amber-500" aria-hidden="true" />
              <span>Pintasan Keyboard di Aplikasi</span>
            </div>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center justify-between border-b border-slate-200/70 pb-1.5 dark:border-slate-800/70">
                <span>Fokus kotak pencarian</span>
                <kbd className="font-mono text-slate-900 dark:text-slate-200">Ctrl + K / /</kbd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-200/70 pb-1.5 dark:border-slate-800/70">
                <span>Pindah pilihan folder</span>
                <kbd className="font-mono text-slate-900 dark:text-slate-200">↑ / ↓</kbd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-200/70 pb-1.5 dark:border-slate-800/70">
                <span>Salin path folder terpilih</span>
                <kbd className="font-mono text-slate-900 dark:text-slate-200">Enter</kbd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-200/70 pb-1.5 dark:border-slate-800/70">
                <span>Bersihkan ketikan</span>
                <kbd className="font-mono text-slate-900 dark:text-slate-200">Esc</kbd>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
