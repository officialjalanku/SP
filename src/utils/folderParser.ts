export type FolderSource = 'preset' | 'manual' | 'pc-scan';

export interface FolderEntry {
  id: string;
  rawName: string;
  code: string;
  name: string;
  tag: string;
  yearGroup: string;
  modifiedAt: string;
  isSpecial: boolean;
  source: FolderSource;
}

export type SortMode = 'name-asc' | 'name-desc' | 'code-desc' | 'modified-desc';

export interface SearchOptions {
  yearFilter?: string;
  onlyPinned?: boolean;
  pinnedIds?: Set<string>;
  sortBy?: SortMode;
}

export interface SearchMatch {
  entry: FolderEntry;
  score: number;
  nameRanges: Array<[number, number]>;
  codeRanges: Array<[number, number]>;
  matchedIn: 'name' | 'tag' | 'code' | 'none';
}

const CODE_PREFIX_REGEX = /^(\d{2}-[\dX]{3,5})\s*-\s*(.+)$/i;
const GENERIC_CODE_PREFIX_REGEX = /^([A-Z0-9]{2,8}-\d{2,6})\s*-\s*(.+)$/i;
const TRAILING_TAG_REGEX = /^(.*?)\s*\(([^()]{1,10})\)\s*$/;

export function normalizeId(rawName: string): string {
  return rawName.trim().toLowerCase();
}

export function deriveYearGroup(code: string, isSpecial: boolean): string {
  if (isSpecial) return 'Khusus';
  const match = code.match(/^(\d{2})-/);
  if (match) {
    return `20${match[1]}`;
  }
  return 'Lainnya';
}

export function parseFolderName(
  rawInput: string,
  modifiedAt = '',
  source: FolderSource = 'manual'
): FolderEntry {
  const rawName = rawInput.trim();
  const isSpecial = rawName.startsWith('!') || rawName.startsWith('_');

  let code = '';
  let rest = rawName;

  if (!isSpecial) {
    const m = rawName.match(CODE_PREFIX_REGEX) || rawName.match(GENERIC_CODE_PREFIX_REGEX);
    if (m) {
      code = m[1].toUpperCase();
      rest = m[2].trim();
    }
  }

  let name = rest;
  let tag = '';

  if (!isSpecial) {
    const tagMatch = rest.match(TRAILING_TAG_REGEX);
    if (tagMatch) {
      const candidateName = tagMatch[1].trim();
      const candidateTag = tagMatch[2].trim();
      // Treat concise uppercase/alphanumeric codes like (SD), (ASRS), (DDR), (SPK) as tags
      if (candidateName.length > 0 && /^[A-Z0-9/+&-]{1,8}$/.test(candidateTag)) {
        name = candidateName;
        tag = candidateTag;
      }
    }
  }

  return {
    id: normalizeId(rawName),
    rawName,
    code,
    name: name || rawName,
    tag,
    yearGroup: deriveYearGroup(code, isSpecial),
    modifiedAt: modifiedAt.trim(),
    isSpecial,
    source,
  };
}

