import type { DateKey } from './dates';
import { isWeekly } from './habits';
import { DEFAULT_SETTINGS, EMPTY_DATA, type Data, type Goal, type Habit, type HabitInput, type Settings, type WeekGoal } from './types';

/** Rene funksjoner som tar inn data og gir nye data tilbake. Lagringen ligger i store.ts. */

/**
 * Dataene slik de lastes fra telefonen. Felt som ble lagt til etter at dataene ble lagret, får
 * standardverdien, også inne i `modules` (Penger er på for alle som brukte appen før).
 *
 * `onboarded` mangler i data fra før oppstarten fantes. Da har appen vært brukt, så oppstarten skal
 * ikke vises. Bare en ny installasjon (ingenting lagret) får `false`.
 */
export function loadData(persisted: unknown): Data {
  const p = (persisted ?? {}) as Partial<Data>;
  const settings: Partial<Settings> = p.settings ?? {};
  return {
    ...EMPTY_DATA,
    ...p,
    weekGoals: p.weekGoals ?? {},
    goalsSkipped: p.goalsSkipped ?? {},
    journal: p.journal ?? {},
    settMarks: p.settMarks ?? {},
    settings: {
      ...DEFAULT_SETTINGS,
      ...settings,
      modules: { ...DEFAULT_SETTINGS.modules, ...(settings.modules ?? {}) },
      onboarded: settings.onboarded ?? persisted != null,
    },
  };
}

