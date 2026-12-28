import { tr } from '@/i18n';

import { addDays, compareKeys, formatFull, formatShort, fromKey, startOfWeek, toKey, weekdayIndex, type DateKey, type WeekStart } from './dates';
import type { Data, HabitInput } from './types';

/**
 * Dagene man har gjort en vane før den ble laget (#36). `target` er målet per dag da dagene ble
 * merket, så merkene kan regnes om hvis målet endres i skjemaet etterpå (se `fitPast`).
 */
export type Past = { target: number; days: Record<DateKey, number> };

export const NO_PAST: Past = { target: 1, days: {} };

/** Det kalenderen trenger å vite om en vane som ikke er lagret ennå. */
export type PastHabit = Pick<HabitInput, 'name' | 'color' | 'type' | 'target' | 'schedule'>;

/** Målet per dag: 1 for ja/nei og for vaner med ganger i uka. */
export const pastTarget = (h: Pick<PastHabit, 'type' | 'target' | 'schedule'>): number =>
  h.type === 'count' && h.schedule.kind !== 'weekly' ? Math.max(2, Math.round(h.target)) : 1;

/** Kan dagen merkes? Ikke dager som kommer, og ikke ukedager vanen ikke gjelder. */
export const canMark = (h: Pick<PastHabit, 'schedule'>, day: DateKey, today: DateKey): boolean =>
  compareKeys(day, today) <= 0 && (h.schedule.kind !== 'days' || !!h.schedule.days[weekdayIndex(day)]);

/**
 * Merkene slik de gjelder for vanen nå: en dag som var gjort, er fortsatt gjort når målet eller typen
 * endres, og dager vanen ikke gjelder, tas ikke med.
 */
export function fitPast(past: Past, h: PastHabit, today: DateKey): Past {
  const target = pastTarget(h);
  const days: Past['days'] = {};
  for (const [day, value] of Object.entries(past.days)) {
    if (value > 0 && canMark(h, day, today)) days[day] = value >= past.target ? target : Math.min(value, target);
  }
  return { target, days };
}

/** Ett trykk: legger til én til målet er nådd, og tømmer så dagen igjen. */
export function tapPast(past: Past, h: PastHabit, day: DateKey, today: DateKey): Past {
  const fit = fitPast(past, h, today);
  if (!canMark(h, day, today)) return fit;
  const { [day]: value = 0, ...rest } = fit.days;
  return { target: fit.target, days: value >= fit.target ? rest : { ...rest, [day]: value + 1 } };
}

/** Den første merkede dagen. Vanen regnes fra den. */
export const firstMark = (past: Past): DateKey | null => Object.keys(past.days).sort()[0] ?? null;

/** Merkene en vane har fra før (oppstarten åpnet på nytt). */
export function pastOf(data: Pick<Data, 'logs'>, habit: PastHabit & { id: string }): Past {
  const days: Past['days'] = {};
  for (const [day, log] of Object.entries(data.logs)) if (log[habit.id] > 0) days[day] = log[habit.id];
  return { target: pastTarget(habit), days };
}

/**
 * Legger merkene inn på en ny vane: hakene settes, og vanen regnes fra den første merkede dagen
 * (eller i dag uten merker). Erstatter hakene vanen har fra før, så den er bare for nye vaner.
 */
export function applyPast(data: Data, habitId: string, past: Past, today: DateKey): Data {
  const habit = data.habits.find((h) => h.id === habitId);
  if (!habit) return data;
  const fit = fitPast(past, habit, today);
  const logs: Data['logs'] = {};
  for (const day of new Set([...Object.keys(data.logs), ...Object.keys(fit.days)])) {
    const { [habitId]: _old, ...log } = data.logs[day] ?? {};
    if (fit.days[day]) log[habitId] = fit.days[day];
    if (Object.keys(log).length) logs[day] = log;
  }
  const createdAt = firstMark(fit) ?? today;
  return { ...data, logs, habits: data.habits.map((h) => (h.id === habitId ? { ...h, createdAt } : h)) };
}

/** «5. okt», med år når det ikke er i år. */
const dayText = (day: DateKey, today: DateKey) => (day.slice(0, 4) === today.slice(0, 4) ? formatShort(day) : formatFull(day));

/** «18 ganger siden 5. okt», eller null uten merker. */
export function pastSummary(past: Past, today: DateKey): string | null {
  const first = firstMark(past);
  return first && tr.past.since(Object.keys(past.days).length, dayText(first, today));
}

/** «Regnes fra 5. okt · 18 ganger», eller null uten merker. */
export function pastCounts(past: Past, today: DateKey): string | null {
  const first = firstMark(past);
  return first && tr.past.countsFrom(dayText(first, today), Object.keys(past.days).length);
}

/** Ukene i måneden (`YYYY-MM`), som rader på sju. Dager i andre måneder er `null`. */
export function monthRows(month: string, weekStart: WeekStart): (DateKey | null)[][] {
  const first = fromKey(`${month}-01`);
  const last = toKey(new Date(first.getFullYear(), first.getMonth() + 1, 0));
  const rows: (DateKey | null)[][] = [];
  for (let start = startOfWeek(`${month}-01`, weekStart); compareKeys(start, last) <= 0; start = addDays(start, 7)) {
    rows.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((d) => (d.startsWith(month) ? d : null)));
  }
  return rows;
}
