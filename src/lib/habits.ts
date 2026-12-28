import { tr } from '@/i18n';

import { addDays, compareKeys, daysBetween, firstDay, pickedDay, PLAN_DAYS, startOfWeek, formatShort, isoWeek, weekdayIndex, weekKey, weekOrder, type DateKey, type WeekStart } from './dates';
import { showsWeekNumber } from './region';
import type { Data, Goal, Habit, WeekGoal } from './types';

export const isWeekly = (h: Habit) => h.schedule.kind === 'weekly';

/** Fantes vanen denne dagen? */
export const existsOn = (h: Habit, day: DateKey) => compareKeys(day, h.createdAt) >= 0;

/** Skal vanen gjøres denne dagen? Ukentlige vaner kan gjøres hvilken som helst dag. */
export function isScheduled(h: Habit, day: DateKey): boolean {
  if (!existsOn(h, day)) return false;
  switch (h.schedule.kind) {
    case 'daily':
    case 'weekly':
      return true;
    case 'days':
      return !!h.schedule.days[weekdayIndex(day)];
  }
}

export function valueOn(data: Pick<Data, 'logs'>, habitId: string, day: DateKey): number {
  const v = data.logs[day]?.[habitId];
  return typeof v === 'number' ? v : 0;
}

/** Andel gjort, 0–1. */
export function fractionFor(h: Habit, value: number): number {
  if (h.type === 'count' && !isWeekly(h)) return Math.min(value / Math.max(h.target, 1), 1);
  return value >= 1 ? 1 : 0;
}

export const isDone = (h: Habit, value: number) => fractionFor(h, value) >= 1;

/** Andel gjort for en vane en dag, eller null når vanen ikke gjaldt den dagen. */
export function fractionOn(data: Pick<Data, 'logs'>, h: Habit, day: DateKey): number | null {
  if (!isScheduled(h, day)) return null;
  return fractionFor(h, valueOn(data, h.id, day));
}

/** Daglige vaner (ikke ukentlige) som gjelder denne dagen. */
export function dailyHabitsOn(habits: Habit[], day: DateKey): Habit[] {
  return habits.filter((h) => !isWeekly(h) && isScheduled(h, day));
}

/** Daglige vaner som fantes, men ikke skal gjøres denne dagen (valgte ukedager). */
export function restingHabitsOn(habits: Habit[], day: DateKey): Habit[] {
  return habits.filter((h) => !isWeekly(h) && existsOn(h, day) && !isScheduled(h, day));
}

export function weeklyHabitsOn(habits: Habit[], day: DateKey): Habit[] {
  return habits.filter((h) => isWeekly(h) && existsOn(h, day));
}

/**
 * Hvor mange dager i uka som inneholder `day` vanen er gjort. Uka er mandag–søndag, eller
 * søndag–lørdag når den starter på søndag (se `weekStartOf`).
 */
export function weekCount(data: Pick<Data, 'logs'>, h: Habit, day: DateKey, weekStart: WeekStart = 'mon'): number {
  const first = startOfWeek(day, weekStart);
  let n = 0;
  for (let i = 0; i < 7; i++) {
    if (valueOn(data, h.id, addDays(first, i)) >= 1) n++;
  }
  return n;
}

export function weeklyTarget(h: Habit): number {
  return h.schedule.kind === 'weekly' ? h.schedule.times : 7;
}

export function goalsOn(data: Pick<Data, 'goals'>, day: DateKey): Goal[] {
  return data.goals[day] ?? [];
}

/**
 * Målene fra i går som ikke ble gjort, og som man kan ta med til i dag. Har man sagt «Ikke i dag»,
 * spør vi ikke om dem heller (før man legger til et mål likevel).
 */
export function leftoverGoals(data: Pick<Data, 'goals' | 'goalsSkipped'>, today: DateKey): Goal[] {
  if (data.goalsSkipped[today] && !goalsOn(data, today).length) return [];
  return goalsOn(data, addDays(today, -1)).filter((g) => !g.done);
}

