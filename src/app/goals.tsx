import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DateField } from '@/components/DateField';
import { Icon } from '@/components/Icon';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Sheet } from '@/components/Sheet';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { IconButton, TextButton } from '@/components/ui';
import { tr } from '@/i18n';
import { addDays, formatLong, inlineDayName, PLAN_DAYS, relativeDayName, type DateKey } from '@/lib/dates';
import { dailyHabitsOn, goalsTitle, planDay } from '@/lib/habits';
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
 * fram i tid på I dag), eller en annen dag i datovelgeren, settes målene på forhånd.
 */
export default function GoalsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const params = useLocalSearchParams<{ day?: string }>();
  // `null` er i dag, også når arket står åpent over midnatt.
  const [picked, setPicked] = useState<DateKey | null>(() => (params.day && params.day !== today ? params.day : null));
  const day = planDay(picked ?? undefined, today);
  const isToday = day === today;
  const inline = inlineDayName(day, today);
  const goals = useStore((s) => s.goals[day] ?? NO_GOALS);
  const yesterdayGoals = useStore((s) => s.goals[addDays(today, -1)] ?? NO_GOALS);
  const habits = useStore((s) => s.habits);
  const addGoal = useStore((s) => s.addGoal);
  const removeGoal = useStore((s) => s.removeGoal);
  const skipGoals = useStore((s) => s.skipGoals);
  const [draft, setDraft] = useState('');

  const habitCount = dailyHabitsOn(habits, day).length;
  const empty = !draft.trim();

  const add = () => {
    if (empty) return;
    addGoal(day, draft);
    setDraft('');
  };
  // Et mål som er skrevet, men ikke lagt til: spør før arket lukkes. «Ferdig» legger det til.
  const allowClose = useDiscardGuard(!empty);
  const finish = () => {
    if (!empty) addGoal(day, draft);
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
          title={formatLong(day)}
          left={[{ label: tr.common.close, onPress: close }]}
          right={[{ label: tr.common.done, variant: 'done', onPress: finish, disabled: empty && goals.length === 0 }]}
        />
        <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
          {isToday && !goals.length ? tr.goals.morning : goalsTitle(day, today)}
        </Text>
        <Text style={[styles.prompt, { color: t.sub }]} nativeID="goal-label">
          {tr.goals.questionOn(inline)}
        </Text>

        <View style={styles.dayRow}>
          <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{tr.goals.day}</Text>
          <DateField
            value={day}
            min={today}
            max={addDays(today, PLAN_DAYS)}
            text={relativeDayName(day, today)}
            label={tr.goals.day}
            onChange={(d) => setPicked(d === today ? null : d)}
          />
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
        <Text style={[styles.hint, { color: t.sub }]}>{tr.goals.helpOn(inline)}</Text>

        {goals.length ? (
          <View style={styles.list}>
            {goals.map((g) => (
              <View key={g.id} style={[styles.goal, { backgroundColor: t.card }]}>
                <Text style={[styles.goalText, { color: t.text }]}>{g.text}</Text>
                <IconButton icon="xmark" label={tr.goals.remove(g.text)} background="transparent" color={t.sub} onPress={() => removeGoal(day, g.id)} />
              </View>
            ))}
          </View>
        ) : isToday && yesterdayGoals.length ? (
          <View style={[styles.yesterday, { backgroundColor: t.button }]}>
            <Text style={[styles.yesterdayLabel, { color: t.sub }]}>{tr.goals.yesterdayLabel}</Text>
            {yesterdayGoals.map((g) => (
              <View key={g.id} style={styles.yesterdayRow}>
                <Icon name={g.done ? 'checkmark.circle.fill' : 'circle'} size={18} color={g.done ? t.text : t.sub} />
                <Text style={{ fontSize: 15, color: t.text, flex: 1 }}>{g.text}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={{ flex: 1, minHeight: 24 }} />
        {habitCount ? (
          <Text style={[styles.habits, { color: t.sub }]}>
            {tr.goals.alsoHabits(habitCount, inline)}
          </Text>
        ) : null}
        {isToday && goals.length === 0 ? (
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
  dayRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, marginHorizontal: 4 },
  inputRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  input: { flex: 1, height: 56, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 18, fontSize: 19 },
  add: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: 14, lineHeight: 20, marginTop: 10, marginHorizontal: 4 },
  list: { gap: 6, marginTop: 18 },
  goal: { minHeight: 52, borderRadius: 14, paddingLeft: 16, paddingRight: 4, flexDirection: 'row', alignItems: 'center', gap: 8 },
  goalText: { flex: 1, fontSize: 17, fontWeight: '600' },
  yesterday: { marginTop: 24, borderRadius: 16, padding: 14, gap: 8 },
  yesterdayLabel: { fontSize: 12, fontWeight: '600', letterSpacing: 0.5 },
  yesterdayRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  habits: { textAlign: 'center', fontSize: 14, marginBottom: 14 },
});
