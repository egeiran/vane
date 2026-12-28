import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DayPager } from '@/components/DayPager';
import { DayScroll, DayTop } from '@/components/DayTop';
import { FixBar, OlderActions, useFirstDay, useFixDay } from '@/components/FixDay';
import { FoodEntryRow } from '@/components/FoodEntryRow';
import { Icon } from '@/components/Icon';
import { appear, disappear, reflow } from '@/components/motion';
import { ProteinBar } from '@/components/ProteinBar';
import { Card, IconButton, PrimaryButton } from '@/components/ui';
import { WeekStrip } from '@/components/WeekStrip';
import { tr } from '@/i18n';
import { daysFrom, pickedDay, type DateKey } from '@/lib/dates';
import { entriesOn, firstFoodDay, foodParams, fractionOn, goalOn, mealGroups, mealName, proteinText, sumEntries } from '@/lib/food';
import { useFoodData } from '@/lib/foodStore';
import { isEditable } from '@/lib/habits';
import { weekStartOf } from '@/lib/region';
import { useStore } from '@/lib/store';
import { useToday } from '@/lib/useToday';
import { useTheme } from '@/theme';

/**
 * Mat-fanen: overskriften og ukestripa øverst (`DayTop`), og under ligger én side per dag med protein, det man
 * har spist per måltid, og + for å legge til. Bla sidelengs mellom dagene, som på I dag.
 */
export default function FoodScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const food = useFoodData();
  const first = useFirstDay(firstFoodDay(food, today));
  const weekStart = useStore((s) => weekStartOf(s.settings));
  // Som på I dag: `null` er alltid i dag. Bare i dag og i går kan endres, og eldre dager etter «Rett».
  const [picked, setPicked] = useState<DateKey | null>(null);
  const day = pickedDay(picked, today, first);
  const pick = (d: DateKey) => setPicked(d === today ? null : d);
  const fix = useFixDay();
  fix.follow(day);
  const older = !isEditable(day, today);
  const fixing = older && fix.fixing === day;
  const days = daysFrom(first, today);

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top }}>
      {fixing ? <FixBar day={day} onDone={fix.stop} /> : null}
      <DayTop
        day={day}
        index={days.indexOf(day)}
        title={tr.food.title}
        action={
          older && !fixing ? (
            <OlderActions onFix={() => fix.start(day)} onToday={() => setPicked(null)} />
          ) : (
            <IconButton icon="plus" label={tr.food.add} onPress={() => router.push({ pathname: '/food-log', params: foodParams(day, today) })} />
          )
        }
        week={<WeekStrip today={today} selected={day} first={first} weekStart={weekStart} onSelect={pick} dot={(d) => fractionOn(food, d)} />}>
        <DayPager days={days} day={day} onChange={pick} renderDay={(d, i) => <FoodDay day={d} today={today} index={i} editable={isEditable(d, today) || (fixing && d === day)} />} />
      </DayTop>
    </View>
  );
}

