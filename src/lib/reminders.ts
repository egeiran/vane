import { tr } from '@/i18n';

import { addDays, atTime, daysBetween, formatFull, formatShort, inlineDayName, todayKey, toKey, type DateKey } from './dates';
import { isDone, isScheduled, isWeekly, valueOn, weekCount, weeklyTarget } from './habits';
import { showTime, weekStartOf } from './region';
import type { Data, Habit, Settings } from './types';

export const CATEGORY_CHECK = 'habit-check';
export const CATEGORY_COUNT = 'habit-count';
export const ACTION_DONE = 'done';
export const ACTION_INC = 'inc';
export const ACTION_SNOOZE = 'snooze';

/**
 * Hvor mange dager fram påminnelser kan legges inn. Appen fyller på hver gang den åpnes. Har man
 * få påminnelser, rekker de lenger fram, så lenge de holder seg under `MAX_REMINDERS`.
 */
export const DAYS_AHEAD = 28;
/**
 * iOS holder maks 64 planlagte varsler per app; morgen- og kveldsvarselet og «om 1 time» trenger også
 * plass. Varslene dagen før en fast utgift (`planRecurringReminders`) trekkes fra denne grensen.
 */
export const MAX_REMINDERS = 56;

export type PlannedReminder = {
  id: string;
  date: Date;
  title: string;
  body: string;
  category: string;
  data: { kind: 'habit'; habitId: string; day: DateKey };
};

/** Morgenvarselet. Teksten leses når varselet legges inn, på språket appen har da. */
export const MORNING = {
  id: 'morning',
  get title() {
    return tr.notifications.morningTitle;
  },
  get body() {
    return tr.notifications.morningBody;
  },
};

/** Kveldsvarselet for dagboken. Bare når dagboken er på og varselet er slått på. */
export const EVENING = {
  id: 'evening',
  get title() {
    return tr.notifications.eveningTitle;
  },
  get body() {
    return tr.notifications.eveningBody;
  },
};

export const wantsEvening = (s: Settings) => s.modules.journal && s.eveningEnabled;

function bodyFor(data: Data, h: Habit, day: DateKey): string {
  if (isWeekly(h)) return tr.notifications.weeklyBody(weekCount(data, h, day, weekStartOf(data.settings)), weeklyTarget(h));
  if (h.type === 'count') return tr.notifications.countBody(h.target, h.unit || tr.habits.defaultUnit);
  return tr.notifications.checkBody;
}

/**
 * Påminnelser for de neste dagene. Vaner som allerede er gjort (eller ukemål som er nådd)
 * får ingen påminnelse – varsler skal være en hjelp, ikke mas.
 */
export function planReminders(data: Data, now: Date = new Date(), max = MAX_REMINDERS): PlannedReminder[] {
  if (!data.settings.remindersEnabled) return [];
  const today = todayKey(now);
  const out: PlannedReminder[] = [];
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const day = addDays(today, i);
    for (const h of data.habits) {
      if (!h.reminder || !isScheduled(h, day)) continue;
      const date = atTime(day, h.reminder);
      if (date.getTime() <= now.getTime()) continue;
      if (isDone(h, valueOn(data, h.id, day))) continue;
      if (isWeekly(h) && weekCount(data, h, day, weekStartOf(data.settings)) >= weeklyTarget(h)) continue;
      out.push({
        id: `habit:${h.id}:${day}`,
        date,
        title: h.name,
        body: bodyFor(data, h, day),
        category: h.type === 'count' && !isWeekly(h) ? CATEGORY_COUNT : CATEGORY_CHECK,
        data: { kind: 'habit', habitId: h.id, day },
      });
    }
  }
  out.sort((a, b) => a.date.getTime() - b.date.getTime());
  // Blir det for mange, kuttes de ved en hel dag, så alle vanene har påminnelser like langt fram.
  // Ville det bare blitt i dag igjen, fylles det heller opp til grensen.
  let planned = out;
  if (out.length > max) {
    const cutDay = out[max].data.day;
    const whole = out.filter((r) => r.data.day < cutDay);
    planned = whole.some((r) => r.data.day > today) ? whole : out.slice(0, max);
  }
  // Påminnelsene legges inn på nytt hver gang appen åpnes. Åpnes den ikke, er dette den siste, og
  // da sier den rolig fra. Er den nærmere enn to dager, åpner man appen før den kommer, så da sier
  // den ingenting. Morgenvarselet gjentas av seg selv og fortsetter uansett.
  const last = planned[planned.length - 1];
  if (last && last.data.day >= addDays(today, 2)) {
    planned = [...planned.slice(0, -1), { ...last, body: `${last.body} ${tr.notifications.openToContinue}` }];
  }
  return planned;
}

/**
 * Linja i Innstillinger om når påminnelsene sist ble lagt inn i bakgrunnen (`backgroundRefill.ts`),
 * eller null når det ikke har skjedd. `at` er tidspunktet som ISO-tekst. Den siste uka står dagen
 * som «i dag», «i går» eller ukedagen, ellers datoen (med året hvis det ikke er i år).
 */
export function backgroundRefillText(at: string | null, today: DateKey): string | null {
  if (!at) return null;
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return null;
  const key = toKey(d);
  const diff = daysBetween(key, today);
  // Et tidspunkt fram i tid (klokka er stilt tilbake) sier ingenting.
  if (diff < 0) return null;
  // Et år eller mer tilbake trenger året, ellers ser det nytt ut.
  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  const day = diff <= 6 ? inlineDayName(key, today) : sameYear ? formatShort(key) : formatFull(key);
  const time = showTime(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
  return tr.settings.backgroundRefill(day, time);
}