/**
 * Målene for uka som vises på dagen `day`: de som ikke er gjort, og de som ble gjort den dagen. På en
 * eldre dag vises bare de som ble gjort da (`open` er av), for resten kan man ikke gjøre noe med.
 */
export function weekGoalsOn(data: Pick<Data, 'weekGoals'>, day: DateKey, weekStart: WeekStart, open: boolean): WeekGoal[] {
  return (data.weekGoals[weekKey(day, weekStart)] ?? []).filter((g) => (g.done ? g.doneOn === day : open));
}

/** Første dag i uka: målene for forrige uke som ikke ble gjort, som man kan ta med til denne uka. */
export function leftoverWeekGoals(data: Pick<Data, 'goals' | 'goalsSkipped' | 'weekGoals'>, today: DateKey, weekStart: WeekStart): WeekGoal[] {
  if (startOfWeek(today, weekStart) !== today) return [];
  if (data.goalsSkipped[today] && !goalsOn(data, today).length) return [];
  return (data.weekGoals[weekKey(addDays(today, -7), weekStart)] ?? []).filter((g) => !g.done);
}

/** «Denne uka», «Neste uke», «Forrige uke», «Uke 47» eller «Uka fra 15. nov.». */
export function weekName(day: DateKey, today: DateKey, weekStart: WeekStart): string {
  const n = Math.round(daysBetween(startOfWeek(today, weekStart), startOfWeek(day, weekStart)) / 7);
  if (n === 0) return tr.goals.thisWeek;
  if (n === 1) return tr.goals.nextWeek;
  if (n === -1) return tr.goals.lastWeek;
  return showsWeekNumber(weekStart) ? tr.goals.weekNumber(isoWeek(day)) : tr.goals.weekFrom(formatShort(startOfWeek(day, weekStart)));
}

/**
 * Dagen målskjermen gjelder: `day` fra lenken når den er i dag eller fram i tid (så langt man kan
 * planlegge), ellers i dag. Mål kan ikke legges til på dager som har vært.
 */
export function planDay(day: string | undefined, today: DateKey): DateKey {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return today;
  return pickedDay(day, today, today, addDays(today, PLAN_DAYS));
}

/** «Dagens mål», «Mål for i morgen» eller «Mål for lørdag». */
export function goalsTitle(day: DateKey, today: DateKey): string {
  const ahead = daysBetween(today, day);
  if (ahead <= 0) return tr.goals.title;
  return ahead === 1 ? tr.goals.titleTomorrow : tr.goals.titleOn(tr.dates.weekdayLong[weekdayIndex(day)]);
}

/** Navnene i en setning: «Gå en tur, Drikke vann og Lese». */
export function joinNames(names: string[]): string {
  if (names.length < 2) return names.join('');
  return names.slice(0, -1).join(', ') + tr.common.and + names[names.length - 1];
}

/** Daglige vaner som ikke er gjort, i den rekkefølgen de bør tas: de med påminnelse først, etter klokkeslett. */
export function openHabitsOn(data: Data, day: DateKey): Habit[] {
  const open = dailyHabitsOn(data.habits, day).filter((h) => !isDone(h, valueOn(data, h.id, day)));
  const timed = open.filter((h) => h.reminder).sort((a, b) => compareKeys(a.reminder!, b.reminder!));
  return [...timed, ...open.filter((h) => !h.reminder)];
}

/** Neste daglige vane som ikke er gjort. */
export function nextHabit(data: Data, day: DateKey): Habit | null {
  return openHabitsOn(data, day)[0] ?? null;
}

export type DayStats = { done: number; total: number; average: number | null };

/** Alt samlet for en dag: daglige vaner og dagens mål (ukentlige vaner holdes utenfor). */
export function dayStats(data: Data, day: DateKey): DayStats {
  const values: number[] = [];
  for (const h of dailyHabitsOn(data.habits, day)) values.push(fractionFor(h, valueOn(data, h.id, day)));
  for (const g of goalsOn(data, day)) values.push(g.done ? 1 : 0);
  const done = values.filter((v) => v >= 1).length;
  const average = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  return { done, total: values.length, average };
}

