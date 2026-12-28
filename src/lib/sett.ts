import { addDays, compareKeys, toKey, type DateKey } from './dates';
import { isScheduled, valueOn } from './habits';
import { setValue } from './state';
import type { Data, Habit, Settings } from './types';

/**
 * Koblingen til Sett, treningsappen (egeiran/sett). Sett skriver `shared/sett.json` i Vane sin App
 * Group med øktene per dag, rutinene, kroppsvekten og økta som pågår. Vane leser fila når appen
 * starter og kommer fram igjen (`settStore.ts`), og bruker den når modulen `sett` er på:
 * - En vane med `sett` hukes av de dagene det finnes en økt (alle, eller fra valgte rutiner).
 * - I dag viser dagens økter og økta som pågår.
 * - Proteinhjelperen får den nyeste kroppsvekten.
 *
 * Formatet er en avtale mellom to apper som oppdateres hver for seg: felt legges bare til, og det
 * Vane ikke kjenner, ses bort fra. En fil med høyere `schema` enn `SETT_SCHEMA` brukes ikke. Sett har
 * samme type i `src/lib/vaneLink.ts`.
 */
export const SETT_GROUP = 'group.no.egeiran.vane';
export const SETT_FILE = 'sett.json';
export const SETT_SCHEMA = 1;
/** Sett skriver øktene for så mange dager. Eldre dager rører Vane ikke. */
const SETT_DAYS = 400;

export type SettWorkout = { id: string; routineId: string | null; title: string; min: number; sets: number };

export type SettFile = {
  writtenAt: number;
  routines: { id: string; name: string }[];
  days: Record<DateKey, SettWorkout[]>;
  bodyWeight: { g: number; at: number } | null;
  active: { workoutId: string; routineId: string | null; title: string; startedAt: number } | null;
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

function readWorkout(w: unknown): SettWorkout | null {
  if (!isObj(w) || !isStr(w.id)) return null;
  return {
    id: w.id,
    routineId: isStr(w.routineId) ? w.routineId : null,
    title: isStr(w.title) ? w.title : '',
    min: isNum(w.min) ? Math.max(0, Math.round(w.min)) : 0,
    sets: isNum(w.sets) ? Math.max(0, Math.round(w.sets)) : 0,
  };
}

/** Leser fila. Det som ikke kan leses, hoppes over; en fil som ikke er fra Sett, gir `null`. */
export function readSettFile(text: string): SettFile | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(raw) || raw.app !== 'sett' || !isNum(raw.schema) || raw.schema > SETT_SCHEMA) return null;
  const days: SettFile['days'] = {};
  if (isObj(raw.days))
    for (const [day, list] of Object.entries(raw.days)) {
      if (!isDay(day) || !Array.isArray(list)) continue;
      const workouts = list.map(readWorkout).filter((w): w is SettWorkout => w !== null);
      if (workouts.length) days[day] = workouts;
    }
  const bw = raw.bodyWeight;
  const active = raw.active;
  return {
    writtenAt: isNum(raw.writtenAt) ? raw.writtenAt : 0,
    routines: Array.isArray(raw.routines) ? raw.routines.filter((r): r is { id: string; name: string } => isObj(r) && isStr(r.id) && isStr(r.name)).map((r) => ({ id: r.id, name: r.name })) : [],
    days,
    bodyWeight: isObj(bw) && isNum(bw.g) && isNum(bw.at) && bw.g > 0 ? { g: bw.g, at: bw.at } : null,
    active:
      isObj(active) && isStr(active.workoutId) && isNum(active.startedAt)
        ? { workoutId: active.workoutId, routineId: isStr(active.routineId) ? active.routineId : null, title: isStr(active.title) ? active.title : '', startedAt: active.startedAt }
        : null,
  };
}

export const settOn = (s: Pick<Settings, 'modules'>) => !!s.modules.sett;

