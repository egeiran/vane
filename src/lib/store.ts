import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useShallow } from 'zustand/react/shallow';

import { applyPast, type Past } from './backfill';
import { toKey, type DateKey } from './dates';
import { kvStorage } from './kvStorage';
import * as J from './journal';
import { applySett, keepOwnChoice, type SettFile } from './sett';
import * as S from './state';
import { EMPTY_DATA, type Data, type Goal, type HabitInput, type Mood, type Settings, type WeekGoal } from './types';

type Actions = {
  /** `past` er dagene man har gjort vanen før (se `backfill.ts`). */
  addHabit: (input: HabitInput, today: DateKey, past?: Past) => string;
  /** Merkene fra oppstarten, for en vane som nettopp er laget. */
  setPast: (id: string, past: Past, today: DateKey) => void;
  updateHabit: (id: string, input: HabitInput) => void;
  deleteHabit: (id: string) => void;
  /** Ny rekkefølge: vanen `id` flyttes til plass `to`. */
  moveHabit: (id: string, to: number) => void;
  toggle: (habitId: string, day: DateKey) => void;
  increment: (habitId: string, day: DateKey, delta: number) => void;
  setValue: (habitId: string, day: DateKey, value: number) => void;
  complete: (habitId: string, day: DateKey) => void;
  addGoal: (day: DateKey, text: string) => void;
  toggleGoal: (day: DateKey, id: string) => void;
  removeGoal: (day: DateKey, id: string) => void;
  /** «Angre» etter `removeGoal`. */
  restoreGoal: (day: DateKey, goal: Goal, index: number) => void;
  restoreWeekGoal: (week: DateKey, goal: WeekGoal, index: number) => void;
  /** «Ta med til i dag»: flytter et mål som ikke ble gjort. */
  moveGoal: (from: DateKey, to: DateKey, id: string) => void;
  /** Mål for uka. `week` er mandagen i uka (`weekKey`). */
  addWeekGoal: (week: DateKey, text: string) => void;
  toggleWeekGoal: (week: DateKey, id: string, day: DateKey) => void;
  removeWeekGoal: (week: DateKey, id: string) => void;
  moveWeekGoal: (from: DateKey, to: DateKey, id: string) => void;
  skipGoals: (day: DateKey) => void;
  setMood: (day: DateKey, mood: Mood) => void;
  setJournalText: (day: DateKey, text: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  /** Huker av vanene som er koblet til Sett (se `sett.ts`). */
  applySett: (file: SettFile, today: DateKey) => void;
};

export type Store = Data & Actions;

export const pickData = (s: Data): Data => ({
  habits: s.habits,
  logs: s.logs,
  goals: s.goals,
  weekGoals: s.weekGoals,
  goalsSkipped: s.goalsSkipped,
  journal: s.journal,
  settMarks: s.settMarks,
  settings: s.settings,
});

export const useStore = create<Store>()(
  persist(
    (set) => {
      const apply = (fn: (d: Data) => Data) => set((s) => fn(pickData(s)));
      return {
        ...EMPTY_DATA,
        addHabit: (input, today, past) => {
          const id = S.newId('h');
          apply((d) => {
            const next = S.addHabit(d, input, today, id);
            return past ? applyPast(next, id, past, today) : next;
          });
          return id;
        },
        setPast: (id, past, today) => apply((d) => applyPast(d, id, past, today)),
        updateHabit: (id, input) => apply((d) => S.updateHabit(d, id, input)),
        deleteHabit: (id) => apply((d) => S.deleteHabit(d, id)),
        moveHabit: (id, to) => apply((d) => S.moveHabit(d, id, to)),
        toggle: (habitId, day) => apply((d) => keepOwnChoice(S.toggleHabit(d, habitId, day), habitId, day, toKey(new Date()))),
        increment: (habitId, day, delta) => apply((d) => S.incrementHabit(d, habitId, day, delta)),
        setValue: (habitId, day, value) => apply((d) => S.setValue(d, habitId, day, value)),
        complete: (habitId, day) => apply((d) => S.completeHabit(d, habitId, day)),
        addGoal: (day, text) => apply((d) => S.addGoal(d, day, text)),
        toggleGoal: (day, id) => apply((d) => S.toggleGoal(d, day, id)),
        removeGoal: (day, id) => apply((d) => S.removeGoal(d, day, id)),
        restoreGoal: (day, goal, index) => apply((d) => S.restoreGoal(d, day, goal, index)),
        restoreWeekGoal: (week, goal, index) => apply((d) => S.restoreWeekGoal(d, week, goal, index)),
        moveGoal: (from, to, id) => apply((d) => S.moveGoal(d, from, to, id)),
        addWeekGoal: (week, text) => apply((d) => S.addWeekGoal(d, week, text)),
        toggleWeekGoal: (week, id, day) => apply((d) => S.toggleWeekGoal(d, week, id, day)),
        removeWeekGoal: (week, id) => apply((d) => S.removeWeekGoal(d, week, id)),
        moveWeekGoal: (from, to, id) => apply((d) => S.moveWeekGoal(d, from, to, id)),
        skipGoals: (day) => apply((d) => S.skipGoals(d, day)),
        setMood: (day, mood) => apply((d) => J.setMood(d, day, mood)),
        setJournalText: (day, text) => apply((d) => J.setJournalText(d, day, text)),
        updateSettings: (patch) => apply((d) => S.updateSettings(d, patch)),
        applySett: (file, today) =>
          set((s) => {
            const d = pickData(s);
            const next = applySett(d, file, today);
            // Ingen endring: ingen ny tilstand, så widgetene og varslene ikke synkes for ingenting.
            return next === d ? s : next;
          }),
      };
    },
    {
      name: 'vane-data',
      version: 1,
      storage: createJSONStorage(() => kvStorage),
      partialize: (s) => pickData(s),
      merge: (persisted, current) => ({ ...current, ...S.loadData(persisted) }),
    }
  )
);

/** Erstatter alle dataene, for eksempel fra en sikkerhetskopi (se `backup.ts`). */
export function replaceData(data: Data) {
  useStore.setState(pickData(data));
}

/** Nåværende data uten handlinger, til bruk utenfor React. */
export const getData = (): Data => pickData(useStore.getState());

/** Hvor en Penger-skjerm går når den lukkes og det ikke er noe å gå tilbake til. */
export const moneyHome = () => (getData().settings.modules.money ? ('/money' as const) : ('/' as const));

/** Alle data som et stabilt objekt (rendrer bare på nytt når noe faktisk endres). */
export const useData = (): Data => useStore(useShallow(pickData));
