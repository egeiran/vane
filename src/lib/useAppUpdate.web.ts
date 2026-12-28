import { useState } from 'react';

import type { AppUpdate, UpdatePhase } from './appUpdate';

/** Til skjermbilder: `{"at":"2026-12-24T17:01:00.000Z","embedded":false,"phase":"ready"}`. */
export const APP_UPDATE_KEY = 'vane-app-update';

/** Nettleseren har ingen oppdateringer. */
export function useAppUpdate(): AppUpdate | null {
  const [saved] = useState(() => (typeof localStorage === 'undefined' ? null : localStorage.getItem(APP_UPDATE_KEY)));
  if (!saved) return null;
  const { at, embedded, phase } = JSON.parse(saved) as { at: string; embedded?: boolean; phase?: UpdatePhase };
  return { createdAt: new Date(at), embedded: embedded ?? false, phase: phase ?? 'idle', press: () => {} };
}
