import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tr } from '@/i18n';
import { daysBetween, inlineDayName, weekdayIndex, weekKey, type DateKey, type DayWhen } from '@/lib/dates';
import { goalsTitle, weekGoalsOn, weekName } from '@/lib/habits';
import { weekStartOf } from '@/lib/region';
import { useStore } from '@/lib/store';
import type { Goal, WeekGoal } from '@/lib/types';
import { useTheme } from '@/theme';

import { CheckButton } from './CheckButton';
import { Icon } from './Icon';
import { IconButton, TextButton, tick } from './ui';
import { showUndo } from './UndoToast';

const NO_GOALS: Goal[] = [];

/** «i morgen» eller ukedagen, etter «for»: «Sett mål for lørdag». */
const goalDayName = (day: DateKey, today: DateKey) => (daysBetween(today, day) === 1 ? tr.dates.tomorrowInline : tr.dates.weekdayInline(tr.dates.weekdayLong[weekdayIndex(day)]));

function cardLabel(day: DateKey, today: DateKey, when: DayWhen): string {
  switch (when) {
    case 'today':
      return tr.goals.cardLabelToday;
    case 'yesterday':
      return tr.goals.cardLabelYesterday;
    case 'older':
      return tr.goals.cardLabelOlder;
    case 'future':
      return goalsTitle(day, today).toUpperCase();
  }
}

/**
 * Dagens mål på I dag-skjermen. For i går kan målene bare hukes av, ikke endres. Eldre dager kan
 * bare leses, men etter «Rett» (`fixing`) kan mål hukes av og slettes, ikke legges til. Mål for en dag fram i tid kan legges til og fjernes, og hukes av når dagen kommer.
 */
export function GoalsCard({ day, today, when, fixing = false }: { day: DateKey; today: DateKey; when: DayWhen; fixing?: boolean }) {
  const isToday = when === 'today';
  const future = when === 'future';
  const canPlan = isToday || future;
  const edit = () => router.push(future ? { pathname: '/goals', params: { day } } : '/goals');
  const editWeek = () => router.push({ pathname: '/goals', params: future ? { day, scope: 'week' } : { scope: 'week' } });
  const t = useTheme();
  const goals = useStore((s) => s.goals[day] ?? NO_GOALS);
  const skipped = useStore((s) => !!s.goalsSkipped[day]);
  const toggleGoal = useStore((s) => s.toggleGoal);
  const weekStart = useStore((s) => weekStartOf(s.settings));
  const allWeekGoals = useStore((s) => s.weekGoals);
  const toggleWeekGoal = useStore((s) => s.toggleWeekGoal);
  const removeGoal = useStore((s) => s.removeGoal);
  const restoreGoal = useStore((s) => s.restoreGoal);
  const removeWeekGoal = useStore((s) => s.removeWeekGoal);
  const restoreWeekGoal = useStore((s) => s.restoreWeekGoal);
  const week = weekKey(day, weekStart);
  const weekGoals = weekGoalsOn({ weekGoals: allWeekGoals }, day, weekStart, when !== 'older' || fixing);
  const locked = when === 'future' || (when === 'older' && !fixing);
  const deleteGoal = (g: Goal) => {
    const index = goals.indexOf(g);
    removeGoal(day, g.id);
    showUndo(tr.common.deleted(g.text), () => restoreGoal(day, g, index));
  };
  const deleteWeekGoal = (g: WeekGoal) => {
    const index = (allWeekGoals[week] ?? []).indexOf(g);
    removeWeekGoal(week, g.id);
    showUndo(tr.common.deleted(g.text), () => restoreWeekGoal(week, g, index));
  };

  // Uka står i samme kort som dagens mål, eller i et eget når dagen ikke har noen. Tallet øverst gjelder bare dagen.
  const weekRows = weekGoals.length ? (
    <>
      <View style={[styles.weekHeader, goals.length > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.separator }]}>
        <Text style={[styles.weekLabel, { color: t.sub }]}>{weekName(day, today, weekStart)}</Text>
        {!goals.length && canPlan ? <TextButton label={tr.common.edit} bold onPress={editWeek} /> : null}
      </View>
      {weekGoals.map((g) => (
        <GoalRow key={g.id} goal={g} future={future} locked={locked} onToggle={() => toggleWeekGoal(week, g.id, day)} onDelete={fixing ? () => deleteWeekGoal(g) : undefined} />
      ))}
    </>
  ) : null;
  const card = [styles.card, { backgroundColor: t.card }];
  const weekCard = weekRows ? <View style={card}>{weekRows}</View> : null;

  if (!goals.length) {
    // Tidligere dager uten mål viser ingenting (I dag viser ikke kortet da heller).
    if (!canPlan) return weekCard;
    if (isToday && skipped) {
      // Man har sagt «Ikke i dag» – bare en stille linje, ingen invitasjon.
      return (
        <View style={styles.stack}>
          <View style={styles.skipped}>
            <Text style={{ flex: 1, fontSize: 14, color: t.sub }}>{tr.goals.noneToday}</Text>
            <TextButton label={tr.goals.addAnyway} color={t.sub} onPress={() => router.push('/goals')} />
          </View>
          {weekCard}
        </View>
      );
    }
    return (
      <View style={styles.stack}>
        <Pressable
          onPress={edit}
          accessibilityRole="button"
          style={({ pressed }) => [styles.prompt, { borderColor: t.border, opacity: pressed ? 0.7 : 1 }]}>
          <View style={[styles.promptIcon, { backgroundColor: t.button }]}>
            <Icon name="plus" size={16} color={t.text} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: t.text }}>{future ? tr.goals.setGoalsOn(goalDayName(day, today)) : tr.goals.setGoals}</Text>
            <Text style={{ fontSize: 13, color: t.sub }}>{future ? tr.goals.setGoalsSubOn(inlineDayName(day, today)) : tr.goals.setGoalsSub}</Text>
          </View>
        </Pressable>
        {weekCard}
      </View>
    );
  }

  const done = goals.filter((g) => g.done).length;
  return (
    <View style={card}>
      <View style={styles.header}>
        <Text style={[styles.label, { color: t.sub }]}>{cardLabel(day, today, when)}</Text>
        <View style={styles.headerRight}>
          {future ? null : <Text style={{ fontSize: 13, color: t.sub }}>{tr.today.doneOf(done, goals.length)}</Text>}
          {canPlan ? <TextButton label={tr.common.edit} bold onPress={edit} /> : null}
        </View>
      </View>
      {goals.map((g) => (
        <GoalRow key={g.id} goal={g} future={future} locked={locked} divider onToggle={() => toggleGoal(day, g.id)} onDelete={fixing ? () => deleteGoal(g) : undefined} />
      ))}
      {weekRows}
    </View>
  );
}

