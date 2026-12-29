import { createBackup, restoreBackup, type BackupFile } from './backup';
import { getFood, replaceFood } from './foodStore';
import { loadFood } from './foodState';
import { kvStorage } from './kvStorage';
import { getMoney, replaceMoney } from './moneyStore';
import { loadMoney } from './moneyState';
import { loadData } from './state';
import { getData, replaceData } from './store';

/**
 * Det som lå i Vane før en import, så importen kan angres. Kopien ligger på telefonen i 30 dager.
 * Å hente den tilbake bytter om: det som er i Vane da, blir den nye kopien. Så går ingenting tapt,
 * heller ikke det man la inn etter importen.
 */
const COPY = 'vane-for-import';
/** Tidspunktet for seg selv, så skjermen ikke må lese hele kopien for å vise det. */
const COPY_AT = 'vane-for-import-tid';
export const KEEP_DAYS = 30;

// Lageret er synkront på telefonen, men typen fra zustand tillater også et løfte.
const read = (key: string) => kvStorage.getItem(key) as string | null;

/** Når kopien ble laget, eller `null` når det ikke er noen, eller den er for gammel. */
export function copyDate(now: Date): Date | null {
  const at = new Date(read(COPY_AT) ?? NaN);
  const age = now.getTime() - at.getTime();
  return Number.isNaN(age) || age > KEEP_DAYS * 86_400_000 ? null : at;
}

/** Tar bort en kopi som er for gammel. Kjøres når appen starter. */
export function clearOldCopy(now: Date) {
  if (read(COPY_AT) === null || copyDate(now)) return;
  kvStorage.removeItem(COPY);
  kvStorage.removeItem(COPY_AT);
}

/** Erstatter alt i Vane med `next`, og tar vare på det som lå der. Gir false, uten å endre noe, hvis kopien ikke kan lagres. */
export function replaceKeepingCopy(next: BackupFile, now: Date): boolean {
  try {
    kvStorage.setItem(COPY, JSON.stringify(createBackup(getData(), getMoney(), getFood(), now)));
    kvStorage.setItem(COPY_AT, now.toISOString());
  } catch {
    return false;
  }
  const restored = restoreBackup(next, getMoney(), getFood());
  replaceData(restored.data);
  replaceMoney(restored.money);
  replaceFood(restored.food);
  return true;
}

/** Henter tilbake det som lå der før. Gir false, uten å endre noe, hvis kopien mangler eller ikke kan leses. */
export function bringBack(now: Date): boolean {
  if (!copyDate(now)) return false;
  let copy: BackupFile;
  try {
    // Appens egne data, så de leses som når appen starter, uten kontrollene en fil utenfra trenger.
    const raw = JSON.parse(read(COPY) ?? '') as BackupFile;
    if (!raw.data || !raw.money || !raw.food) return false;
    copy = { ...raw, data: loadData(raw.data), money: loadMoney(raw.money), food: loadFood(raw.food) };
  } catch {
    return false;
  }
  return replaceKeepingCopy(copy, now);
}
