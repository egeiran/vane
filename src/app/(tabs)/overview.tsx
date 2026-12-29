import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ColumnGrid, Legend, WeekRows, type HeatWeek } from '@/components/HeatGrid';
import { Icon } from '@/components/Icon';
import { SwipePager } from '@/components/SwipePager';
import { Card, IconButton, SectionLabel, Segmented, TextButton } from '@/components/ui';
import { tr } from '@/i18n';
import { addDays, formatShort, isoWeek, relativeDayName, relativeWeekday, type DateKey, startOfWeek } from '@/lib/dates';
import { daysInRange, isFuture, periodEnd, periodsBack, periodText, weekColumns, weekRows } from '@/lib/grid';
import { dayStats, firstDataDay, fractionOn, goalsOn, periodSummary, summaryText } from '@/lib/habits';
import { dayTotals, firstFoodDay, fractionOn as proteinFraction, kcalText, proteinText } from '@/lib/food';
import { useFoodData } from '@/lib/foodStore';
import { journalOn, moodFraction } from '@/lib/journal';
import { settOn, settWorkoutsOn } from '@/lib/sett';
import { useSett } from '@/lib/settStore';
import { showsWeekNumber, weekStartOf } from '@/lib/region';
import { useData } from '@/lib/store';
import { useToday } from '@/lib/useToday';
import { shade, useTheme } from '@/theme';

type Range = 'week' | 'month' | 'year';

/** I rekkefølgen i valget øverst: sveip mot venstre går til den neste. */
const RANGES: Range[] = ['week', 'month', 'year'];

const RANGE_WEEKS: Record<Range, number> = { week: 1, month: 4, year: 53 };
const rangeTitle = (range: Range) => ({ week: tr.overview.rangeWeek, month: tr.overview.rangeMonth, year: tr.overview.rangeYear })[range];