export type PeriodSummary =
  | { kind: 'new' }
  | { kind: 'days'; done: number; of: number }
  | { kind: 'times'; done: number }
  | { kind: 'amount'; sum: number; unit: string };

/** Oppsummering for de `n` siste dagene som slutter med `end`. */
export function periodSummary(data: Data, h: Habit, end: DateKey, n: number): PeriodSummary {
  if (daysBetween(h.createdAt, end) === 0) return { kind: 'new' };
  let done = 0;
  let of = 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const day = addDays(end, -i);
    if (!isScheduled(h, day)) continue;
    const v = valueOn(data, h.id, day);
    of++;
    if (isDone(h, v)) done++;
    sum += v;
  }
  if (isWeekly(h)) return { kind: 'times', done };
  if (h.type === 'count') return { kind: 'amount', sum, unit: h.unit };
  return { kind: 'days', done, of };
}

export function summaryText(s: PeriodSummary): string {
  switch (s.kind) {
    case 'new':
      return tr.habits.newToday;
    case 'days':
      return tr.habits.daysOf(s.done, s.of);
    case 'times':
      return tr.habits.times(s.done);
    case 'amount':
      return tr.habits.total(s.sum, s.unit || tr.habits.defaultUnit);
  }
}

/**
 * Bare i dag og i går kan endres fra widgetene, varslene og uten videre i appen. En eldre dag kan
 * endres etter «Rett» (se `canChange`).
 */
export function isEditable(day: DateKey, today: DateKey): boolean {
  const diff = daysBetween(day, today);
  return diff === 0 || diff === 1;
}

/**
 * Kan dagen endres nå? I dag og i går alltid, og en eldre dag når den er åpnet med «Rett» (`fixing`).
 * Aldri en dag fram i tid. `day` kan komme fra en lenke.
 */
export function canChange(day: string, today: DateKey, fixing: boolean): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  return isEditable(day, today) || (fixing && compareKeys(day, today) < 0);
}

/** Vanen gjelder alle dager i uka (hver dag, eller alle sju dagene valgt). */
export function isEveryDay(h: Pick<Habit, 'schedule'>): boolean {
  return h.schedule.kind === 'daily' || (h.schedule.kind === 'days' && h.schedule.days.every(Boolean));
}

/** «Hver dag», «3 ganger i uka» eller dagene i ukas rekkefølge: «Man, Ons, Fre» / «Søn, Man, Ons». */
export function frequencyText(h: Habit, weekStart: WeekStart = 'mon'): string {
  switch (h.schedule.kind) {
    case 'daily':
      return tr.habits.everyDay;
    case 'weekly':
      return tr.habits.perWeek(h.schedule.times);
    case 'days': {
      const days = h.schedule.days;
      const chosen = weekOrder(weekStart).filter((i) => days[i]).map((i) => tr.dates.weekdayShort[i]);
      if (chosen.length === 7) return tr.habits.everyDay;
      if (chosen.length === 0) return tr.habits.noDays;
      return chosen.join(', ');
    }
  }
}

export function amountText(h: Habit, value: number): string {
  return tr.habits.amount(value, h.target, h.unit || tr.habits.defaultUnit);
}

/**
 * Den første dagen I dag kan bla tilbake til: den eldste dagen med en vane, en avhuking, et mål eller
 * dagbok. Aldri senere enn i går.
 */
export function firstDataDay(data: Pick<Data, 'habits' | 'logs' | 'goals' | 'weekGoals' | 'journal'>, today: DateKey): DateKey {
  const weekGoals = Object.values(data.weekGoals).flatMap((list) => list.flatMap((g) => g.doneOn ?? []));
  return firstDay([...data.habits.map((h) => h.createdAt), ...Object.keys(data.logs), ...Object.keys(data.goals), ...weekGoals, ...Object.keys(data.journal ?? {})], today);
}