/** Én dag på Mat-fanen, med sin egen loddrette rulling. */
function FoodDay({ day, today, index, editable }: { day: DateKey; today: DateKey; index: number; editable: boolean }) {
  const t = useTheme();
  const food = useFoodData();

  const totals = sumEntries(entriesOn(food, day));
  const goal = goalOn(food, day);
  // Eldre dager viser bare måltidene der noe er logget. I dag og i går, og etter «Rett», vises også de tomme.
  const groups = mealGroups(food, day).filter((g) => g.entries.length || (editable && !g.meal.hidden));
  const open = (mealId?: string) => router.push({ pathname: '/food-log', params: { ...foodParams(day, today), ...(mealId ? { meal: mealId } : {}) } });

  return (
    <DayScroll index={index} contentContainerStyle={styles.content}>
      {!food.goals.length ? (
        <Card style={styles.setup}>
          <Text style={[styles.setupTitle, { color: t.text }]}>{tr.food.setupTitle}</Text>
          <Text style={[styles.setupText, { color: t.sub }]}>{tr.food.setupText}</Text>
          <PrimaryButton label={tr.food.setupButton} onPress={() => router.push('/food-goal')} />
        </Card>
      ) : null}

      <Card style={styles.progress}>
        <ProteinBar protein={totals.protein} goal={goal} kcal={food.showKcal ? totals.kcal : null} />
      </Card>

      {!editable && !totals.count ? <Text style={[styles.empty, { color: t.sub }]}>{tr.food.emptyOlder}</Text> : null}

      {/* Nye føringer og måltider tones inn og det rundt glir på plass, men ikke når dagen åpnes. */}
      <LayoutAnimationConfig skipEntering>
        {groups.map(({ meal, entries, totals: mt }) => {
          const name = mealName(meal);
          // Et tomt måltid er en stiplet plassholder, så det ikke ser ut som det hører til kortet over.
          if (!entries.length) {
            return (
              <Animated.View key={meal.id} entering={appear} exiting={disappear} layout={reflow}>
                <Pressable
                  onPress={() => open(meal.id)}
                  accessibilityRole="button"
                  accessibilityLabel={tr.food.addToMeal(name)}
                  style={({ pressed }) => [styles.emptyMeal, { borderColor: t.border, opacity: pressed ? 0.6 : 1 }]}>
                  <Text style={[styles.emptyMealName, { color: t.sub }]}>{name}</Text>
                  <View style={styles.emptyMealAdd}>
                    <Icon name="plus" size={13} color={t.accent} />
                    <Text style={{ fontSize: 15, fontWeight: '600', color: t.accent }}>{tr.common.add}</Text>
                  </View>
                </Pressable>
              </Animated.View>
            );
          }
          // Navnet og summen står inne i kortet, sammen med det som hører til måltidet.
          return (
            <Animated.View key={meal.id} entering={appear} exiting={disappear} layout={reflow}>
              <Card style={styles.meal}>
                <View style={styles.mealHead}>
                  <Text style={[styles.mealName, { color: t.text }]} accessibilityRole="header" numberOfLines={1}>
                    {name}
                  </Text>
                  <Text style={[styles.mealSum, { color: t.colors.fersken.ink }]}>{tr.food.proteinOf(proteinText(mt.protein))}</Text>
                </View>
                {entries.map((e, i) => (
                  <Animated.View key={e.id} entering={appear} exiting={disappear} layout={reflow}>
                    <FoodEntryRow entry={e} day={day} showKcal={food.showKcal} editable={editable} first={i === 0} />
                  </Animated.View>
                ))}
                {editable ? (
                  <Pressable
                    onPress={() => open(meal.id)}
                    accessibilityRole="button"
                    accessibilityLabel={tr.food.addToMeal(name)}
                    style={({ pressed }) => [styles.addRow, { borderTopColor: t.separator, opacity: pressed ? 0.6 : 1 }]}>
                    <Icon name="plus" size={14} color={t.accent} />
                    <Text style={{ fontSize: 15, color: t.accent, fontWeight: '500' }}>{tr.common.add}</Text>
                  </Pressable>
                ) : null}
              </Card>
            </Animated.View>
          );
        })}
      </LayoutAnimationConfig>

      <Card style={styles.linkCard}>
        <Pressable onPress={() => router.push('/foods')} accessibilityRole="button" style={({ pressed }) => [styles.linkRow, { opacity: pressed ? 0.6 : 1 }]}>
          <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{tr.food.foodsAndDishes}</Text>
          <Icon name="chevron.right" size={14} color={t.faint} />
        </Pressable>
      </Card>
    </DayScroll>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 40 },
  setup: { marginHorizontal: 16, marginTop: 18, padding: 20, gap: 10 },
  setupTitle: { fontSize: 19, fontWeight: '700' },
  setupText: { fontSize: 15, lineHeight: 21 },
  progress: { marginHorizontal: 16, marginTop: 18, padding: 16 },
  empty: { fontSize: 15, marginHorizontal: 20, marginTop: 18 },
  // Radene går helt ut til kanten av kortet (sveip for å slette); overskriften og «Legg til» har marg.
  meal: { marginHorizontal: 16, marginTop: 14, overflow: 'hidden' },
  mealHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingTop: 14, paddingBottom: 6, paddingHorizontal: 14 },
  mealName: { fontSize: 19, fontWeight: '700', flexShrink: 1 },
  mealSum: { fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth, marginLeft: 14, paddingRight: 14 },
  emptyMeal: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 16, marginTop: 10, minHeight: 50, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed' },
  emptyMealName: { fontSize: 17, fontWeight: '600' },
  emptyMealAdd: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  linkCard: { marginHorizontal: 16, marginTop: 24 },
  linkRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
});
