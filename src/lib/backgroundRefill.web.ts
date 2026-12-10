/**
 * Nettleseren har ingen bakgrunnsoppgaver. Til skjermbilder kan tidspunktet legges i `localStorage`
 * under samme nøkkel som på telefonen (som `sett.json` i `settFile.web.ts`).
 */
export const REFILL_TASK = 'vane-refill-reminders';
export const LAST_REFILL_KEY = 'vane-background-refill';

export async function refillInBackground(): Promise<boolean> {
  return false;
}

export async function syncBackgroundRefill(_permitted: boolean): Promise<void> {}

export function onRefillChange(_fn: () => void): () => void {
  return () => {};
}

export function lastBackgroundRefill(): string | null {
  return typeof localStorage === 'undefined' ? null : localStorage.getItem(LAST_REFILL_KEY);
}
