import { daysBetween, formatFull, formatShort, inlineDayName, toKey, type DateKey } from './dates';
import { showTime } from './region';

/**
 * Et tidspunkt som har vært, delt i dag og klokkeslett. Den siste uka står dagen som «i dag»,
 * «i går» eller ukedagen, ellers datoen (med året hvis det ikke er i år, ellers ser det nytt ut).
 * Null når tidspunktet ikke kan leses eller er fram i tid (klokka er stilt tilbake).
 */
export function pastMoment(at: Date, today: DateKey): { day: string; time: string } | null {
  if (Number.isNaN(at.getTime())) return null;
  const key = toKey(at);
  const diff = daysBetween(key, today);
  if (diff < 0) return null;
  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  const day = diff <= 6 ? inlineDayName(key, today) : sameYear ? formatShort(key) : formatFull(key);
  const time = showTime(`${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`);
  return { day, time };
}
