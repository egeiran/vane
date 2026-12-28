import { tr } from '@/i18n';
import type { ProteinWidgetItem, ProteinWidgetMeal, ProteinWidgetProps } from '@/widgets/types';

import { minutesOf, type DateKey } from './dates';
import { amountText, canEditFood, dayTotals, entriesOn, entryTime, foodOn, goalOn, mealById, mealName, suggestionKey, suggestions, visibleMeals } from './food';
import { suggestionEntry } from './foodItems';
import { addEntry, removeEntry } from './foodState';
import type { FoodData, Settings } from './types';

/** Forslag per måltid i widgeten. Den lille viser det første, den mellomstore begge. */
export const WIDGET_SUGGESTIONS = 2;

/**
 * Det protein-widgeten viser for en dag: summen, målet og forslagene for hvert synlige måltid.
 * Widgeten velger selv måltidet ut fra klokka (samme regel som `suggestMeal`), så den bytter uten
 * at appen må sende noe nytt. Et forslag som alt er lagt inn i dag i måltidet, får hake.
 */
export function buildProteinProps(food: FoodData, settings: Pick<Settings, 'modules'>, day: DateKey): ProteinWidgetProps {
  const enabled = foodOn(settings);
  const entries = entriesOn(food, day);
  const T = tr.widgets.protein;
  const meals: ProteinWidgetMeal[] = enabled
    ? visibleMeals(food).map((m) => {
        const items: ProteinWidgetItem[] = suggestions(food, m.id, day, 50)
          // Brus og juice uten protein hører ikke hjemme i protein-widgeten.
          .filter((s) => s.nutrients.protein > 0)
          .slice(0, WIDGET_SUGGESTIONS)
          .map((s) => {
          const logged = entries.filter((e) => e.mealId === m.id && suggestionKey(e) === s.key);
          const added = logged.length > 0;
          // Et trykk som tar bort, fjerner den siste føringen (se `applyProteinTaps`), og widgeten trekker fra den.
          const last = logged.length ? logged[logged.length - 1] : undefined;
          return {
            key: s.key,
            name: s.name,
            amount: s.amount ? amountText(s.amount) : '',
            protein: s.nutrients.protein,
            added,
            sent: added,
            loggedId: last?.id ?? '',
            loggedProtein: last?.protein ?? 0,
          };
        });
        const name = mealName(m);
        return {
          id: m.id,
          name,
          start: m.start === null ? -1 : minutesOf(m.start),
          end: m.end === null ? -1 : minutesOf(m.end),
          items,
          add: T.addMeal.replace('{meal}', name.toLocaleLowerCase()),
          line: T.suggestionsFor.replace('{meal}', name.toLocaleLowerCase()),
        };
      })
    : [];
  return { day, enabled, goal: goalOn(food, day) ?? 0, protein: dayTotals(food, day).protein, meals, text: T };
}

/** Klokka widgeten lagret ved trykket, hvis den er et gyldig «HH:MM». */
function tapTime(at: unknown): string | null {
  if (typeof at !== 'string' || !/^\d{2}:\d{2}$/.test(at)) return null;
  const [h, m] = at.split(':').map(Number);
  return h <= 23 && m <= 59 ? at : null;
}

/**
 * Tar inn trykkene fra widgeten. Et forslag med hake som ikke hadde det da appen sendte, legges inn
 * med mengden fra sist (`suggestionEntry`) og klokka for trykket (`at`). Et som har mistet haken,
 * fjernes: føringen widgeten viste (`loggedId`). Begge sjekker dataene først, så samme trykk aldri
 * teller to ganger. Bare dager som kan endres (i dag og i går) tas inn. Har widgeten begynt på en ny
 * dag selv, leses dagen før (`prev`) også.
 */
export function applyProteinTaps(
  food: FoodData,
  entries: Partial<ProteinWidgetProps>[],
  today: DateKey,
  now: Date,
  makeId: () => string
): FoodData {
  let next = food;
  const states = entries.flatMap((p) => (p.prev ? [p.prev, p] : [p]));
  for (const props of states) {
    const day = props.day;
    if (!day || !canEditFood(day, today)) continue;
    for (const meal of props.meals ?? []) {
      for (const item of meal.items ?? []) {
        if (item.added === item.sent) continue;
        const logged = entriesOn(next, day).filter((e) => e.mealId === meal.id && suggestionKey(e) === item.key);
        if (item.added && !logged.length) {
          const s = suggestions(next, meal.id, day, 50).find((x) => x.key === item.key);
          const time = tapTime(item.at) ?? entryTime(day, mealById(next, meal.id), now);
          const input = s && suggestionEntry(next, s, meal.id, time);
          if (input) next = addEntry(next, day, input, makeId());
        } else if (!item.added && logged.length) {
          // Føringen widgeten viste, så samme trykk aldri tar bort to. Uten id (eldre tilstand): den siste.
          const shown = item.loggedId === undefined ? logged[logged.length - 1] : logged.find((e) => e.id === item.loggedId);
          if (shown) next = removeEntry(next, day, shown.id);
        }
      }
    }
  }
  return next;
}
