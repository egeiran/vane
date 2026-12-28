import type { DateKey } from '@/lib/dates';
import { copiedText, entryTime, mealById, proteinText, type Suggestion } from '@/lib/food';
import { suggestionEntry } from '@/lib/foodItems';
import { getFood, logSameAsBefore, useFood } from '@/lib/foodStore';
import { tr } from '@/i18n';

import { tick } from './ui';
import { showUndo } from './UndoToast';

const undo = (day: DateKey, ids: string[]) => () => ids.forEach((id) => useFood.getState().removeEntry(day, id));

/** «Som i går» med «Angre». */
export function addSameAsBefore(day: DateKey, mealId: string) {
  const added = logSameAsBefore(day, mealId);
  if (!added) return;
  tick();
  showUndo(copiedText(added.entries), undo(day, added.ids));
}

/** Noe man spiser ofte, med mengden fra sist, og «Angre». */
export function addSuggestion(day: DateKey, mealId: string, s: Suggestion) {
  const food = getFood();
  const entry = suggestionEntry(food, s, mealId, entryTime(day, mealById(food, mealId)));
  if (!entry) return;
  tick();
  const id = useFood.getState().addEntry(day, entry);
  showUndo(tr.food.added(entry.name || tr.food.quickName, proteinText(entry.protein, true)), undo(day, [id]));
}
