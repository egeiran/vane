import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Card, SectionLabel } from '@/components/ui';
import { tr } from '@/i18n';
import { formatTime, type DateKey } from '@/lib/dates';
import { showTime } from '@/lib/region';
import { settActive, settWorkoutsOn, type SettFile } from '@/lib/sett';
import { useTheme } from '@/theme';

const openSett = () => Linking.openURL('sett://').catch(() => {});

const clock = (ms: number) => {
  const d = new Date(ms);
  return showTime(formatTime({ hour: d.getHours(), minute: d.getMinutes() }));
};

/**
 * Trening fra Sett (modulen `sett`): øktene den dagen og, i dag, økta som pågår. Et trykk åpner Sett.
 * Vises bare når det finnes noe å vise.
 */
export function SettCard({ file, day, today }: { file: SettFile | null; day: DateKey; today: DateKey }) {
  const t = useTheme();
  const active = day === today ? settActive(file, today) : null;
  const workouts = settWorkoutsOn(file, day);
  if (!active && !workouts.length) return null;

  const rows = [
    ...(active ? [{ key: `a-${active.workoutId}`, title: tr.today.settActive(active.title, clock(active.startedAt)), sub: null, live: true }] : []),
    ...workouts.map((w) => ({ key: w.id, title: w.title, sub: tr.today.settWorkout(w.min, w.sets), live: false })),
  ];

  return (
    <>
      <SectionLabel>{tr.today.training}</SectionLabel>
      <Card style={{ overflow: 'hidden' }}>
        {rows.map((r, i) => (
          <Pressable
            key={r.key}
            onPress={openSett}
            accessibilityRole="link"
            accessibilityHint={tr.today.openSett}
            style={({ pressed }) => [styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.separator }, pressed && { opacity: 0.6 }]}>
            <View style={[styles.dot, { backgroundColor: r.live ? t.accent : t.colors.salvie.soft }]}>
              <Icon name="dumbbell.fill" size={14} color={r.live ? t.card : t.colors.salvie.ink} />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <Text style={[styles.title, { color: t.text }]} numberOfLines={1}>
                {r.title}
              </Text>
              {r.sub ? <Text style={[styles.sub, { color: t.sub }]}>{r.sub}</Text> : null}
            </View>
            <Icon name="arrow.up.forward.app" size={17} color={t.accent} weight="regular" />
          </Pressable>
        ))}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, paddingRight: 14, paddingVertical: 8 },
  dot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '600' },
  sub: { fontSize: 14 },
});