export function newId(prefix = ''): string {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/** Ukentlige vaner er alltid ja/nei, og ja/nei har alltid mål 1. */
export function normalizeHabit<T extends HabitInput>(input: T): T {
  const weekly = input.schedule.kind === 'weekly';
  const type = weekly ? 'check' : input.type;
  return {
    ...input,
    name: input.name.trim(),
    unit: input.unit.trim(),
    type,
    target: type === 'count' ? Math.max(2, Math.round(input.target)) : 1,
    // Sett kan bare huke av ja/nei-vaner.
    sett: type === 'check' ? input.sett : undefined,
  };
}

export function addHabit(data: Data, input: HabitInput, today: DateKey, id = newId('h')): Data {
  const habit: Habit = { ...normalizeHabit(input), id, createdAt: today };
  return { ...data, habits: [...data.habits, habit] };
}

export function updateHabit(data: Data, id: string, input: HabitInput): Data {
  return {
    ...data,
    habits: data.habits.map((h) => (h.id === id ? { ...h, ...normalizeHabit(input) } : h)),
  };
}

export function deleteHabit(data: Data, id: string): Data {
  const logs: Data['logs'] = {};
  for (const [day, log] of Object.entries(data.logs)) {
    if (!(id in log)) {
      logs[day] = log;
      continue;
    }
    const { [id]: _removed, ...rest } = log;
    if (Object.keys(rest).length) logs[day] = rest;
  }
  return { ...data, habits: data.habits.filter((h) => h.id !== id), logs };
}

export function setValue(data: Data, habitId: string, day: DateKey, value: number): Data {
  const habit = data.habits.find((h) => h.id === habitId);
  if (!habit) return data;
  const max = habit.type === 'count' && !isWeekly(habit) ? habit.target : 1;
  const v = Math.max(0, Math.min(max, Math.round(value)));
  const log = { ...(data.logs[day] ?? {}) };
  if (v === 0) delete log[habitId];
  else log[habitId] = v;
  const logs = { ...data.logs };
  if (Object.keys(log).length) logs[day] = log;
  else delete logs[day];
  return { ...data, logs };
}

export function toggleHabit(data: Data, habitId: string, day: DateKey): Data {
  const current = data.logs[day]?.[habitId] ?? 0;
  return setValue(data, habitId, day, current >= 1 ? 0 : 1);
}

export function incrementHabit(data: Data, habitId: string, day: DateKey, delta: number): Data {
  const current = data.logs[day]?.[habitId] ?? 0;
  return setValue(data, habitId, day, current + delta);
}

/** Marker en vane som gjort (brukes fra varsler, der «Gjort» aldri skal angre). */
export function completeHabit(data: Data, habitId: string, day: DateKey): Data {
  const habit = data.habits.find((h) => h.id === habitId);
  if (!habit) return data;
  return setValue(data, habitId, day, habit.type === 'count' && !isWeekly(habit) ? habit.target : 1);
}

export function addGoal(data: Data, day: DateKey, text: string, id = newId('g')): Data {
  const t = text.trim();
  if (!t) return data;
  const goal: Goal = { id, text: t, done: false };
  return { ...data, goals: { ...data.goals, [day]: [...(data.goals[day] ?? []), goal] } };
}

export function toggleGoal(data: Data, day: DateKey, id: string): Data {
  const list = data.goals[day];
  if (!list) return data;
  return {
    ...data,
    goals: { ...data.goals, [day]: list.map((g) => (g.id === id ? { ...g, done: !g.done } : g)) },
  };
}

export function removeGoal(data: Data, day: DateKey, id: string): Data {
  const list = (data.goals[day] ?? []).filter((g) => g.id !== id);
  const goals = { ...data.goals };
  if (list.length) goals[day] = list;
  else delete goals[day];
  return { ...data, goals };
}

/** «Ta med til i dag»: målet flyttes fra dagen det sto på, og er ikke gjort. Et mål som er gjort, blir liggende. */
export function moveGoal(data: Data, from: DateKey, to: DateKey, id: string): Data {
  const goal = data.goals[from]?.find((g) => g.id === id);
  if (!goal || goal.done || from === to) return data;
  const next = removeGoal(data, from, id);
  return { ...next, goals: { ...next.goals, [to]: [...(next.goals[to] ?? []), goal] } };
}

/** Setter et slettet mål tilbake der det sto («Angre»). */
function insert<T extends Goal>(list: T[] | undefined, goal: T, index: number): T[] {
  const l = list ?? [];
  return l.some((g) => g.id === goal.id) ? l : [...l.slice(0, index), goal, ...l.slice(index)];
}

export function restoreGoal(data: Data, day: DateKey, goal: Goal, index: number): Data {
  return { ...data, goals: { ...data.goals, [day]: insert(data.goals[day], goal, index) } };
}

export function restoreWeekGoal(data: Data, week: DateKey, goal: WeekGoal, index: number): Data {
  return setWeek(data, week, insert(data.weekGoals[week], goal, index));
}

/** Ny liste for én uke. En tom uke tas bort. */
function setWeek(data: Data, week: DateKey, list: WeekGoal[]): Data {
  const weekGoals = { ...data.weekGoals };
  if (list.length) weekGoals[week] = list;
  else delete weekGoals[week];
  return { ...data, weekGoals };
}

/** Et mål for uka. `week` er mandagen i uka (se `weekKey`), her og i de andre under. */
export function addWeekGoal(data: Data, week: DateKey, text: string, id = newId('g')): Data {
  const t = text.trim();
  if (!t) return data;
  return setWeek(data, week, [...(data.weekGoals[week] ?? []), { id, text: t, done: false }]);
}

/** Huker av målet på dagen `day`, eller tar haken bort. */
export function toggleWeekGoal(data: Data, week: DateKey, id: string, day: DateKey): Data {
  const list = data.weekGoals[week];
  if (!list) return data;
  return setWeek(
    data,
    week,
    list.map((g) => (g.id !== id ? g : g.done ? { id: g.id, text: g.text, done: false } : { ...g, done: true, doneOn: day }))
  );
}

export function removeWeekGoal(data: Data, week: DateKey, id: string): Data {
  return setWeek(data, week, (data.weekGoals[week] ?? []).filter((g) => g.id !== id));
}

/** «Ta med til denne uka»: som `moveGoal`, for uka. */
export function moveWeekGoal(data: Data, from: DateKey, to: DateKey, id: string): Data {
  const goal = data.weekGoals[from]?.find((g) => g.id === id);
  if (!goal || goal.done || from === to) return data;
  const next = removeWeekGoal(data, from, id);
  return setWeek(next, to, [...(next.weekGoals[to] ?? []), goal]);
}

/** «Ikke i dag»: ingen mål denne dagen, og ingen flere spørsmål om det. */
export function skipGoals(data: Data, day: DateKey): Data {
  return { ...data, goalsSkipped: { ...data.goalsSkipped, [day]: true } };
}

export function updateSettings(data: Data, patch: Partial<Settings>): Data {
  return { ...data, settings: { ...data.settings, ...patch } };
}

/** Flytter elementet på plass `from` til plass `to`. Utenfor lista: uendret. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) return list;
  const out = [...list];
  const [item] = out.splice(from, 1);
  out.splice(to, 0, item);
  return out;
}

/** Ny rekkefølge på vanene: vanen `id` flyttes til plass `to`. Rekkefølgen gjelder I dag og widgetene. */
export function moveHabit(data: Data, id: string, to: number): Data {
  const from = data.habits.findIndex((h) => h.id === id);
  const habits = moveItem(data.habits, from, to);
  return habits === data.habits ? data : { ...data, habits };
}
