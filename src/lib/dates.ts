/**
 * Datoer som lokale nøkler på formen 'YYYY-MM-DD'.
 * All aritmetikk går via lokale Date-objekter, så sommertid ikke gir hull.
 */
import { tr } from '@/i18n';

export type DateKey = string;

/** Hvilken dag uka starter på. Ukedagene i dataene er alltid mandag = 0, uansett ukestart. */
export type WeekStart = 'mon' | 'sun';

const pad = (n: number) => (n < 10 ? '0' : '') + n;

export function toKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromKey(key: DateKey): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayKey(now: Date = new Date()): DateKey {
  return toKey(now);
}

export function addDays(key: DateKey, n: number): DateKey {
  const d = fromKey(key);
  return toKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

/** Antall dager fra `a` til `b` (positivt når b er senere). */
export function daysBetween(a: DateKey, b: DateKey): number {
  const da = fromKey(a);
  const db = fromKey(b);
  const ua = Date.UTC(da.getFullYear(), da.getMonth(), da.getDate());
  const ub = Date.UTC(db.getFullYear(), db.getMonth(), db.getDate());
  return Math.round((ub - ua) / 86400000);
}

/** Ukedag med mandag = 0 … søndag = 6. */
export function weekdayIndex(key: DateKey): number {
  return (fromKey(key).getDay() + 6) % 7;
}

/** Hvor mange dager `key` er etter første dag i uka. */
export function dayOfWeek(key: DateKey, weekStart: WeekStart = 'mon'): number {
  return weekStart === 'mon' ? weekdayIndex(key) : fromKey(key).getDay();
}

/** Første dag i uka `key` ligger i: mandagen, eller søndagen når uka starter på søndag. */
export function startOfWeek(key: DateKey, weekStart: WeekStart = 'mon'): DateKey {
  return addDays(key, -dayOfWeek(key, weekStart));
}

/** Mandagen i uka `key` vises i. Når uka starter på søndag, er det dagen etter starten. */
export function weekKey(key: DateKey, weekStart: WeekStart): DateKey {
  return addDays(startOfWeek(key, weekStart), weekStart === 'mon' ? 0 : 1);
}

/** Ukedagene (mandag = 0) i den rekkefølgen de vises: mandag–søndag eller søndag–lørdag. */
export function weekOrder(weekStart: WeekStart): number[] {
  return weekStart === 'mon' ? [0, 1, 2, 3, 4, 5, 6] : [6, 0, 1, 2, 3, 4, 5];
}

/** ISO-ukenummer. */
export function isoWeek(key: DateKey): number {
  const d = fromKey(key);
  const thursday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - weekdayIndex(key) + 3);
  const firstThursday = new Date(thursday.getFullYear(), 0, 4);
  const diff = daysBetween(toKey(firstThursday), toKey(thursday));
  return 1 + Math.round((diff - 3 + ((firstThursday.getDay() + 6) % 7)) / 7);
}

export function compareKeys(a: DateKey, b: DateKey): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** «Lørdag 17. oktober» / «Saturday, October 17» */
export function formatLong(key: DateKey): string {
  const d = fromKey(key);
  return tr.dates.long(tr.dates.weekdayLong[weekdayIndex(key)], d.getDate(), tr.dates.months[d.getMonth()]);
}

/** «4. november 2026» / «November 4, 2026» */
export function formatFull(key: DateKey): string {
  const d = fromKey(key);
  return tr.dates.full(d.getDate(), tr.dates.months[d.getMonth()], d.getFullYear());
}

/** «17. okt» / «Oct 17» */
export function formatShort(key: DateKey): string {
  const d = fromKey(key);
  return tr.dates.short(d.getDate(), tr.dates.monthsShort[d.getMonth()]);
}

/** «I dag», «I går», «I morgen» eller «Fredag 9. oktober». */
export function relativeDayName(key: DateKey, today: DateKey): string {
  const diff = daysBetween(key, today);
  if (diff === 0) return tr.dates.today;
  if (diff === 1) return tr.dates.yesterday;
  if (diff === -1) return tr.dates.tomorrow;
  return formatLong(key);
}

/**
 * Den første dagen man kan bla tilbake til: den eldste dagen i `days` (dager med data), men aldri
 * senere enn i går. Alle dagene kan leses, men bare i dag og i går kan endres.
 */
export function firstDay(days: Iterable<DateKey>, today: DateKey): DateKey {
  let first = addDays(today, -1);
  for (const d of days) if (/^\d{4}-\d{2}-\d{2}$/.test(d) && compareKeys(d, first) < 0) first = d;
  return first;
}

