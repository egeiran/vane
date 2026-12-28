import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { formatTime } from './dates';
import { suggestMeal } from './food';
import type { Meal } from './types';

const clock = () => {
  const now = new Date();
  return formatTime({ hour: now.getHours(), minute: now.getMinutes() });
};

/** Måltidet klokka foreslår, som følger med når tiden går og når appen åpnes igjen. */
export function useSuggestedMeal(meals: Meal[]): Meal | undefined {
  const [time, setTime] = useState(clock);
  useEffect(() => {
    const refresh = () => setTime(clock());
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    const timer = setInterval(refresh, 60_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);
  return suggestMeal(meals, time);
}
