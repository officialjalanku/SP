import {FolderEntry, parseFolderName} from '../utils/folderParser';

export const DEFAULT_BASE_PATH = 'G:\\Shared drives\\DRAWING M41\\mulia41-2026';

const RAW_SCREENSHOT_FOLDERS: Array<{raw: string; modifiedAt: string}> = [
  {raw: '!M Service', modifiedAt: '09/04/2026 11:16'},
  {raw: '!Master', modifiedAt: '05/08/2026 02:19'},
  {raw: '!WON', modifiedAt: '29/01/2026 10:03'},
  {raw: '_part', modifiedAt: '28/11/2026 11:00'},
  {raw: '24-0082 - Nestle, Yopougon', modifiedAt: '20/11/2026 09:07'},
  {raw: '25-0168 - Gonusa - Jakarta Klender', modifiedAt: '15/05/2026 08:19'},
  {raw: '25-0190 - Ultra Sakti - GD Cilengsi', modifiedAt: '23/04/2026 14:05'},
  {raw: '25-XXXX - PT', modifiedAt: '14/07/2026 15:44'},
  {raw: '26-0001 - TACO Racking OPP', modifiedAt: '07/01/2026 08:13'},
  {raw: '26-0003 - Trisno Plastic Mandiri Dadap (SD)', modifiedAt: '09/01/2026 08:23'},
  {raw: '26-0005 - Pesta Pora Abadi (Mie Gacoan - Malang)', modifiedAt: '09/01/2026 08:14'},
  {raw: '26-0006 - MITRA ADIPERKASA (SD)', modifiedAt: '09/01/2026 08:14'},
  {raw: '26-0007 - SGF Oleo Asia', modifiedAt: '12/01/2026 08:25'},
  {raw: '26-0008 - Vinfast Automobile Indonesia', modifiedAt: '12/01/2026 08:27'},
  {raw: '26-0009 - Indofood CBP Sukses Makmur (ASRS)', modifiedAt: '12/01/2026 08:30'},
  {raw: '26-0010 - Cimory Pasuruan', modifiedAt: '26/02/2026 17:19'},
  {raw: '26-0012 - Cipta Niaga Semesta Krian', modifiedAt: '06/05/2026 08:47'},
  {raw: '26-0013 - Satoria Food Ingredient (SD)', modifiedAt: '22/01/2026 16:17'},
  {raw: '26-0014 - Ublix Manufaktur Indonesia', modifiedAt: '22/01/2026 16:17'},
  {raw: '26-0016 - PRIMA INOVASINDO SUKSES', modifiedAt: '22/01/2026 16:17'},
  {raw: '26-0017 - Dua Kelinci RMPM (SD)', modifiedAt: '06/05/2026 08:47'},
  {raw: '26-0019 - Nabati Majalengka - RMPM WH E', modifiedAt: '05/03/2026 23:46'},
  {raw: '26-0021 - CIPTA NIAGA SEMESTA Sleman (DDR)', modifiedAt: '02/03/2026 08:54'},
  {raw: '26-0022 - Ilona Metal 12 Starter (SD)', modifiedAt: '22/01/2026 16:17'},
  {raw: '26-0023 - Nabati Majalengka Gd A', modifiedAt: '09/04/2026 09:13'},
  {raw: '26-0024 - Indofood Fortuna Makmur', modifiedAt: '23/01/2026 13:33'},
  {raw: '26-0025 - Nabati Majalengka - PM WH E2', modifiedAt: '05/03/2026 23:46'},
  {raw: '26-0026 - PT. NX LEMO LOGISTIK INDONESIA', modifiedAt: '23/01/2026 08:16'},
  {raw: '26-0027 - Tirtakencana Tatawarna - Kudus', modifiedAt: '26/02/2026 17:20'},
  {raw: '26-0028 - Tirtakencana Tatawarna - Madiun (SPK)', modifiedAt: '26/02/2026 17:20'},
  {raw: '26-0029 - ION Metal (SD)', modifiedAt: '30/01/2026 15:25'},
];

export const PRESET_FOLDERS: FolderEntry[] = RAW_SCREENSHOT_FOLDERS.map((item) =>
  parseFolderName(item.raw, item.modifiedAt, 'preset')
);