/** Så langt fram kan man planlegge: ett år. */
export const PLAN_DAYS = 365;

/** Alle dagene fra og med `first` til og med `last`, eldst først. */
export function daysFrom(first: DateKey, last: DateKey): DateKey[] {
  const n = Math.max(0, daysBetween(first, last));
  return Array.from({ length: n + 1 }, (_, i) => addDays(first, i));
}

/** Første dag i hver uke fra uka `first` ligger i, til og med uka `last` ligger i. Eldst først. */
export function weekStarts(first: DateKey, last: DateKey, weekStart: WeekStart = 'mon'): DateKey[] {
  const from = startOfWeek(first, weekStart);
  const to = startOfWeek(last, weekStart);
  const n = Math.max(0, Math.round(daysBetween(from, to) / 7));
  return Array.from({ length: n + 1 }, (_, i) => addDays(from, i * 7));
}

/** Fram i tid (kan planlegges), i dag, i går eller en eldre dag (som bare kan leses). */
export type DayWhen = 'future' | 'today' | 'yesterday' | 'older';

export function dayWhen(key: DateKey, today: DateKey): DayWhen {
  const diff = daysBetween(key, today);
  return diff < 0 ? 'future' : diff === 0 ? 'today' : diff === 1 ? 'yesterday' : 'older';
}

/**
 * Dagen som vises når `picked` er valgt. `null` er alltid i dag. En dag før `first` eller etter `last`
 * (den første og siste dagen man kan bla til) blir også i dag.
 */
export function pickedDay(picked: DateKey | null, today: DateKey, first: DateKey = addDays(today, -1), last: DateKey = today): DateKey {
  if (picked === null) return today;
  return compareKeys(picked, first) >= 0 && compareKeys(picked, last) <= 0 ? picked : today;
}

/** «i dag», «i går», «i morgen» eller ukedagen inne i en setning: «Ikke fredag», og «på fredag» fram i tid. */
export function inlineDayName(key: DateKey, today: DateKey): string {
  const diff = daysBetween(key, today);
  if (diff === 0) return tr.dates.todayInline;
  if (diff === 1) return tr.dates.yesterdayInline;
  if (diff === -1) return tr.dates.tomorrowInline;
  const weekday = tr.dates.weekdayLong[weekdayIndex(key)];
  return diff < 0 ? tr.dates.onWeekday(weekday) : tr.dates.weekdayInline(weekday);
}

/** «I dag», «I går», «I morgen» eller bare ukedagen: «Fredag». */
export function relativeWeekday(key: DateKey, today: DateKey): string {
  const diff = daysBetween(key, today);
  if (diff === 0) return tr.dates.today;
  if (diff === 1) return tr.dates.yesterday;
  if (diff === -1) return tr.dates.tomorrow;
  return tr.dates.weekday(tr.dates.weekdayLong[weekdayIndex(key)]);
}

export type Time = { hour: number; minute: number };

export function parseTime(value: string): Time {
  const [h, m] = value.split(':').map(Number);
  return { hour: Number.isFinite(h) ? h : 8, minute: Number.isFinite(m) ? m : 0 };
}

/** Minutter etter midnatt: «07:30» er 450. */
export function minutesOf(value: string): number {
  const t = parseTime(value);
  return t.hour * 60 + t.minute;
}

/** Klokkeslettet slik det lagres: «18:05». Bruk `displayTime` for å vise det. */
export function formatTime({ hour, minute }: Time): string {
  return `${pad(hour)}:${pad(minute)}`;
}

/** Et lagret klokkeslett slik det vises: «18:05», eller «6:05 PM» med 12-timersklokke. */
export function displayTime(value: string, clock24: boolean): string {
  const { hour, minute } = parseTime(value);
  if (clock24) return formatTime({ hour, minute });
  return tr.dates.time12(hour % 12 || 12, pad(minute), hour >= 12);
}

/** Legger til minutter på et klokkeslett innenfor døgnet (ikke over midnatt). */
export function shiftTime(value: string, minutes: number, min = 0, max = 23 * 60 + 45): string {
  const t = parseTime(value);
  const total = Math.min(max, Math.max(min, t.hour * 60 + t.minute + minutes));
  return formatTime({ hour: Math.floor(total / 60), minute: total % 60 });
}

/** Dato og klokkeslett som et lokalt Date-objekt. */
export function atTime(key: DateKey, value: string): Date {
  const d = fromKey(key);
  const t = parseTime(value);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), t.hour, t.minute);
}
