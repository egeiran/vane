import { StyleSheet, Text, View } from 'react-native';

import { tr } from '@/i18n';
import { addDays, weekKey, type DateKey } from '@/lib/dates';
import { leftoverGoals, leftoverWeekGoals } from '@/lib/habits';
import { weekStartOf } from '@/lib/region';
import { useData, useStore } from '@/lib/store';
import type { Goal } from '@/lib/types';
import { useTheme } from '@/theme';

import { TextButton, tick } from './ui';

/**
 * Målene fra i går som ikke ble gjort, og første dag i uka også målene for forrige uke. På I dag og
 * målskjermen. Knappen flytter målet. Ingenting flyttes av seg selv, og i morgen er de borte herfra
 * (de ligger på dagen eller uka si).
 */
export function LeftoverGoals({ today, only }: { today: DateKey; only?: 'day' | 'week' }) {
  const data = useData();
  const moveGoal = useStore((s) => s.moveGoal);
  const moveWeekGoal = useStore((s) => s.moveWeekGoal);
  const weekStart = weekStartOf(data.settings);
  const goals = only === 'week' ? [] : leftoverGoals(data, today);
  const weekGoals = only === 'day' ? [] : leftoverWeekGoals(data, today, weekStart);
  return (
    <>
      {goals.length ? (
        <Box label={tr.goals.notDoneYesterday} goals={goals} action={tr.goals.takeToToday} actionLabel={tr.goals.takeLabel} onMove={(id) => moveGoal(addDays(today, -1), today, id)} />
      ) : null}
      {weekGoals.length ? (
        <Box
          label={tr.goals.notDoneLastWeek}
          goals={weekGoals}
          action={tr.goals.takeToWeek}
          actionLabel={tr.goals.takeToWeekLabel}
          onMove={(id) => moveWeekGoal(weekKey(addDays(today, -7), weekStart), weekKey(today, weekStart), id)}
        />
      ) : null}
    </>
  );
}

function Box({ label, goals, action, actionLabel, onMove }: { label: string; goals: Goal[]; action: string; actionLabel: (text: string) => string; onMove: (id: string) => void }) {
  const t = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: t.button }]}>
      <Text style={[styles.label, { color: t.sub }]} accessibilityRole="header">
        {label}
      </Text>
      {goals.map((g) => (
        <View key={g.id} style={styles.row}>
          <Text style={[styles.text, { color: t.text }]}>{g.text}</Text>
          <TextButton
            label={action}
            accessibilityLabel={actionLabel(g.text)}
            onPress={() => {
              tick();
              onMove(g.id);
            }}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, paddingLeft: 16, paddingRight: 8, paddingTop: 10, paddingBottom: 4 },
  label: { fontSize: 13, lineHeight: 18 },
  row: { minHeight: 44, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { flex: 1, fontSize: 17, lineHeight: 22, fontWeight: '600' },
});
