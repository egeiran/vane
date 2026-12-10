import { readSettFile, SETT_FILE, type SettFile } from './sett';

/**
 * Nettleseren har ingen App Group. Til skjermbilder kan fila legges i `localStorage` under
 * `sett.json` (som testdataene i `kvStorage.web.ts`).
 */
export function readSettFromDisk(): SettFile | null {
  const text = typeof localStorage === 'undefined' ? null : localStorage.getItem(SETT_FILE);
  return text ? readSettFile(text) : null;
}