export function parseBulkFolderInput(
  text: string,
  source: FolderSource = 'manual'
): FolderEntry[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const results: FolderEntry[] = [];

  for (const line of lines) {
    // Strip surrounding quotes from Windows "Copy as path"
    let cleaned = line.replace(/^["']+|["']+$/g, '').trim();
    // If full Windows/POSIX path was pasted, take the last folder segment
    cleaned = cleaned.replace(/[\\/]+$/, '');
    const lastSep = Math.max(cleaned.lastIndexOf('\\'), cleaned.lastIndexOf('/'));
    if (lastSep !== -1) {
      cleaned = cleaned.slice(lastSep + 1).trim();
    }

    if (!cleaned || cleaned === '.' || cleaned === '..') continue;
    const key = normalizeId(cleaned);
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(parseFolderName(cleaned, '', source));
  }

  return results;
}

export function mergeFolderLists(
  existing: FolderEntry[],
  incoming: FolderEntry[],
  replaceSameSource = false
): FolderEntry[] {
  const byId = new Map<string, FolderEntry>();
  for (const item of existing) {
    if (replaceSameSource && incoming.length > 0 && item.source === incoming[0].source) {
      continue;
    }
    byId.set(item.id, item);
  }
  for (const item of incoming) {
    const prev = byId.get(item.id);
    byId.set(item.id, {
      ...item,
      modifiedAt: item.modifiedAt || prev?.modifiedAt || '',
    });
  }
  return Array.from(byId.values());
}

function findSubstringRanges(haystack: string, tokens: string[]): Array<[number, number]> {
  const lower = haystack.toLowerCase();
  const ranges: Array<[number, number]> = [];

  for (const token of tokens) {
    if (!token) continue;
    let startIdx = 0;
    while (startIdx < lower.length) {
      const idx = lower.indexOf(token, startIdx);
      if (idx === -1) break;
      ranges.push([idx, idx + token.length]);
      startIdx = idx + token.length;
    }
  }

  if (ranges.length <= 1) return ranges;

  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Array<[number, number]> = [ranges[0]];
  for (let i = 1; i < ranges.length; i++) {
    const last = merged[merged.length - 1];
    const curr = ranges[i];
    if (curr[0] <= last[1]) {
      last[1] = Math.max(last[1], curr[1]);
    } else {
      merged.push(curr);
    }
  }
  return merged;
}

function fuzzySubsequenceRanges(haystack: string, query: string): Array<[number, number]> | null {
  const lowerH = haystack.toLowerCase();
  const lowerQ = query.toLowerCase().replace(/\s+/g, '');
  if (lowerQ.length < 2) return null;

  // Try matching compactly within any individual word first (e.g. "indfd" in "Indofood", "nbt" in "Nabati")
  const words = lowerH.split(/[\s\-_(),.]+/);
  let wordOffset = 0;
  for (const w of words) {
    const startPos = lowerH.indexOf(w, wordOffset);
    if (w.length >= lowerQ.length && startPos !== -1) {
      const indices: number[] = [];
      let qi = 0;
      for (let wi = 0; wi < w.length && qi < lowerQ.length; wi++) {
        if (w[wi] === lowerQ[qi]) {
          indices.push(startPos + wi);
          qi++;
        }
      }
      if (qi === lowerQ.length) {
        const span = indices[indices.length - 1] - indices[0] + 1;
        if (span <= Math.ceil(lowerQ.length * 2.2)) {
          const ranges: Array<[number, number]> = [];
          for (const idx of indices) {
            const last = ranges[ranges.length - 1];
            if (last && last[1] === idx) {
              last[1] = idx + 1;
            } else {
              ranges.push([idx, idx + 1]);
            }
          }
          return ranges;
        }
      }
      wordOffset = startPos + w.length;
    }
  }
  return null;
}

function parseIndoDateSortValue(dateStr: string): number {
  // Format: DD/MM/YYYY HH:mm
  const m = dateStr.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?/);
  if (!m) return 0;
  const [, dd, mm, yyyy, hh = '00', min = '00'] = m;
  return new Date(`${yyyy}-${mm}-${dd}T${hh}:${min}:00`).getTime() || 0;
}

function compareEntries(a: FolderEntry, b: FolderEntry, sortBy: SortMode): number {
  switch (sortBy) {
    case 'name-desc':
      return b.name.localeCompare(a.name, 'id', {sensitivity: 'base'});
    case 'code-desc': {
      const codeCmp = (b.code || '').localeCompare(a.code || '', 'id', {numeric: true});
      return codeCmp !== 0 ? codeCmp : a.name.localeCompare(b.name, 'id', {sensitivity: 'base'});
    }
    case 'modified-desc': {
      const diff = parseIndoDateSortValue(b.modifiedAt) - parseIndoDateSortValue(a.modifiedAt);
      return diff !== 0 ? diff : a.name.localeCompare(b.name, 'id', {sensitivity: 'base'});
    }
    case 'name-asc':
    default: {
      // Place special system folders (!M Service, _part) after project folders when browsing A-Z
      if (a.isSpecial !== b.isSpecial) {
        return a.isSpecial ? 1 : -1;
      }
      return a.name.localeCompare(b.name, 'id', {sensitivity: 'base'});
    }
  }
}

export function searchFolders(
  entries: FolderEntry[],
  query: string,
  options: SearchOptions = {}
): SearchMatch[] {
  const {
    yearFilter = 'all',
    onlyPinned = false,
    pinnedIds = new Set<string>(),
    sortBy = 'name-asc',
  } = options;

  const filtered = entries.filter((entry) => {
    if (onlyPinned && !pinnedIds.has(entry.id)) return false;
    if (yearFilter !== 'all' && entry.yearGroup !== yearFilter) return false;
    return true;
  });

  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery) {
    const sorted = [...filtered].sort((a, b) => compareEntries(a, b, sortBy));
    return sorted.map((entry) => ({
      entry,
      score: 0,
      nameRanges: [],
      codeRanges: [],
      matchedIn: 'none',
    }));
  }

  const tokens = cleanQuery.split(/\s+/).filter(Boolean);
  const matches: SearchMatch[] = [];

  for (const entry of filtered) {
    const nameLower = entry.name.toLowerCase();
    const tagLower = entry.tag.toLowerCase();
    const codeLower = entry.code.toLowerCase();
    const combinedLower = `${nameLower} ${tagLower} ${codeLower} ${entry.rawName.toLowerCase()}`;

    const allTokensMatch = tokens.every((tok) => combinedLower.includes(tok));
    let score = 0;
    let matchedIn: SearchMatch['matchedIn'] = 'none';
    let nameRanges: Array<[number, number]> = [];
    let codeRanges: Array<[number, number]> = [];

    if (allTokensMatch) {
      nameRanges = findSubstringRanges(entry.name, tokens);
      codeRanges = findSubstringRanges(entry.code, tokens);

      const allInName = tokens.every((tok) => nameLower.includes(tok));
      const allInTag = tokens.every((tok) => tagLower.includes(tok));

      if (nameLower === cleanQuery) {
        score += 1200;
        matchedIn = 'name';
      } else if (nameLower.startsWith(cleanQuery)) {
        score += 650;
        matchedIn = 'name';
      } else if (allInName) {
        score += 360;
        matchedIn = 'name';
        // Word-boundary start bonus
        const words = nameLower.split(/[\s\-_(),.]+/);
        for (const tok of tokens) {
          if (words.some((w) => w.startsWith(tok))) {
            score += 110;
          }
        }
      } else if (nameRanges.length > 0) {
        score += 220;
        matchedIn = 'name';
      } else if (allInTag || tokens.some((tok) => tagLower.includes(tok))) {
        score += 130;
        matchedIn = 'tag';
      } else {
        score += 70;
        matchedIn = 'code';
      }

      if (pinnedIds.has(entry.id)) {
        score += 25;
      }
    } else if (tokens.length === 1) {
      // Fuzzy fallback strictly on name so typos or abbreviations ("nbt", "indfd") still work
      const fuzzy = fuzzySubsequenceRanges(entry.name, cleanQuery);
      if (fuzzy) {
        score = 35;
        matchedIn = 'name';
        nameRanges = fuzzy;
      }
    }

    if (score > 0) {
      matches.push({
        entry,
        score,
        nameRanges,
        codeRanges,
        matchedIn,
      });
    }
  }

  matches.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.entry.name.localeCompare(b.entry.name, 'id', {sensitivity: 'base'});
  });

  return matches;
}

