import { StyleSheet, Text, View } from 'react-native';

import { tr } from '@/i18n';
import { addDays, type DateKey } from '@/lib/dates';
import { leftoverGoals } from '@/lib/habits';
import { useData, useStore } from '@/lib/store';
import { useTheme } from '@/theme';

import { TextButton, tick } from './ui';

/**
 * Målene fra i går som ikke ble gjort, på I dag og målskjermen. «Ta med til i dag» flytter målet.
 * Ingenting flyttes av seg selv, og i morgen er de borte herfra (de ligger på dagen sin).
 */
export function LeftoverGoals({ today }: { today: DateKey }) {
  const t = useTheme();
  const data = useData();
  const moveGoal = useStore((s) => s.moveGoal);
  const goals = leftoverGoals(data, today);
  if (!goals.length) return null;
  return (
    <View style={[styles.card, { backgroundColor: t.button }]}>
      <Text style={[styles.label, { color: t.sub }]} accessibilityRole="header">
        {tr.goals.notDoneYesterday}
      </Text>
      {goals.map((g) => (
        <View key={g.id} style={styles.row}>
          <Text style={[styles.text, { color: t.text }]}>{g.text}</Text>
          <TextButton
            label={tr.goals.takeToToday}
            accessibilityLabel={tr.goals.takeLabel(g.text)}
            onPress={() => {
              tick();
              moveGoal(addDays(today, -1), today, g.id);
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