export default function OverviewScreen() {
  const t = useTheme();
  const today = useToday();
  const data = useData();
  const [range, setRange] = useState<Range>('month');
  // Siden ruller ikke loddrett mens man drar sidelengs.
  const [dragging, setDragging] = useState(false);
  // Perioden: 0 er den som slutter i dag, 1 er perioden før, osv. Én periode for hele siden.
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<DateKey>(today);
  const [journalPicked, setJournalPicked] = useState<DateKey>(today);
  const [foodPicked, setFoodPicked] = useState<DateKey>(today);
  const [settPicked, setSettPicked] = useState<DateKey>(today);
  const settFile = useSett((s) => s.file);
  const food = useFoodData();
  const weeks = RANGE_WEEKS[range];
  const weekStart = weekStartOf(data.settings);
  const end = periodEnd(today, weeks, offset);
  const first = [firstDataDay(data, today), firstFoodDay(food, today)].sort()[0];
  const canPrev = offset < periodsBack(first, today, weeks, weekStart);
  const changeRange = (r: Range) => {
    setRange(r);
    setOffset(0);
    setPicked(today);
    setJournalPicked(today);
    setFoodPicked(today);
    setSettPicked(today);
  };
  const rangeIndex = RANGES.indexOf(range);
  const goPeriod = (next: number) => {
    const day = periodEnd(today, weeks, next);
    setOffset(next);
    setPicked(day);
    setJournalPicked(day);
    setFoodPicked(day);
    setSettPicked(day);
  };

  const dayColor = (day: DateKey) => (isFuture(day, today) ? 'transparent' : shade(t, t.slate, dayStats(data, day).average));

  const heroWeeks: HeatWeek[] = weekRows(end, weeks, weekStart).map((row) => ({
    label: range === 'week' && showsWeekNumber(weekStart) ? tr.dates.week(isoWeek(end)) : formatShort(row[0]),
    cells: row.map((day) => {
      const future = isFuture(day, today);
      const s = dayStats(data, day);
      return {
        key: day,
        color: dayColor(day),
        today: day === today,
        selected: day === picked,
        label: future ? tr.overview.futureDay : tr.overview.dayDone(relativeDayName(day, today), s.done, s.total),
        onPress: future ? undefined : () => setPicked(day),
      };
    }),
  }));

  const pickedStats = dayStats(data, picked);
  const pickedGoals = goalsOn(data, picked);
  const dayLine =
    tr.overview.dayDone(relativeDayName(picked, today), pickedStats.done, pickedStats.total) +
    (pickedGoals.length ? tr.overview.goalsDone(pickedGoals.filter((g) => g.done).length, pickedGoals.length) : tr.overview.noGoals);

  const legend = [0, 0.25, 0.5, 0.75, 1].map((f) => shade(t, t.slate, f));
  const nDays = offset ? weeks * 7 : daysInRange(today, weeks, weekStart);
  // En eldre periode slutter på siste dag i rutenettet (søndag eller lørdag), ikke på `end`.
  const summaryEnd = offset ? addDays(startOfWeek(end, weekStart), 6) : today;
  const yearCols = range === 'year' ? weekColumns(end, 53, weekStart) : [];

  /** Årsrutenettet er bare farger, så VoiceOver får antall dager i stedet. */
  const yearLabel = (title: string, has: (day: DateKey) => boolean) => tr.overview.yearDays(title, yearCols.flat().filter((day) => !isFuture(day, today) && has(day)).length);

  // Dagboken: humøret som fargestyrke, og setningen for dagen man trykker på. Ingen snitt og ingen trend.
  const journalOnModule = data.settings.modules.journal;
  const moodColor = (day: DateKey) => {
    if (isFuture(day, today)) return 'transparent';
    const e = journalOn(data, day);
    // En dag med bare tekst er grå, så den kan finnes, uten å si noe om humøret.
    if (e && !e.mood) return t.border;
    return shade(t, t.colors.lavendel.solid, moodFraction(e));
  };
  const journalLine = (day: DateKey) => {
    const e = journalOn(data, day);
    const name = relativeDayName(day, today);
    return e ? tr.journal.dayEntry(name, e.mood ? tr.journal.moods[e.mood - 1] : '', e.text.trim()) : tr.journal.dayEmpty(name);
  };
  const journalWeeks: HeatWeek[] = weekRows(end, weeks, weekStart).map((row) => ({
    label: range === 'week' && showsWeekNumber(weekStart) ? tr.dates.week(isoWeek(end)) : formatShort(row[0]),
    cells: row.map((day) => {
      const future = isFuture(day, today);
      return {
        key: day,
        color: moodColor(day),
        today: day === today,
        selected: day === journalPicked,
        label: future ? tr.overview.futureDay : journalLine(day),
        onPress: future ? undefined : () => setJournalPicked(day),
      };
    }),
  }));

  // Mat: fargestyrken er hvor nær proteinmålet dagen var. Gram (og kcal) for dagen man trykker på.
  const foodOnModule = !!data.settings.modules.food;
  const foodColor = (day: DateKey) => (isFuture(day, today) ? 'transparent' : shade(t, t.colors.fersken.solid, proteinFraction(food, day) ?? 0));
  const foodLine = (day: DateKey) => {
    const totals = dayTotals(food, day);
    const name = relativeDayName(day, today);
    if (!totals.count) return tr.food.dayEmpty(name);
    return tr.food.dayLine(name, [proteinText(totals.protein), food.showKcal ? kcalText(totals.kcal) : ''].filter(Boolean).join(' · '));
  };
  const foodWeeks: HeatWeek[] = weekRows(end, weeks, weekStart).map((row) => ({
    label: range === 'week' && showsWeekNumber(weekStart) ? tr.dates.week(isoWeek(end)) : formatShort(row[0]),
    cells: row.map((day) => {
      const future = isFuture(day, today);
      return {
        key: day,
        color: foodColor(day),
        today: day === today,
        selected: day === foodPicked,
        label: future ? tr.overview.futureDay : foodLine(day),
        onPress: future ? undefined : () => setFoodPicked(day),
      };
    }),
  }));

  // Trening fra Sett: dager med en økt er fylt, uten mål eller tall å strekke seg etter.
  const settCard = settOn(data.settings) && settFile !== null;
  const settColor = (day: DateKey) => (isFuture(day, today) ? 'transparent' : shade(t, t.colors.himmel.solid, settWorkoutsOn(settFile, day).length ? 1 : 0));
  const settLine = (day: DateKey) => {
    const workouts = settWorkoutsOn(settFile, day);
    const name = relativeDayName(day, today);
    return workouts.length ? tr.today.settDayLine(name, workouts.map((w) => tr.today.settWorkoutShort(w.title, w.min)).join(' · ')) : tr.today.settDayEmpty(name);
  };
  const settWeeks: HeatWeek[] = weekRows(end, weeks, weekStart).map((row) => ({
    label: range === 'week' && showsWeekNumber(weekStart) ? tr.dates.week(isoWeek(end)) : formatShort(row[0]),
    cells: row.map((day) => {
      const future = isFuture(day, today);
      return {
        key: day,
        color: settColor(day),
        today: day === today,
        selected: day === settPicked,
        label: future ? tr.overview.futureDay : settLine(day),
        onPress: future ? undefined : () => setSettPicked(day),
      };
    }),
  }));

  const recentGoals = Array.from({ length: 7 }, (_, i) => addDays(today, -i)).flatMap((day) =>
    goalsOn(data, day).map((g) => ({ day, goal: g }))
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.bg }}
      scrollEnabled={!dragging}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.sub, { color: t.sub }]}>{offset ? tr.overview.earlier : rangeTitle(range)}</Text>
          <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
            {tr.overview.title}
          </Text>
        </View>
        {offset ? <TextButton label={tr.today.backToToday} bold onPress={() => goPeriod(0)} /> : null}
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <Segmented
          label={tr.overview.period}
          value={range}
          onChange={changeRange}
          options={[
            { value: 'week', label: tr.overview.segWeek },
            { value: 'month', label: tr.overview.segMonth },
            { value: 'year', label: tr.overview.segYear },
          ]}
        />
      </View>

      {/* Perioden med piler: forrige og neste uke, fire uker eller år. */}
      <View style={styles.periodBar}>
        {canPrev ? (
          <IconButton icon="chevron.left" label={tr.overview.previousPeriod} size={36} background="transparent" onPress={() => goPeriod(offset + 1)} />
        ) : (
          <View style={{ width: 36 }} />
        )}
        <Text style={[styles.periodText, { color: t.text }]} accessibilityRole="header">
          {periodText(weekRows(end, weeks, weekStart), range === 'year')}
        </Text>
        {offset > 0 ? (
          <IconButton icon="chevron.right" label={tr.overview.nextPeriod} size={36} background="transparent" onPress={() => goPeriod(offset - 1)} />
        ) : (
          <View style={{ width: 36 }} />
        )}
      </View>

      {/* Dra sidelengs for de andre valgene øverst: Uke, Måned og År. */}
      <SwipePager
        onDragChange={setDragging}
        pageKey={range}
        canPrev={rangeIndex > 0}
        canNext={rangeIndex < RANGES.length - 1}
        onPrev={() => changeRange(RANGES[rangeIndex - 1])}
        onNext={() => changeRange(RANGES[rangeIndex + 1])}>
        <Card style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: t.text }]}>{tr.overview.all}</Text>
            <Text style={{ fontSize: 13, color: t.sub }}>{tr.overview.allSub}</Text>
          </View>
          {range === 'year' ? (
            <ColumnGrid columns={yearCols.map((col) => col.map(dayColor))} size={5} gap={1} label={yearLabel(tr.overview.all, (day) => (dayStats(data, day).average ?? 0) > 0)} />
          ) : (
            <>
              <WeekRows weeks={heroWeeks} weekStart={weekStart} />
              <Text accessibilityLiveRegion="polite" style={[styles.dayLine, { backgroundColor: t.bg, color: t.text }]}>
                {dayLine}
              </Text>
            </>
          )}
          <Legend colors={legend} />
        </Card>

        {journalOnModule ? (
          <Card style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={[styles.cardTitle, { color: t.text }]}>{tr.journal.overviewTitle}</Text>
              <Text style={{ fontSize: 13, color: t.sub }}>{tr.journal.overviewSub}</Text>
            </View>
            {range === 'year' ? (
              <ColumnGrid columns={yearCols.map((col) => col.map(moodColor))} size={5} gap={1} label={yearLabel(tr.journal.overviewTitle, (day) => !!journalOn(data, day))} />
            ) : (
              <>
                <WeekRows weeks={journalWeeks} weekStart={weekStart} />
                <Text accessibilityLiveRegion="polite" style={[styles.dayLine, { backgroundColor: t.bg, color: t.text }]}>
                  {journalLine(journalPicked)}
                </Text>
              </>
            )}
          </Card>
        ) : null}

        {foodOnModule ? (
          <Card style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={[styles.cardTitle, { color: t.text }]}>{tr.food.overviewTitle}</Text>
              <Text style={{ fontSize: 13, color: t.sub }}>{tr.food.overviewSub}</Text>
            </View>
            {range === 'year' ? (
              <ColumnGrid columns={yearCols.map((col) => col.map(foodColor))} size={5} gap={1} label={yearLabel(tr.food.overviewTitle, (day) => dayTotals(food, day).count > 0)} />
            ) : (
              <>
                <WeekRows weeks={foodWeeks} weekStart={weekStart} />
                <Text accessibilityLiveRegion="polite" style={[styles.dayLine, { backgroundColor: t.bg, color: t.text }]}>
                  {foodLine(foodPicked)}
                </Text>
              </>
            )}
          </Card>
        ) : null}

        {settCard ? (
          <Card style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={[styles.cardTitle, { color: t.text }]}>{tr.today.training}</Text>
              <Text style={{ fontSize: 13, color: t.sub }}>{tr.today.settOverviewSub}</Text>
            </View>
            {range === 'year' ? (
              <ColumnGrid columns={yearCols.map((col) => col.map(settColor))} size={5} gap={1} label={yearLabel(tr.today.training, (day) => settWorkoutsOn(settFile, day).length > 0)} />
            ) : (
              <>
                <WeekRows weeks={settWeeks} weekStart={weekStart} />
                <Text accessibilityLiveRegion="polite" style={[styles.dayLine, { backgroundColor: t.bg, color: t.text }]}>
                  {settLine(settPicked)}
                </Text>
              </>
            )}
          </Card>
        ) : null}

        {data.habits.length ? (
          <View style={styles.section}>
            <SectionLabel>{tr.overview.each}</SectionLabel>
            {data.habits.map((h) => {
              const c = t.colors[h.color];
              const color = (day: DateKey) => (isFuture(day, today) ? 'transparent' : shade(t, c.solid, fractionOn(data, h, day)));
              const summary = summaryText(periodSummary(data, h, summaryEnd, nDays));
              return (
                <Pressable
                  key={h.id}
                  onPress={() => router.push({ pathname: '/habit/[id]', params: { id: h.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={tr.overview.habitSummary(h.name, summary)}
                  style={({ pressed }) => [styles.habitCard, { backgroundColor: t.card, opacity: pressed ? 0.8 : 1 }]}>
                  <View style={styles.habitTop}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={styles.nameRow}>
                        <View style={[styles.dot, { backgroundColor: c.solid }]} />
                        <Text style={[styles.habitName, { color: t.text }]} numberOfLines={1}>
                          {h.name}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 13, color: t.sub }}>{summary}</Text>
                    </View>
                    {range !== 'year' ? <MiniRows rows={weekRows(end, weeks, weekStart)} color={color} today={today} big={range === 'week'} /> : null}
                  </View>
                  {range === 'year' ? <ColumnGrid columns={yearCols.map((col) => col.map(color))} size={5} gap={1} /> : null}
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </SwipePager>

      {recentGoals.length ? (
        <View style={styles.section}>
          <SectionLabel>{tr.overview.lastGoals}</SectionLabel>
          <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
            {recentGoals.map(({ day, goal }, i) => (
              <View key={goal.id} style={[styles.goalRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.separator }]}>
                <Text style={[styles.goalDay, { color: t.sub }]}>{relativeWeekday(day, today)}</Text>
                <Text style={[styles.goalText, { color: t.text }]} numberOfLines={1}>
                  {goal.text}
                </Text>
                {goal.done ? <Icon name="checkmark" size={16} color={t.text} weight="bold" /> : null}
              </View>
            ))}
          </Card>
        </View>
      ) : null}
    </ScrollView>
  );
}

/** Lite rutenett til høyre på hvert vanekort: uker som rader, mandag–søndag. */
function MiniRows({ rows, color, today, big }: { rows: DateKey[][]; color: (d: DateKey) => string; today: DateKey; big: boolean }) {
  const t = useTheme();
  const size = big ? 20 : 13;
  const gap = big ? 5 : 3;
  return (
    <View style={{ gap }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {rows.map((row) => (
        <View key={row[0]} style={{ flexDirection: 'row', gap }}>
          {row.map((day) => (
            <View
              key={day}
              style={{
                width: size,
                height: size,
                borderRadius: size / 4,
                backgroundColor: color(day),
                borderWidth: day === today ? 1.5 : 0,
                borderColor: t.sub,
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 8, paddingBottom: 40 },
  header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 14 },
  sub: { fontSize: 15, fontWeight: '500' },
  periodBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 8, minHeight: 44 },
  periodText: { flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  title: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.5 },
  card: { marginHorizontal: 16, marginTop: 12, padding: 16, gap: 12 },
  cardHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  cardTitle: { fontSize: 17, fontWeight: '700' },
  dayLine: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, lineHeight: 20, overflow: 'hidden' },
  section: { paddingHorizontal: 16, paddingTop: 20, gap: 8 },
  habitCard: { borderRadius: 20, padding: 16, gap: 12 },
  habitTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  habitName: { fontSize: 15, fontWeight: '600', flexShrink: 1 },
  goalRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  goalDay: { width: 64, fontSize: 13 },
  goalText: { flex: 1, fontSize: 15 },
});