export function buildWindowsPath(basePath: string, rawName: string): string {
  const cleanBase = basePath.trim().replace(/[\\/]+$/, '');
  if (!cleanBase) return rawName;
  const separator = cleanBase.includes('/') && !cleanBase.includes('\\') ? '/' : '\\';
  return `${cleanBase}${separator}${rawName}`;
}

export function generateWindowsBatLauncher(basePath: string): string {
  const cleanBase = basePath.trim().replace(/[\\/]+$/, '') || 'G:\\Shared drives\\DRAWING M41\\mulia41-2026';
  return `@echo off
setlocal enabledelayedexpansion
title Pencari Folder M41 - Cari Berdasarkan Nama
color 0F

:SEARCH
cls
echo ============================================================
echo   PENCARI PROYEK M41 (Cari Cepat Berdasarkan Nama Folder)
echo   Lokasi: ${cleanBase}
echo ============================================================
echo.
set "keyword="
set /p "keyword=Ketik nama proyek/klien (kosong = keluar): "
if "%keyword%"=="" exit /b

echo.
echo Hasil pencarian untuk "%keyword%":
echo ------------------------------------------------------------
set count=0
for /f "delims=" %%F in ('dir /b /ad "${cleanBase}" 2^>nul ^| findstr /i "%keyword%"') do (
    set /a count+=1
    set "folder[!count!]=%%F"
    echo   [!count!] %%F
)

if !count!==0 (
    echo   Tidak ditemukan folder dengan kata kunci "%keyword%".
    echo.
    pause
    goto SEARCH
)

if !count!==1 (
    echo.
    echo Membuka folder: !folder[1]!
    start "" explorer.exe "${cleanBase}\\!folder[1]!"
    timeout /t 1 >nul
    goto SEARCH
)

echo.
set "pick="
set /p "pick=Pilih nomor folder (1-!count!, Enter = cari ulang): "
if "%pick%"=="" goto SEARCH
if defined folder[%pick%] (
    start "" explorer.exe "${cleanBase}\\!folder[%pick%]!"
)
goto SEARCH
`;
}

