import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DateField } from '@/components/DateField';
import { Icon } from '@/components/Icon';
import { LeftoverGoals } from '@/components/LeftoverGoals';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Sheet } from '@/components/Sheet';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { IconButton, Segmented, TextButton } from '@/components/ui';
import { tr } from '@/i18n';
import { addDays, formatLong, inlineDayName, PLAN_DAYS, relativeDayName, startOfWeek, weekKey, type DateKey } from '@/lib/dates';
import { dailyHabitsOn, goalsTitle, planDay, weekName } from '@/lib/habits';
import { weekStartOf } from '@/lib/region';
import { useStore } from '@/lib/store';
import type { Goal } from '@/lib/types';
import { useToday } from '@/lib/useToday';
import { useTheme } from '@/theme';

const NO_GOALS: Goal[] = [];

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/**
 * Morgenskjermen: ett eller flere små mål for dagen. Åpnes fra morgenvarselet. Med `day` (fra en dag
 * fram i tid på I dag), eller en annen dag i datovelgeren, settes målene på forhånd. `scope=week` er
 * mål for uka, uten fast dag.
 */
export default function GoalsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const params = useLocalSearchParams<{ day?: string; scope?: string }>();
  const [scope, setScope] = useState<'day' | 'week'>(params.scope === 'week' ? 'week' : 'day');
  const forWeek = scope === 'week';
  // `null` er i dag, også når arket står åpent over midnatt.
  const [picked, setPicked] = useState<DateKey | null>(() => (params.day && params.day !== today ? params.day : null));
  const day = planDay(picked ?? undefined, today);
  const isToday = day === today;
  const inline = inlineDayName(day, today);
  const weekStart = useStore((s) => weekStartOf(s.settings));
  const week = weekKey(day, weekStart);
  const dayGoals = useStore((s) => s.goals[day] ?? NO_GOALS);
  const weekGoals = useStore((s) => s.weekGoals[week] ?? NO_GOALS);
  const goals = forWeek ? weekGoals : dayGoals;
  const habits = useStore((s) => s.habits);
  const addGoal = useStore((s) => s.addGoal);
  const removeGoal = useStore((s) => s.removeGoal);
  const addWeekGoal = useStore((s) => s.addWeekGoal);
  const removeWeekGoal = useStore((s) => s.removeWeekGoal);
  const restoreGoal = useStore((s) => s.restoreGoal);
  const restoreWeekGoal = useStore((s) => s.restoreWeekGoal);
  const skipGoals = useStore((s) => s.skipGoals);
  const [draft, setDraft] = useState('');
  // Det siste som ble slettet, med «Angre» i arket: den vanlige meldingen ligger bak arket.
  const [removed, setRemoved] = useState<{ on: string; text: string; undo: () => void } | null>(null);
  const shownOn = forWeek ? week : day;

  const habitCount = dailyHabitsOn(habits, day).length;
  const empty = !draft.trim();

  const save = () => (forWeek ? addWeekGoal(week, draft) : addGoal(day, draft));
  const pick = (d: DateKey) => setPicked(planDay(d, today) === today ? null : d);
  const nextWeek = addDays(startOfWeek(day, weekStart), 7);
  const inThisWeek = weekKey(today, weekStart) === week;
  const remove = (g: Goal) => {
    const index = goals.findIndex((x) => x.id === g.id);
    const weekGoal = weekGoals.find((x) => x.id === g.id);
    if (forWeek) removeWeekGoal(week, g.id);
    else removeGoal(day, g.id);
    setRemoved({ on: shownOn, text: g.text, undo: () => (forWeek ? weekGoal && restoreWeekGoal(week, weekGoal, index) : restoreGoal(day, g, index)) });
    AccessibilityInfo.announceForAccessibility(tr.common.deleted(g.text));
  };
  const add = () => {
    if (empty) return;
    save();
    setDraft('');
  };
  // Et mål som er skrevet, men ikke lagt til: spør før arket lukkes. «Ferdig» legger det til.
  const allowClose = useDiscardGuard(!empty);
  const finish = () => {
    if (!empty) save();
    allowClose();
    close();
  };

  return (
    <Sheet>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <ScreenHeader
          title={forWeek ? weekName(day, today, weekStart) : formatLong(day)}
          left={[{ label: tr.common.close, onPress: close }]}
          right={[{ label: tr.common.done, variant: 'done', onPress: finish, disabled: empty && !dayGoals.length && !weekGoals.length }]}
        />
        <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
          {forWeek ? tr.goals.weekTitle : isToday && !goals.length ? tr.goals.morning : goalsTitle(day, today)}
        </Text>
        <Text style={[styles.prompt, { color: t.sub }]} nativeID="goal-label">
          {forWeek ? tr.goals.weekQuestion : tr.goals.questionOn(inline)}
        </Text>

        <View style={styles.scope}>
          <Segmented
            label={tr.goals.scope}
            options={[
              { value: 'day', label: tr.goals.scopeDay },
              { value: 'week', label: tr.goals.scopeWeek },
            ]}
            value={scope}
            onChange={setScope}
          />
        </View>

        <View style={styles.dayRow}>
          <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{forWeek ? tr.goals.week : tr.goals.day}</Text>
          {forWeek ? (
            <View style={styles.weekPicker}>
              <IconButton
                icon="chevron.left"
                label={tr.goals.previousWeek}
                size={36}
                background="transparent"
                color={inThisWeek ? t.faint : undefined}
                disabled={inThisWeek}
                onPress={() => pick(addDays(nextWeek, -14))}
              />
              <Text style={{ fontSize: 16, fontWeight: '600', color: t.text }}>{weekName(day, today, weekStart)}</Text>
              <IconButton
                icon="chevron.right"
                label={tr.goals.followingWeek}
                size={36}
                background="transparent"
                color={nextWeek > addDays(today, PLAN_DAYS) ? t.faint : undefined}
                disabled={nextWeek > addDays(today, PLAN_DAYS)}
                onPress={() => pick(nextWeek)}
              />
            </View>
          ) : (
            <DateField value={day} min={today} max={addDays(today, PLAN_DAYS)} text={relativeDayName(day, today)} label={tr.goals.day} onChange={pick} />
          )}
        </View>

        <View style={styles.inputRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={add}
            submitBehavior="submit"
            returnKeyType="done"
            placeholder={tr.goals.placeholder}
            placeholderTextColor={t.faint}
            autoFocus={goals.length === 0}
            accessibilityLabelledBy="goal-label"
            style={[styles.input, { backgroundColor: t.card, borderColor: t.border, color: t.text }]}
          />
          <Pressable
            onPress={add}
            disabled={empty}
            accessibilityRole="button"
            accessibilityLabel={tr.goals.add}
            style={[styles.add, { backgroundColor: empty ? t.button : t.inverse }]}>
            <Icon name="plus" size={20} color={empty ? t.sub : t.onInverse} />
          </Pressable>
        </View>
        <Text style={[styles.hint, { color: t.sub }]}>{forWeek ? tr.goals.weekHelp : tr.goals.helpOn(inline)}</Text>

        {goals.length ? (
          <View style={styles.list}>
            {goals.map((g) => (
              <View key={g.id} style={[styles.goal, { backgroundColor: t.card }]}>
                <Text style={[styles.goalText, { color: forWeek && g.done ? t.sub : t.text }]} accessibilityLabel={forWeek && g.done ? tr.goals.doneMark(g.text) : undefined}>
                  {g.text}
                </Text>
                {forWeek && g.done ? <Icon name="checkmark" size={16} color={t.sub} /> : null}
                <IconButton icon="xmark" label={tr.goals.remove(g.text)} background="transparent" color={t.sub} onPress={() => remove(g)} />
              </View>
            ))}
          </View>
        ) : null}
        {removed?.on === shownOn ? (
          <View style={styles.removed}>
            <Text style={{ flex: 1, fontSize: 15, color: t.sub }} numberOfLines={1}>
              {tr.common.deleted(removed.text)}
            </Text>
            <TextButton
              label={tr.common.undo}
              bold
              onPress={() => {
                removed.undo();
                setRemoved(null);
              }}
            />
          </View>
        ) : null}
        {isToday ? (
          <View style={styles.leftover}>
            <LeftoverGoals today={today} only={scope} />
          </View>
        ) : null}

        <View style={{ flex: 1, minHeight: 24 }} />
        {habitCount && !forWeek ? (
          <Text style={[styles.habits, { color: t.sub }]}>
            {tr.goals.alsoHabits(habitCount, inline)}
          </Text>
        ) : null}
        {isToday && !forWeek && goals.length === 0 ? (
          <View style={{ alignItems: 'center', marginTop: 4 }}>
            <TextButton
              label={tr.goals.skip}
              color={t.sub}
              onPress={() => {
                skipGoals(today);
                allowClose();
                close();
              }}
            />
          </View>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 20 },
  title: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.5, marginTop: 4 },
  prompt: { fontSize: 20, lineHeight: 28, marginTop: 6 },
  dayRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, marginHorizontal: 4 },
  inputRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  input: { flex: 1, minWidth: 0, minHeight: 56, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 18, fontSize: 19 },
  add: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: 14, lineHeight: 20, marginTop: 10, marginHorizontal: 4 },
  list: { gap: 6, marginTop: 18 },
  goal: { minHeight: 52, borderRadius: 14, paddingLeft: 16, paddingRight: 4, flexDirection: 'row', alignItems: 'center', gap: 8 },
  goalText: { flex: 1, fontSize: 17, fontWeight: '600' },
  removed: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 16, marginTop: 6 },
  leftover: { marginTop: 18, gap: 8 },
  scope: { marginTop: 18 },
  weekPicker: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  habits: { textAlign: 'center', fontSize: 14, marginBottom: 14 },
});
