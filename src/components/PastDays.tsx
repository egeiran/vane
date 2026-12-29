import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tr } from '@/i18n';
import { canMark, fitPast, NO_PAST, pastTarget, tapPast, type PastHabit } from '@/lib/backfill';
import { formatLong, fromKey, weekOrder, type DateKey, type WeekStart } from '@/lib/dates';
import { usePast } from '@/lib/pastStore';
import { shade, useTheme } from '@/theme';

import { tick } from './ui';

/** Bokstavene for ukedagene over dagene. */
export function WeekdayLetters({ weekStart }: { weekStart: WeekStart }) {
  const t = useTheme();
  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {weekOrder(weekStart).map((d) => (
        <Text key={d} style={[styles.letter, { color: t.sub }]}>
          {tr.dates.weekdayLetters[d]}
        </Text>
      ))}
    </View>
  );
}

/**
 * Uker med dager som kan merkes, for en vane som lages nå (`id` er nøkkelen i `usePast`). Et trykk
 * legger til én til målet er nådd, og så tømmes dagen.
 */
export function PastWeeks({ id, habit, rows, today }: { id: string; habit: PastHabit; rows: (DateKey | null)[][]; today: DateKey }) {
  const t = useTheme();
  const marks = usePast((s) => s.marks[id]) ?? NO_PAST;
  const setMarks = usePast((s) => s.setMarks);
  const { days } = fitPast(marks, habit, today);
  const target = pastTarget(habit);
  const color = t.colors[habit.color];

  return (
    <View style={styles.weeks}>
      {rows.map((row, i) => (
        <View key={row.find(Boolean) ?? i} style={styles.row}>
          {row.map((day, j) => {
            if (!day) return <View key={j} style={styles.cell} />;
            const open = canMark(habit, day, today);
            const value = days[day] ?? 0;
            const full = value >= target;
            return (
              <Pressable
                key={day}
                disabled={!open}
                onPress={() => {
                  tick();
                  setMarks(id, tapPast(marks, habit, day, today));
                }}
                accessibilityRole={target > 1 ? 'button' : 'checkbox'}
                accessibilityLabel={target > 1 ? tr.past.dayAmount(formatLong(day), value, target) : formatLong(day)}
                accessibilityState={target > 1 ? { disabled: !open } : { checked: full, disabled: !open }}
                style={[
                  styles.cell,
                  open && { backgroundColor: value ? shade(t, color.solid, value / target) : t.field },
                  day === today && { borderWidth: 1.5, borderColor: t.sub },
                ]}>
                <Text style={[styles.number, { color: full ? t.card : open ? t.text : t.faint, fontWeight: value ? '700' : '500' }]}>{fromKey(day).getDate()}</Text>
                {/* Hvor mange av målet, så lenge dagen ikke er full. */}
                {value && !full ? <Text style={[styles.amount, { color: t.text }]}>{`${value}/${target}`}</Text> : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  weeks: { gap: 5 },
  row: { flexDirection: 'row', gap: 5 },
  letter: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '600' },
  cell: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: 16, fontVariant: ['tabular-nums'] },
  amount: { fontSize: 12, lineHeight: 14, fontVariant: ['tabular-nums'] },
});
