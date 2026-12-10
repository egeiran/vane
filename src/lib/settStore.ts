import { create } from 'zustand';

import { todayKey } from './dates';
import { settOn, type SettFile } from './sett';
import { readSettFromDisk } from './settFile';
import { useStore } from './store';

/**
 * Det siste Vane har lest fra Sett. Lagres ikke: fila leses på nytt når appen starter og kommer fram
 * igjen. Finnes ikke fila (Sett er ikke installert, eller delingen er slått av), er `file` `null`, og
 * modulen vises ikke i Innstillinger.
 */
export const useSett = create<{ file: SettFile | null }>(() => ({ file: null }));

/** Leser fila og huker av vanene som er koblet, når modulen er på. */
export function syncSett() {
  const file = readSettFromDisk();
  useSett.setState({ file });
  applySettNow();
}

/** Bruker fila som allerede er lest, for eksempel etter at en vane ble koblet. */
export function applySettNow() {
  const file = useSett.getState().file;
  const data = useStore.getState();
  if (file && settOn(data.settings)) data.applySett(file, todayKey());
}