/** Om en av øktene teller for vanen: alle økter, eller bare fra rutinene som er valgt. */
export function countsFor(h: Pick<Habit, 'sett'>, workouts: SettWorkout[]): boolean {
  const link = h.sett;
  if (!link || !workouts.length) return false;
  return link.routines === null || workouts.some((w) => w.routineId !== null && link.routines!.includes(w.routineId));
}

/**
 * Huker av vanene som er koblet til Sett. `settMarks` husker hvilke haker Sett har satt, så:
 * - En dag med en økt får haken, hvis vanen skal gjøres den dagen og ikke allerede er gjort.
 * - Blir økta slettet i Sett, tas bare en hake Sett selv satte, bort igjen.
 * - Tar man bort en hake Sett satte, settes den ikke på igjen.
 * Sett kan huke av dager som er eldre enn i går (en økt lagt inn i etterkant), men bare innenfor
 * dagene fila har, og aldri før vanen fantes. Gir de samme dataene tilbake når ingenting endres.
 */
export function applySett(data: Data, file: SettFile, today: DateKey): Data {
  const linked = data.habits.filter((h) => h.sett && h.type === 'check');
  // Merker for vaner som er slettet eller ikke lenger koblet, glemmes. Hakene blir stående.
  const linkedIds = new Set(linked.map((h) => h.id));
  const first = addDays(toKey(new Date(file.writtenAt || Date.now())), -SETT_DAYS);
  let next = data;
  let marks = data.settMarks;
  const days = new Set([...Object.keys(file.days), ...Object.keys(data.settMarks)]);
  for (const day of days) {
    if (compareKeys(day, first) < 0 || compareKeys(day, today) > 0) continue;
    const workouts = file.days[day] ?? [];
    const before = marks[day] ?? [];
    let dayMarks = before.filter((id) => linkedIds.has(id));
    for (const h of linked) {
      if (!isScheduled(h, day)) continue;
      const marked = dayMarks.includes(h.id);
      const counts = countsFor(h, workouts);
      const value = valueOn(next, h.id, day);
      if (counts && !marked && value < 1) {
        next = setValue(next, h.id, day, 1);
        dayMarks = [...dayMarks, h.id];
      } else if (!counts && marked) {
        if (value >= 1) next = setValue(next, h.id, day, 0);
        dayMarks = dayMarks.filter((id) => id !== h.id);
      }
    }
    if (dayMarks.length !== before.length || dayMarks.some((id, i) => id !== before[i])) {
      marks = { ...marks };
      if (dayMarks.length) marks[day] = dayMarks;
      else delete marks[day];
    }
  }
  return next === data && marks === data.settMarks ? data : { ...next, settMarks: marks };
}

/**
 * Etter at brukeren har huket av eller tatt bort haken på en dag som har vært: tar man den bort, skal
 * Sett ikke sette den på igjen, også når det var en selv som satte den. Setter man den på, er den ens
 * egen, og blir stående om økta slettes. I dag gjelder ikke dette: da kan økta komme senere.
 */
export function keepOwnChoice(data: Data, habitId: string, day: DateKey, today: DateKey): Data {
  const habit = data.habits.find((h) => h.id === habitId);
  if (!habit?.sett || compareKeys(day, today) >= 0) return data;
  const others = (data.settMarks[day] ?? []).filter((id) => id !== habitId);
  const marks = valueOn(data, habitId, day) < 1 ? [...others, habitId] : others;
  const settMarks = { ...data.settMarks };
  if (marks.length) settMarks[day] = marks;
  else delete settMarks[day];
  return { ...data, settMarks };
}

/** Øktene fra Sett en dag. */
export const settWorkoutsOn = (file: SettFile | null, day: DateKey): SettWorkout[] => file?.days[day] ?? [];

/** Økta som pågår, når den startet i dag eller i går (en glemt økt vises ikke for alltid). */
export function settActive(file: SettFile | null, today: DateKey): SettFile['active'] {
  const a = file?.active;
  return a && compareKeys(toKey(new Date(a.startedAt)), addDays(today, -1)) >= 0 ? a : null;
}
