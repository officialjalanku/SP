import assert from 'node:assert/strict';
import test from 'node:test';
import {PRESET_FOLDERS} from '../data/presetFolders';
import {
  buildWindowsPath,
  generateWindowsBatLauncher,
  generateWindowsExeBuilderBat,
  generateWindowsWidgetHta,
  mergeFolderLists,
  parseBulkFolderInput,
  parseFolderName,
  searchFolders,
} from './folderParser';

test('parseFolderName extracts code, clean name, tag, and yearGroup', () => {
  const indofood = parseFolderName('26-0009 - Indofood CBP Sukses Makmur (ASRS)', '12/01/2026 08:30');
  assert.equal(indofood.code, '26-0009');
  assert.equal(indofood.name, 'Indofood CBP Sukses Makmur');
  assert.equal(indofood.tag, 'ASRS');
  assert.equal(indofood.yearGroup, '2026');
  assert.equal(indofood.isSpecial, false);

  const gacoan = parseFolderName('26-0005 - Pesta Pora Abadi (Mie Gacoan - Malang)');
  assert.equal(gacoan.code, '26-0005');
  assert.equal(gacoan.name, 'Pesta Pora Abadi (Mie Gacoan - Malang)');
  assert.equal(gacoan.tag, '');

  const special = parseFolderName('!M Service');
  assert.equal(special.isSpecial, true);
  assert.equal(special.code, '');
  assert.equal(special.yearGroup, 'Khusus');
});

test('searchFolders sorts alphabetically by name when query is empty', () => {
  const results = searchFolders(PRESET_FOLDERS, '', {sortBy: 'name-asc'});
  assert.equal(results.length, PRESET_FOLDERS.length);
  // Cimory Pasuruan should come before Indofood and Vinfast
  const names = results.map((r) => r.entry.name);
  assert.ok(names.indexOf('Cimory Pasuruan') < names.indexOf('Indofood CBP Sukses Makmur'));
  assert.ok(names.indexOf('Indofood CBP Sukses Makmur') < names.indexOf('Vinfast Automobile Indonesia'));
  // Special folders appear after project folders in A-Z browse
  assert.equal(results[results.length - 1].entry.isSpecial, true);
});

test('searchFolders prioritizes name matches and supports multi-token queries', () => {
  const indofoodMatches = searchFolders(PRESET_FOLDERS, 'indofood');
  assert.equal(indofoodMatches.length, 2);
  assert.ok(indofoodMatches[0].nameRanges.length > 0);
  assert.equal(indofoodMatches[0].matchedIn, 'name');

  const multiToken = searchFolders(PRESET_FOLDERS, 'nabati e2');
  assert.equal(multiToken.length, 1);
  assert.equal(multiToken[0].entry.code, '26-0025');

  const gacoan = searchFolders(PRESET_FOLDERS, 'mie gacoan');
  assert.equal(gacoan.length, 1);
  assert.equal(gacoan[0].entry.code, '26-0005');
});

test('searchFolders supports compact fuzzy name matching and code fallback', () => {
  const fuzzy = searchFolders(PRESET_FOLDERS, 'nbt');
  assert.ok(fuzzy.some((m) => m.entry.name.includes('Nabati')));

  const fuzzyIndofood = searchFolders(PRESET_FOLDERS, 'indfd');
  assert.equal(fuzzyIndofood.length, 2);

  const noFalsePositive = searchFolders(PRESET_FOLDERS, 'astra');
  assert.equal(noFalsePositive.length, 0);

  const byCode = searchFolders(PRESET_FOLDERS, '0010');
  assert.equal(byCode.length, 1);
  assert.equal(byCode[0].entry.name, 'Cimory Pasuruan');
  assert.equal(byCode[0].matchedIn, 'code');
});

test('parseBulkFolderInput handles Windows Copy as Path and dir /b output', () => {
  const pasted = `
    "G:\\Shared drives\\DRAWING M41\\mulia41-2026\\26-0030 - Astra Honda Motor Cikarang"
    26-0031 - Mayora Indah Tbk (SD)
    26-0031 - Mayora Indah Tbk (SD)
  `;
  const parsed = parseBulkFolderInput(pasted);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].code, '26-0030');
  assert.equal(parsed[0].name, 'Astra Honda Motor Cikarang');
  assert.equal(parsed[1].tag, 'SD');

  const merged = mergeFolderLists(PRESET_FOLDERS, parsed);
  assert.equal(merged.length, PRESET_FOLDERS.length + 2);
});

test('buildWindowsPath and desktop widget generators produce valid output', () => {
  assert.equal(
    buildWindowsPath('G:\\Shared drives\\DRAWING M41\\mulia41-2026\\', '26-0010 - Cimory Pasuruan'),
    'G:\\Shared drives\\DRAWING M41\\mulia41-2026\\26-0010 - Cimory Pasuruan'
  );
  const bat = generateWindowsBatLauncher('G:\\Shared drives\\DRAWING M41\\mulia41-2026');
  assert.ok(bat.includes('explorer.exe'));
  assert.ok(bat.includes('mulia41-2026'));

  const hta = generateWindowsWidgetHta('G:\\Shared drives\\DRAWING M41\\mulia41-2026', PRESET_FOLDERS);
  assert.ok(hta.includes('<HTA:APPLICATION'));
  assert.ok(hta.includes('Indofood CBP Sukses Makmur'));

  const exeBat = generateWindowsExeBuilderBat('G:\\Shared drives\\DRAWING M41\\mulia41-2026');
  assert.ok(exeBat.includes('csc.exe'));
  assert.ok(exeBat.includes('CariProyekM41.exe'));
  assert.ok(exeBat.includes('Cari Proyek M41.lnk'));
  const b64Lines = exeBat
    .split(/\r?\n/)
    .filter((l) => l.startsWith('>>"%B64%" echo '))
    .map((l) => l.replace('>>"%B64%" echo ', ''));
  const decodedCs = Buffer.from(b64Lines.join(''), 'base64').toString('utf8');
  assert.ok(decodedCs.includes('Application.Run(new WidgetForm());'));
  assert.ok(decodedCs.includes('Process.Start("explorer.exe"'));
});
