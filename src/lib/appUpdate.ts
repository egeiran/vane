import { tr } from '@/i18n';

import type { DateKey } from './dates';
import { pastMoment } from './moment';

/**
 * Det Innstillinger viser om oppdateringer (EAS Update). `ready`: en ny er hentet og venter på
 * at appen starter på nytt. Et nytt bygg fra App Store kan ikke sees herfra.
 */
export type UpdatePhase = 'idle' | 'busy' | 'ready' | 'none' | 'failed';

export type AppUpdate = {
  /** Når oppdateringen eller bygget som kjører, ble laget. */
  createdAt: Date | null;
  /** Kjører koden som fulgte med bygget, ikke en oppdatering. */
  embedded: boolean;
  phase: UpdatePhase;
  /** Henter det nyeste, eller starter på nytt når det er klart. */
  press: () => void;
};

export function updatePhase(s: { pending: boolean; busy: boolean; result: 'none' | 'failed' | null }): UpdatePhase {
  if (s.pending) return 'ready';
  if (s.busy) return 'busy';
  return s.result ?? 'idle';
}

export function updateAction(phase: UpdatePhase): string {
  switch (phase) {
    case 'ready':
      return tr.settings.applyUpdate;
    case 'busy':
      return tr.settings.checkingUpdate;
    case 'none':
      return tr.settings.noUpdate;
    case 'failed':
      return tr.settings.updateFailed;
    default:
      return tr.settings.checkUpdate;
  }
}

/** «Oppdatering fra i går kl. 18:01», eller null når tidspunktet ikke er kjent. */
export function runningText(createdAt: Date | null, embedded: boolean, today: DateKey): string | null {
  const when = createdAt && pastMoment(createdAt, today);
  if (!when) return null;
  return embedded ? tr.settings.buildFrom(when.day, when.time) : tr.settings.updateFrom(when.day, when.time);
}
