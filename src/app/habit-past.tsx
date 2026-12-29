import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PastWeeks, WeekdayLetters } from '@/components/PastDays';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Sheet } from '@/components/Sheet';
import { SwipePager } from '@/components/SwipePager';
import { Card, IconButton } from '@/components/ui';
import { tr } from '@/i18n';
import { fitPast, monthRows, NO_PAST, pastCounts, pastTarget } from '@/lib/backfill';
import { addMonths, monthName, monthOf } from '@/lib/money';
import { usePast } from '@/lib/pastStore';
import { weekStartOf } from '@/lib/region';
import { useStore } from '@/lib/store';
import { useToday } from '@/lib/useToday';
import { useTheme } from '@/theme';

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/**
 * Kalenderen der man merker dagene man har gjort en ny vane før. Åpnes fra «Ny vane» og oppstarten,
 * og blar så langt bakover man vil. Merkene legges inn når vanen lagres.
 */
export default function HabitPastScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const weekStart = useStore((s) => weekStartOf(s.settings));
  const shown = usePast((s) => s.shown);
  const marks = usePast((s) => (shown ? s.marks[shown.key] : undefined)) ?? NO_PAST;
  const [month, setMonth] = useState(() => monthOf(today));
  const [dragging, setDragging] = useState(false);

  // Åpnet uten en vane som lages, for eksempel fra en lenke.
  if (!shown) return <Redirect href="/" />;

  const { key, habit } = shown;
  const canNext = month < monthOf(today);
  const counts = pastCounts(fitPast(marks, habit, today), today);

  return (
    <Sheet>
      <ScreenHeader title={habit.name.trim() || tr.habitForm.newTitle} right={[{ label: tr.common.done, variant: 'done', onPress: close }]} />
      <ScrollView scrollEnabled={!dragging} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <Card style={styles.card}>
          <View style={styles.month}>
            <IconButton icon="chevron.left" label={tr.money.previousMonth} size={44} background="transparent" onPress={() => setMonth(addMonths(month, -1))} />
            <Text style={[styles.monthName, { color: t.text }]} accessibilityRole="header" accessibilityLiveRegion="polite">
              {monthName(month, today)}
            </Text>
            <IconButton icon="chevron.right" label={tr.money.nextMonth} size={44} background="transparent" disabled={!canNext} onPress={() => setMonth(addMonths(month, 1))} />
          </View>
          <WeekdayLetters weekStart={weekStart} />
          <View style={styles.weeks}>
            <SwipePager
              pageKey={month}
              canPrev
              canNext={canNext}
              onPrev={() => setMonth(addMonths(month, -1))}
              onNext={() => setMonth(addMonths(month, 1))}
              onDragChange={setDragging}>
              <PastWeeks id={key} habit={habit} rows={monthRows(month, weekStart)} today={today} />
            </SwipePager>
          </View>
        </Card>
        <Text style={[styles.counts, { color: t.text }]} accessibilityLiveRegion="polite">
          {counts ?? tr.past.empty}
        </Text>
        <Text style={[styles.help, { color: t.sub }]}>{pastTarget(habit) > 1 ? `${tr.past.countHelp(pastTarget(habit))} ${tr.past.help}` : tr.past.help}</Text>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 8 },
  card: { paddingHorizontal: 16, paddingVertical: 14, gap: 8, overflow: 'hidden' },
  month: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthName: { fontSize: 17, fontWeight: '700' },
  // Seks uker, så arket ikke hopper når måneden byttes.
  weeks: { minHeight: 6 * 44 + 5 * 5 },
  counts: { fontSize: 16, fontWeight: '600', paddingHorizontal: 4, marginTop: 6 },
  help: { fontSize: 15, lineHeight: 21, paddingHorizontal: 4 },
});