export function generateWindowsWidgetHta(basePath: string, entries: FolderEntry[]): string {
  const cleanBase = (basePath.trim().replace(/[\\/]+$/, '') || 'G:\\Shared drives\\DRAWING M41\\mulia41-2026')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"');
  const serializedEntries = JSON.stringify(
    entries.map((e) => ({rawName: e.rawName, code: e.code, name: e.name, tag: e.tag}))
  ).replace(/<\/script>/gi, '<\\/script>');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Pencari Proyek M41</title>
<HTA:APPLICATION
  ID="CariProyekM41"
  APPLICATIONNAME="Pencari Proyek M41"
  BORDER="thin"
  CAPTION="yes"
  MAXIMIZEBUTTON="yes"
  MINIMIZEBUTTON="yes"
  SCROLL="no"
  SINGLEINSTANCE="yes"
  WINDOWSTATE="normal"
/>
<style>
  * { box-sizing: border-box; font-family: "Segoe UI", Tahoma, sans-serif; }
  body { margin: 0; background: #111318; color: #f3f4f6; padding: 16px; }
  h1 { margin: 0 0 4px 0; font-size: 16px; font-weight: 600; color: #fbbf24; }
  .sub { font-size: 12px; color: #9ca3af; margin-bottom: 12px; word-break: break-all; }
  input {
    width: 100%; padding: 10px 12px; font-size: 14px; color: #fff;
    background: #181b22; border: 1px solid #374151; border-radius: 6px; outline: none;
  }
  input:focus { border-color: #f59e0b; }
  .list { margin-top: 10px; height: 380px; overflow-y: auto; border: 1px solid #1f2937; border-radius: 6px; background: #151820; }
  .row {
    padding: 9px 12px; border-bottom: 1px solid #1f2937; cursor: pointer;
    display: flex; justify-content: space-between; align-items: center;
  }
  .row:hover { background: #222630; }
  .name { font-size: 13px; font-weight: 600; color: #f9fafb; }
  .code { font-family: Consolas, monospace; font-size: 12px; color: #9ca3af; }
  .hint { margin-top: 8px; font-size: 11px; color: #9ca3af; }
</style>
</head>
<body>
  <h1>Pencari Proyek M41</h1>
  <div class="sub" id="baseLabel"></div>
  <input id="q" type="text" placeholder="Ketik nama proyek atau klien (contoh: Indofood, Nabati, Cimory)..." autofocus />
  <div class="list" id="list"></div>
  <div class="hint">Klik folder untuk langsung membuka di Windows Explorer.</div>

<script>
  window.resizeTo(680, 560);
  var BASE_PATH = "${cleanBase}";
  var DATA = ${serializedEntries};
  document.getElementById("baseLabel").innerText = BASE_PATH;

  function loadLiveDrive() {
    try {
      var fso = new ActiveXObject("Scripting.FileSystemObject");
      if (fso.FolderExists(BASE_PATH)) {
        var folder = fso.GetFolder(BASE_PATH);
        var fc = new Enumerator(folder.SubFolders);
        var live = [];
        for (; !fc.atEnd(); fc.moveNext()) {
          var raw = fc.item().Name;
          var m = raw.match(/^(\\d{2}-[\\dX]{3,5})\\s*-\\s*(.+)$/i);
          live.push({
            rawName: raw,
            code: m ? m[1] : "",
            name: m ? m[2] : raw,
            tag: ""
          });
        }
        if (live.length > 0) DATA = live;
      }
    } catch (e) {}
  }

  function openFolder(rawName) {
    try {
      var shell = new ActiveXObject("WScript.Shell");
      shell.Run('explorer.exe "' + BASE_PATH + '\\\\' + rawName + '"');
    } catch (e) {
      alert("Path: " + BASE_PATH + "\\\\" + rawName);
    }
  }

  function render() {
    var q = document.getElementById("q").value.toLowerCase().replace(/^\\s+|\\s+$/g, "");
    var tokens = q ? q.split(/\\s+/) : [];
    var items = [];
    for (var i = 0; i < DATA.length; i++) {
      var item = DATA[i];
      var hay = (item.name + " " + item.code + " " + item.rawName).toLowerCase();
      var ok = true;
      for (var t = 0; t < tokens.length; t++) {
        if (hay.indexOf(tokens[t]) === -1) { ok = false; break; }
      }
      if (ok) items.push(item);
    }
    items.sort(function(a, b) {
      return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1;
    });
    var html = "";
    for (var j = 0; j < items.length; j++) {
      var it = items[j];
      html += '<div class="row" onclick="openFolder(\\'' + it.rawName.replace(/'/g, "\\\\'") + '\\')">' +
              '<span class="name">' + it.name + '</span>' +
              '<span class="code">' + (it.code || "Khusus") + '</span></div>';
    }
    if (!items.length) {
      html = '<div style="padding:20px;color:#9ca3af;font-size:13px;">Tidak ada folder yang cocok.</div>';
    }
    document.getElementById("list").innerHTML = html;
  }

  loadLiveDrive();
  render();
  document.getElementById("q").onkeyup = render;
</script>
</body>
</html>`;
}

function toBase64Utf8(input: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(input, 'utf8').toString('base64');
  }
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function generateWindowsExeBuilderBat(basePath: string): string {
  const cleanBase = (basePath.trim().replace(/[\\/]+$/, '') || 'G:\\Shared drives\\DRAWING M41\\mulia41-2026')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"');

  const csharpSource = `using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text.RegularExpressions;
using System.Windows.Forms;

namespace CariProyekM41
{
    public class FolderItem
    {
        public string RawName;
        public string Code;
        public string DisplayName;
        public bool IsSpecial;
    }

    public class WidgetForm : Form
    {
        private string basePath;
        private List<FolderItem> allFolders = new List<FolderItem>();
        private List<FolderItem> visibleFolders = new List<FolderItem>();
        private List<string> recentQueries = new List<string>();

        private TextBox searchBox;
        private ListBox resultList;
        private FlowLayoutPanel historyPanel;
        private Label statusLabel;
        private Label pathLabel;
        private CheckBox topMostCheck;

        private static readonly string AppDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "CariProyekM41"
        );
        private static readonly string ConfigFile = Path.Combine(AppDir, "basepath.txt");
        private static readonly string HistoryFile = Path.Combine(AppDir, "history.txt");

        public WidgetForm()
        {
            Directory.CreateDirectory(AppDir);
            this.basePath = LoadSavedBasePath();

            this.Text = "Pencari Proyek M41";
            this.Size = new Size(680, 560);
            this.MinimumSize = new Size(520, 420);
            this.StartPosition = FormStartPosition.CenterScreen;
            this.BackColor = Color.FromArgb(17, 19, 24);
            this.ForeColor = Color.FromArgb(243, 244, 246);
            this.Font = new Font("Segoe UI", 9.5f);
            this.KeyPreview = true;

            BuildUi();
            LoadHistory();
            LoadFolders();
            RenderHistoryChips();
            ApplyFilter();
        }

        private string LoadSavedBasePath()
        {
            try
            {
                if (File.Exists(ConfigFile))
                {
                    string saved = File.ReadAllText(ConfigFile).Trim();
                    if (!string.IsNullOrEmpty(saved)) return saved;
                }
            }
            catch { }
            return "${cleanBase}";
        }

        private void BuildUi()
        {
            Panel topPanel = new Panel();
            topPanel.Dock = DockStyle.Top;
            topPanel.Height = 128;
            topPanel.Padding = new Padding(14, 12, 14, 6);
            topPanel.BackColor = Color.FromArgb(24, 27, 34);

            Label title = new Label();
            title.Text = "Pencari Proyek M41 (Cari Nama Folder)";
            title.Font = new Font("Segoe UI", 11.5f, FontStyle.Bold);
            title.ForeColor = Color.FromArgb(245, 158, 11);
            title.Location = new Point(14, 10);
            title.AutoSize = true;
            topPanel.Controls.Add(title);

            topMostCheck = new CheckBox();
            topMostCheck.Text = "Selalu di Atas";
            topMostCheck.AutoSize = true;
            topMostCheck.ForeColor = Color.FromArgb(156, 163, 175);
            topMostCheck.Location = new Point(445, 12);
            topMostCheck.Anchor = AnchorStyles.Top | AnchorStyles.Right;
            topMostCheck.CheckedChanged += new EventHandler(delegate(object s, EventArgs e) {
                this.TopMost = topMostCheck.Checked;
            });
            topPanel.Controls.Add(topMostCheck);

            Button pickBtn = new Button();
            pickBtn.Text = "Ganti Folder";
            pickBtn.FlatStyle = FlatStyle.Flat;
            pickBtn.FlatAppearance.BorderColor = Color.FromArgb(55, 65, 81);
            pickBtn.BackColor = Color.FromArgb(31, 41, 55);
            pickBtn.ForeColor = Color.FromArgb(229, 231, 235);
            pickBtn.Size = new Size(92, 26);
            pickBtn.Location = new Point(558, 8);
            pickBtn.Anchor = AnchorStyles.Top | AnchorStyles.Right;
            pickBtn.Click += new EventHandler(OnPickFolder);
            topPanel.Controls.Add(pickBtn);

            pathLabel = new Label();
            pathLabel.Text = this.basePath;
            pathLabel.Font = new Font("Consolas", 8.5f);
            pathLabel.ForeColor = Color.FromArgb(156, 163, 175);
            pathLabel.Location = new Point(14, 34);
            pathLabel.Size = new Size(635, 18);
            pathLabel.AutoEllipsis = true;
            pathLabel.Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right;
            topPanel.Controls.Add(pathLabel);

            searchBox = new TextBox();
            searchBox.Location = new Point(14, 58);
            searchBox.Size = new Size(540, 30);
            searchBox.Font = new Font("Segoe UI", 11.5f);
            searchBox.BackColor = Color.FromArgb(13, 15, 20);
            searchBox.ForeColor = Color.White;
            searchBox.BorderStyle = BorderStyle.FixedSingle;
            searchBox.Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right;
            searchBox.TextChanged += new EventHandler(delegate(object s, EventArgs e) { ApplyFilter(); });
            searchBox.KeyDown += new KeyEventHandler(OnSearchKeyDown);
            topPanel.Controls.Add(searchBox);

            Button refreshBtn = new Button();
            refreshBtn.Text = "Muat Ulang";
            refreshBtn.FlatStyle = FlatStyle.Flat;
            refreshBtn.FlatAppearance.BorderColor = Color.FromArgb(55, 65, 81);
            refreshBtn.BackColor = Color.FromArgb(245, 158, 11);
            refreshBtn.ForeColor = Color.FromArgb(17, 19, 24);
            refreshBtn.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
            refreshBtn.Size = new Size(92, 29);
            refreshBtn.Location = new Point(560, 58);
            refreshBtn.Anchor = AnchorStyles.Top | AnchorStyles.Right;
            refreshBtn.Click += new EventHandler(delegate(object s, EventArgs e) {
                LoadFolders();
                ApplyFilter();
            });
            topPanel.Controls.Add(refreshBtn);

            historyPanel = new FlowLayoutPanel();
            historyPanel.Location = new Point(12, 94);
            historyPanel.Size = new Size(640, 28);
            historyPanel.Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right;
            historyPanel.WrapContents = false;
            historyPanel.AutoScroll = true;
            topPanel.Controls.Add(historyPanel);

            resultList = new ListBox();
            resultList.Dock = DockStyle.Fill;
            resultList.BackColor = Color.FromArgb(17, 19, 24);
            resultList.ForeColor = Color.FromArgb(243, 244, 246);
            resultList.BorderStyle = BorderStyle.None;
            resultList.DrawMode = DrawMode.OwnerDrawFixed;
            resultList.ItemHeight = 46;
            resultList.DrawItem += new DrawItemEventHandler(OnDrawResultItem);
            resultList.DoubleClick += new EventHandler(delegate(object s, EventArgs e) { OpenSelected(); });
            resultList.KeyDown += new KeyEventHandler(delegate(object s, KeyEventArgs e) {
                if (e.KeyCode == Keys.Enter) { OpenSelected(); e.Handled = true; }
            });

            Panel bottomPanel = new Panel();
            bottomPanel.Dock = DockStyle.Bottom;
            bottomPanel.Height = 30;
            bottomPanel.BackColor = Color.FromArgb(24, 27, 34);

            statusLabel = new Label();
            statusLabel.Dock = DockStyle.Fill;
            statusLabel.TextAlign = ContentAlignment.MiddleLeft;
            statusLabel.Padding = new Padding(12, 0, 12, 0);
            statusLabel.Font = new Font("Segoe UI", 8.5f);
            statusLabel.ForeColor = Color.FromArgb(156, 163, 175);
            bottomPanel.Controls.Add(statusLabel);

            this.Controls.Add(resultList);
            this.Controls.Add(topPanel);
            this.Controls.Add(bottomPanel);

            this.KeyDown += new KeyEventHandler(delegate(object s, KeyEventArgs e) {
                if (e.Control && e.KeyCode == Keys.K) { searchBox.Focus(); searchBox.SelectAll(); e.Handled = true; }
                else if (e.KeyCode == Keys.Escape) { searchBox.Text = ""; searchBox.Focus(); e.Handled = true; }
            });
            this.Shown += new EventHandler(delegate(object s, EventArgs e) { searchBox.Focus(); });
        }

        private void OnPickFolder(object sender, EventArgs e)
        {
            FolderBrowserDialog dlg = new FolderBrowserDialog();
            dlg.Description = "Pilih folder induk proyek (mis. mulia41-2026)";
            if (Directory.Exists(this.basePath)) dlg.SelectedPath = this.basePath;
            if (dlg.ShowDialog() == DialogResult.OK && !string.IsNullOrEmpty(dlg.SelectedPath))
            {
                this.basePath = dlg.SelectedPath;
                pathLabel.Text = this.basePath;
                try { File.WriteAllText(ConfigFile, this.basePath); } catch { }
                LoadFolders();
                ApplyFilter();
            }
        }

        private void LoadFolders()
        {
            allFolders.Clear();
            if (!Directory.Exists(this.basePath)) return;

            try
            {
                string[] dirs = Directory.GetDirectories(this.basePath);
                Regex rx = new Regex(@"^(\\d{2}-[\\dX]{3,5})\\s*-\\s*(.+)$", RegexOptions.IgnoreCase);
                foreach (string d in dirs)
                {
                    string raw = Path.GetFileName(d);
                    if (string.IsNullOrEmpty(raw) || raw.StartsWith(".")) continue;
                    bool isSpecial = raw.StartsWith("!") || raw.StartsWith("_");
                    string code = "";
                    string disp = raw;
                    if (!isSpecial)
                    {
                        Match m = rx.Match(raw);
                        if (m.Success)
                        {
                            code = m.Groups[1].Value;
                            disp = m.Groups[2].Value.Trim();
                        }
                    }
                    FolderItem item = new FolderItem();
                    item.RawName = raw;
                    item.Code = code;
                    item.DisplayName = disp;
                    item.IsSpecial = isSpecial;
                    allFolders.Add(item);
                }
            }
            catch { }
        }

        private void ApplyFilter()
        {
            string q = searchBox.Text.Trim().ToLower();
            string[] tokens = string.IsNullOrEmpty(q) ? new string[0] : q.Split(new char[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);

            visibleFolders.Clear();
            foreach (FolderItem item in allFolders)
            {
                string hay = (item.DisplayName + " " + item.Code + " " + item.RawName).ToLower();
                bool ok = true;
                for (int i = 0; i < tokens.Length; i++)
                {
                    if (hay.IndexOf(tokens[i]) == -1) { ok = false; break; }
                }
                if (ok) visibleFolders.Add(item);
            }

            visibleFolders.Sort(delegate(FolderItem a, FolderItem b) {
                if (a.IsSpecial != b.IsSpecial) return a.IsSpecial ? 1 : -1;
                return string.Compare(a.DisplayName, b.DisplayName, StringComparison.CurrentCultureIgnoreCase);
            });

            resultList.BeginUpdate();
            resultList.Items.Clear();
            foreach (FolderItem it in visibleFolders) resultList.Items.Add(it);
            if (resultList.Items.Count > 0) resultList.SelectedIndex = 0;
            resultList.EndUpdate();

            if (!Directory.Exists(this.basePath))
                statusLabel.Text = "Folder tidak ditemukan: " + this.basePath + " (klik Ganti Folder untuk memilih lokasi)";
            else
                statusLabel.Text = string.Format("{0} folder ditemukan - Klik 2x atau tekan Enter untuk membuka di Windows Explorer", visibleFolders.Count);
        }

        private void OnSearchKeyDown(object sender, KeyEventArgs e)
        {
            if (e.KeyCode == Keys.Down && resultList.Items.Count > 0)
            {
                resultList.SelectedIndex = (resultList.SelectedIndex + 1) % resultList.Items.Count;
                e.Handled = true;
            }
            else if (e.KeyCode == Keys.Up && resultList.Items.Count > 0)
            {
                resultList.SelectedIndex = (resultList.SelectedIndex - 1 + resultList.Items.Count) % resultList.Items.Count;
                e.Handled = true;
            }
            else if (e.KeyCode == Keys.Enter)
            {
                OpenSelected();
                e.Handled = true;
            }
        }

        private void OpenSelected()
        {
            int idx = resultList.SelectedIndex;
            if (idx < 0 || idx >= visibleFolders.Count) return;
            FolderItem item = visibleFolders[idx];
            SaveQueryToHistory(searchBox.Text.Trim());
            string target = Path.Combine(this.basePath, item.RawName);
            try { Process.Start("explorer.exe", '"' + target + '"'); }
            catch { MessageBox.Show("Path: " + target); }
        }

        private void LoadHistory()
        {
            recentQueries.Clear();
            try
            {
                if (File.Exists(HistoryFile))
                {
                    string[] lines = File.ReadAllLines(HistoryFile);
                    foreach (string l in lines)
                    {
                        string t = l.Trim();
                        if (!string.IsNullOrEmpty(t) && !recentQueries.Contains(t)) recentQueries.Add(t);
                    }
                }
            }
            catch { }
        }

        private void SaveQueryToHistory(string q)
        {
            if (q.Length < 2) return;
            recentQueries.RemoveAll(delegate(string s) { return string.Equals(s, q, StringComparison.OrdinalIgnoreCase); });
            recentQueries.Insert(0, q);
            if (recentQueries.Count > 6) recentQueries.RemoveRange(6, recentQueries.Count - 6);
            try { File.WriteAllLines(HistoryFile, recentQueries.ToArray()); } catch { }
            RenderHistoryChips();
        }

        private void RenderHistoryChips()
        {
            historyPanel.Controls.Clear();
            if (recentQueries.Count == 0)
            {
                Label hint = new Label();
                hint.Text = "Ketik nama proyek untuk mencari cepat (riwayat muncul di sini).";
                hint.ForeColor = Color.FromArgb(107, 114, 128);
                hint.Font = new Font("Segoe UI", 8.5f);
                hint.AutoSize = true;
                hint.Margin = new Padding(2, 5, 0, 0);
                historyPanel.Controls.Add(hint);
                return;
            }
            foreach (string q in recentQueries)
            {
                string captured = q;
                Button chip = new Button();
                chip.Text = captured;
                chip.AutoSize = true;
                chip.FlatStyle = FlatStyle.Flat;
                chip.FlatAppearance.BorderColor = Color.FromArgb(55, 65, 81);
                chip.BackColor = Color.FromArgb(31, 41, 55);
                chip.ForeColor = Color.FromArgb(229, 231, 235);
                chip.Font = new Font("Segoe UI", 8f);
                chip.Height = 23;
                chip.Click += new EventHandler(delegate(object s, EventArgs e) {
                    searchBox.Text = captured;
                    searchBox.Focus();
                    searchBox.SelectionStart = searchBox.Text.Length;
                });
                historyPanel.Controls.Add(chip);
            }
        }

        private void OnDrawResultItem(object sender, DrawItemEventArgs e)
        {
            if (e.Index < 0 || e.Index >= visibleFolders.Count) return;
            FolderItem item = visibleFolders[e.Index];
            bool selected = (e.State & DrawItemState.Selected) == DrawItemState.Selected;

            Color bg = selected ? Color.FromArgb(46, 39, 24) : Color.FromArgb(17, 19, 24);
            using (SolidBrush b = new SolidBrush(bg)) e.Graphics.FillRectangle(b, e.Bounds);

            using (Pen borderPen = new Pen(Color.FromArgb(31, 41, 55)))
                e.Graphics.DrawLine(borderPen, e.Bounds.Left, e.Bounds.Bottom - 1, e.Bounds.Right, e.Bounds.Bottom - 1);

            Rectangle titleRect = new Rectangle(e.Bounds.Left + 14, e.Bounds.Top + 6, e.Bounds.Width - 28, 20);
            Rectangle subRect = new Rectangle(e.Bounds.Left + 14, e.Bounds.Top + 26, e.Bounds.Width - 28, 16);

            using (Font nameFont = new Font("Segoe UI", 10f, FontStyle.Bold))
            using (SolidBrush nameBrush = new SolidBrush(selected ? Color.FromArgb(253, 230, 138) : Color.FromArgb(243, 244, 246)))
                e.Graphics.DrawString(item.DisplayName, nameFont, nameBrush, titleRect);

            string sub = string.IsNullOrEmpty(item.Code) ? "Folder Sistem" : item.Code + "  |  " + item.RawName;
            using (Font subFont = new Font("Consolas", 8.5f))
            using (SolidBrush subBrush = new SolidBrush(Color.FromArgb(156, 163, 175)))
                e.Graphics.DrawString(sub, subFont, subBrush, subRect);
        }

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new WidgetForm());
        }
    }
}`;

  const b64 = toBase64Utf8(csharpSource);
  const chunks: string[] = [];
  for (let i = 0; i < b64.length; i += 100) {
    chunks.push(`>>"%B64%" echo ${b64.slice(i, i + 100)}`);
  }

  return `@echo off
setlocal
title Memasang Widget Cari Proyek M41 (.exe)
echo ============================================================
echo   MEMASANG APLIKASI WIDGET DESKTOP: CariProyekM41.exe
echo ============================================================
echo.

set "APPDIR=%LocalAppData%\\CariProyekM41"
set "B64=%TEMP%\\CariProyekM41_src.b64"
set "SRC=%TEMP%\\CariProyekM41_src.cs"
set "EXE=%APPDIR%\\CariProyekM41.exe"

if not exist "%APPDIR%" mkdir "%APPDIR%"
if exist "%B64%" del /f /q "%B64%"
if exist "%SRC%" del /f /q "%SRC%"

${chunks.join('\r\n')}

powershell -NoProfile -Command "$raw = (Get-Content '%B64%') -join ''; [IO.File]::WriteAllBytes('%SRC%', [Convert]::FromBase64String($raw))"
if errorlevel 1 (
    echo [GAGAL] Gagal menyiapkan kode sumber widget.
    pause
    exit /b 1
)

set "CSC="
if exist "%WINDIR%\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe" set "CSC=%WINDIR%\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe"
if "%CSC%"=="" if exist "%WINDIR%\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe" set "CSC=%WINDIR%\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe"

if "%CSC%"=="" (
    echo [GAGAL] .NET Framework 4.0 Compiler tidak ditemukan di Windows ini.
    pause
    exit /b 1
)

echo Mengompilasi aplikasi widget Windows (.exe)...
"%CSC%" /nologo /target:winexe /out:"%EXE%" /reference:System.dll /reference:System.Drawing.dll /reference:System.Windows.Forms.dll "%SRC%"
if errorlevel 1 (
    echo [GAGAL] Kompilasi gagal.
    pause
    exit /b 1
)

del /f /q "%B64%" "%SRC%" >nul 2>&1

echo Membuat shortcut di Desktop...
powershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut([Environment]::GetFolderPath('Desktop') + '\\Cari Proyek M41.lnk'); $s.TargetPath = '%EXE%'; $s.WorkingDirectory = '%APPDIR%'; $s.Description = 'Pencari Cepat Nama Folder Proyek M41'; $s.Save()" >nul 2>&1

echo.
echo [SELESAI] Aplikasi .exe terpasang di:
echo   %EXE%
echo Shortcut "Cari Proyek M41" juga sudah dibuat di Desktop.
echo Membuka aplikasi...
start "" "%EXE%"
exit /b 0
`;
}


