import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tr } from '@/i18n';
import type { DateKey } from '@/lib/dates';
import { copiedText, entriesOn, entryNames, entryTime, mealName, previousMeal, proteinText, sumEntries } from '@/lib/food';
import { useFood } from '@/lib/foodStore';
import type { Meal } from '@/lib/types';
import { useTheme } from '@/theme';

import { Icon } from './Icon';
import { IconButton, PressableScale, tick } from './ui';
import { showUndo } from './UndoToast';

/**
 * Et tomt måltid på Mat-fanen: en stiplet plassholder som åpner loggearket. Hadde måltidet noe dagen
 * før, legger «Som i går» det samme til med ett trykk, med «Angre».
 */
export function EmptyMeal({ meal, day, today, onOpen }: { meal: Meal; day: DateKey; today: DateKey; onOpen: () => void }) {
  const t = useTheme();
  const entries = useFood((s) => s.entries);
  const copyMeal = useFood((s) => s.copyMeal);
  const removeEntry = useFood((s) => s.removeEntry);
  const name = mealName(meal);
  const before = previousMeal({ entries }, day, meal.id);

  if (!before.length) {
    return (
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={tr.food.addToMeal(name)}
        style={({ pressed }) => [styles.box, styles.single, { borderColor: t.border, opacity: pressed ? 0.6 : 1 }]}>
        <Text style={[styles.name, { color: t.sub }]}>{name}</Text>
        <View style={styles.add}>
          <Icon name="plus" size={13} color={t.accent} />
          <Text style={{ fontSize: 15, fontWeight: '600', color: t.accent }}>{tr.common.add}</Text>
        </View>
      </Pressable>
    );
  }

  const copy = () => {
    // Et raskt trykk nummer to, eller mens raden tones ut, skal ikke legge til det samme igjen.
    if (entriesOn(useFood.getState(), day).some((e) => e.mealId === meal.id)) return;
    tick();
    const ids = copyMeal(day, meal.id, entryTime(day, meal));
    showUndo(copiedText(before), () => ids.forEach((id) => removeEntry(day, id)));
  };
  // Proteinet først, så det synes også når navnene ikke får plass.
  const what = `${proteinText(sumEntries(before).protein)} · ${entryNames(before)}`;
  const label = day === today ? tr.food.sameAsYesterday : tr.food.sameAsDayBefore;

  return (
    <View style={[styles.box, { borderColor: t.border }]}>
      {/* Skjermleseren får teksten her og knappen til høyre, som gjør det samme. */}
      <Pressable onPress={onOpen} accessible={false} style={({ pressed }) => [styles.text, { opacity: pressed ? 0.6 : 1 }]}>
        <Text style={[styles.name, { color: t.sub }]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={[styles.what, { color: t.sub }]} numberOfLines={1}>
          {what}
        </Text>
      </Pressable>
      <PressableScale
        onPress={copy}
        accessibilityRole="button"
        accessibilityLabel={`${name}. ${label}: ${what}`}
        hitSlop={4}
        style={[styles.same, { backgroundColor: t.button }]}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: t.accent }}>{label}</Text>
      </PressableScale>
      <IconButton icon="plus" label={tr.food.addToMeal(name)} size={36} background="transparent" color={t.accent} onPress={onOpen} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginTop: 10, minHeight: 50, paddingLeft: 14, paddingRight: 6, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed' },
  single: { justifyContent: 'space-between', paddingRight: 14 },
  text: { flex: 1, gap: 1, paddingVertical: 9, paddingRight: 10 },
  name: { fontSize: 17, fontWeight: '600' },
  what: { fontSize: 13, lineHeight: 18 },
  same: { minHeight: 36, borderRadius: 18, paddingHorizontal: 14, justifyContent: 'center' },
  add: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
