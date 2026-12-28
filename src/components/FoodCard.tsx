import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { tr } from '@/i18n';
import type { DateKey } from '@/lib/dates';
import { entriesOn, foodParams, goalOn, mealName, previousMeal, proteinText, suggestions, sumEntries } from '@/lib/food';
import { useFood, useFoodData } from '@/lib/foodStore';
import { useSuggestedMeal } from '@/lib/useSuggestedMeal';
import { useTheme } from '@/theme';

import { addSameAsBefore, addSuggestion } from './foodActions';
import { ProteinBar } from './ProteinBar';
import { RowMenu, type MenuItem } from './RowMenu';
import { IconButton } from './ui';

/**
 * Proteinet på I dag, under vanene: stolpen, kaloriene (hvis de vises) og + for å legge til mat.
 * Trykk på kortet åpner Mat-fanen. Hold inne + for «Som i går» og det man spiser oftest. Eldre dager vises uten +, til de er åpnet med «Rett».
 */
export function FoodCard({ day, today, editable }: { day: DateKey; today: DateKey; editable: boolean }) {
  const t = useTheme();
  const entries = useFood((s) => entriesOn(s, day));
  const goal = useFood((s) => goalOn(s, day));
  const showKcal = useFood((s) => s.showKcal);
  const totals = sumEntries(entries);

  return (
    <View style={[styles.card, { backgroundColor: t.card }]}>
      <Pressable
        onPress={() => router.navigate('/food')}
        accessibilityHint={tr.food.openTab}
        style={({ pressed }) => [styles.main, { opacity: pressed ? 0.7 : 1 }]}>
        <ProteinBar protein={totals.protein} goal={goal} kcal={showKcal ? totals.kcal : null} compact />
      </Pressable>
      {editable ? <AddButton day={day} today={today} /> : null}
    </View>
  );
}

/** Så mange fra «Ofte» i hold-inne-menyen. */
const OFTEN = 3;

/** +: et trykk åpner loggearket, og hold inne logger rett i måltidet klokka foreslår. */
function AddButton({ day, today }: { day: DateKey; today: DateKey }) {
  const t = useTheme();
  const food = useFoodData();
  const meal = useSuggestedMeal(food.meals);
  const href = { pathname: '/food-log' as const, params: foodParams(day, today) };
  const before = meal && !entriesOn(food, day).some((e) => e.mealId === meal.id) ? previousMeal(food, day, meal.id) : [];
  const line = (name: string, protein: number) => `${name} · ${proteinText(protein, true)}`;
  const items: MenuItem[] = meal
    ? [
        ...(before.length
          ? [
              {
                label: line(day === today ? tr.food.sameAsYesterday : tr.food.sameAsDayBefore, sumEntries(before).protein),
                icon: 'clock.arrow.circlepath' as const,
                onPress: () => addSameAsBefore(day, meal.id),
              },
            ]
          : []),
        ...suggestions(food, meal.id, today, OFTEN).map((s) => ({
          label: line(s.name || tr.food.quickName, s.nutrients.protein),
          icon: 'plus' as const,
          onPress: () => addSuggestion(day, meal.id, s),
        })),
      ]
    : [];

  return (
    <RowMenu href={href} items={items} title={meal && mealName(meal)}>
      <IconButton icon="plus" label={tr.food.add} background={t.colors.fersken.soft} color={t.colors.fersken.ink} onPress={() => router.push(href)} />
    </RowMenu>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, paddingVertical: 14, paddingLeft: 16, paddingRight: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  main: { flex: 1 },
});