type RowProps = { goal: Goal; future: boolean; locked: boolean; divider?: boolean; onToggle: () => void; onDelete?: () => void };

/** Ett mål med avhuking. Fram i tid er ringen svak, og kan ikke trykkes på. */
function GoalRow({ goal, future, locked, divider, onToggle, onDelete }: RowProps) {
  const t = useTheme();
  return (
    <View style={[styles.goal, divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.separator }]}>
      <Text style={[styles.goalText, { color: goal.done ? t.sub : t.text }]}>{goal.text}</Text>
      {onDelete ? <IconButton icon="xmark" label={tr.goals.remove(goal.text)} background="transparent" color={t.sub} size={36} onPress={onDelete} /> : null}
      {/* En eldre dag er dempet til den åpnes med «Rett», som vanene. Fram i tid er ringen svak fra før. */}
      <View style={locked && !future && { opacity: 0.5 }}>
        <CheckButton
          size={30}
          done={goal.done}
          color={future ? t.faint : t.inverse}
          checkColor={t.onInverse}
          label={future ? tr.goals.notYet(goal.text) : goal.text}
          disabled={locked}
          onPress={() => {
            tick();
            onToggle();
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 8 },
  weekHeader: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  weekLabel: { fontSize: 13, fontWeight: '600' },
  skipped: { flexDirection: 'row', alignItems: 'center', paddingLeft: 4, marginVertical: -6 },
  prompt: {
    minHeight: 68,
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  promptIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 20, paddingLeft: 16, paddingRight: 8, paddingTop: 2, paddingBottom: 4 },
  header: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  label: { fontSize: 13, fontWeight: '600', letterSpacing: 0.5 },
  goal: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  goalText: { flex: 1, fontSize: 17, lineHeight: 22, fontWeight: '600' },
});
