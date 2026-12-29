import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LayoutAnimationConfig } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DayPager } from '@/components/DayPager';
import { DayScroll, DayTop } from '@/components/DayTop';
import { FixBar, OlderActions, useFirstDay, useFixDay } from '@/components/FixDay';
import { FoodCard } from '@/components/FoodCard';
import { GoalsCard } from '@/components/GoalsCard';
import { HabitRow, WeeklyRow } from '@/components/HabitRow';
import { JournalCard } from '@/components/JournalCard';
import { LeftoverGoals } from '@/components/LeftoverGoals';
import { SettCard } from '@/components/SettCard';
import { Card, IconButton, PrimaryButton, SectionLabel, TextButton } from '@/components/ui';
import { WeekStrip } from '@/components/WeekStrip';
import { tr } from '@/i18n';
import { addDays, compareKeys, daysFrom, dayWhen, inlineDayName, isoWeek, pickedDay, PLAN_DAYS, relativeWeekday, type DateKey } from '@/lib/dates';
import { entriesOn } from '@/lib/food';
import { useFood } from '@/lib/foodStore';
import { dailyHabitsOn, firstDataDay, frequencyText, isDone, joinNames, restingHabitsOn, weekGoalsOn, weeklyHabitsOn } from '@/lib/habits';
import { journalOn } from '@/lib/journal';
import { showsWeekNumber, weekStartOf } from '@/lib/region';
import { settActive, settOn, settWorkoutsOn } from '@/lib/sett';
import { useSett } from '@/lib/settStore';
import { useStore } from '@/lib/store';
import { useToday } from '@/lib/useToday';
import { useTheme } from '@/theme';

/**
 * I dag: overskriften og ukestripa øverst (`DayTop`), og under ligger én side per dag som man blar
 * mellom sidelengs. Man kan bla tilbake til den første dagen med data, og et år fram for å planlegge.
 * Bare i dag og i går kan endres, og eldre dager etter «Rett». Dager fram i tid har bare målene, som hukes av når dagen kommer.
 */
export default function TodayScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const first = useFirstDay(useStore((s) => firstDataDay(s, today)));
  const weekStart = useStore((s) => weekStartOf(s.settings));
  // `null` er alltid i dag, også når appen har ligget i bakgrunnen over midnatt (for eksempel når
  // kveldsvarselet åpner den). Andre dager velges i ukestripa eller med sveip.
  const [picked, setPicked] = useState<DateKey | null>(null);
  // En dag fram i tid er blitt i dag over midnatt: da følger den med videre, som ellers.
  if (picked === today) setPicked(null);
  const last = addDays(today, PLAN_DAYS);
  const day = pickedDay(picked, today, first, last);
  const fix = useFixDay();
  fix.follow(day);
  const pick = (d: DateKey) => setPicked(d === today ? null : d);
  const when = dayWhen(day, today);
  const isToday = when === 'today';
  const fixing = when === 'older' && fix.fixing === day;
  const days = daysFrom(first, last);

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top }}>
      {fixing ? <FixBar day={day} onDone={fix.stop} /> : null}
      <DayTop
        index={days.indexOf(day)}
        day={day}
        title={isToday ? tr.today.title : when === 'yesterday' ? tr.today.yesterdayTitle : relativeWeekday(day, today)}
        action={
          isToday ? (
            <IconButton icon="plus" label={tr.today.newHabit} onPress={() => router.push('/habit-form')} />
          ) : fixing ? null : when === 'older' ? (
            <OlderActions onFix={() => fix.start(day)} onToday={() => setPicked(null)} />
          ) : (
            <TextButton label={tr.today.backToToday} bold onPress={() => setPicked(null)} />
          )
        }
        week={<WeekStrip today={today} selected={day} first={first} last={last} weekStart={weekStart} onSelect={pick} landing />}>
        <DayPager days={days} day={day} onChange={pick} renderDay={(d, i) => (compareKeys(d, today) > 0 ? <PlanPage day={d} today={today} index={i} /> : <DayPage day={d} today={today} index={i} fixing={fixing && d === day} />)} />
      </DayTop>
    </View>
  );
}

/** Én dag: mål, dagbok, vanene og maten. Har sin egen loddrette rulling. */
function DayPage({ day, today, index, fixing }: { day: DateKey; today: DateKey; index: number; fixing: boolean }) {
  const t = useTheme();
  const when = dayWhen(day, today);
  const isToday = when === 'today';
  // En eldre dag er låst til man trykker «Rett».
  const editable = when !== 'older' || fixing;

  const habits = useStore((s) => s.habits);
  const journalModule = useStore((s) => s.settings.modules.journal);
  const foodOn = useStore((s) => !!s.settings.modules.food);
  const weekStart = useStore((s) => weekStartOf(s.settings));
  const logs = useStore((s) => s.logs[day]);
  // Tidligere dager viser bare det som finnes: et tomt mål- eller dagbokkort er støy der.
  const hasGoals = useStore((s) => (s.goals[day]?.length ?? 0) > 0 || weekGoalsOn(s, day, weekStart, editable).length > 0);
  const hasJournal = useStore((s) => {
    const e = journalOn(s, day);
    return !!e && (e.mood !== null || !!e.text.trim());
  });
  const hasFood = useFood((s) => entriesOn(s, day).length > 0);
  const settModule = useStore((s) => settOn(s.settings));
  const settFile = useSett((s) => s.file);
  const hasSett = settModule && (settWorkoutsOn(settFile, day).length > 0 || (isToday && settActive(settFile, today) !== null));
  const daily = dailyHabitsOn(habits, day);
  const resting = restingHabitsOn(habits, day);
  const weekly = weeklyHabitsOn(habits, day);
  const doneCount = daily.filter((h) => isDone(h, logs?.[h.id] ?? 0)).length;

  return (
    <DayScroll
      index={index}
      // Dagboken har et tekstfelt: tastaturet skal ikke dekke det, og et trykk ved siden av skal virke.
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      contentContainerStyle={styles.content}>
      {/* Det som tones inn (som haken), gjør det bare når man endrer noe, ikke når dagen åpnes. */}
      <LayoutAnimationConfig skipEntering>
        {isToday || hasGoals ? (
          <View style={styles.section}>
            <GoalsCard day={day} today={today} when={when} fixing={fixing} />
            {isToday ? <LeftoverGoals today={today} /> : null}
          </View>
        ) : null}

        {/* Dagboken er en modul. Er den av, er kortet borte, men det som er skrevet, ligger der. I går
            kan den fortsatt skrives i; eldre dager viser den bare når noe er skrevet. */}
        {journalModule && (editable || hasJournal) ? (
          <View style={styles.section}>
            <JournalCard day={day} when={when} editable={editable} />
          </View>
        ) : null}

        {habits.length === 0 ? (
          <Card style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: t.text }]}>{tr.today.emptyTitle}</Text>
            <Text style={[styles.emptyText, { color: t.sub }]}>{tr.today.emptyText}</Text>
            <PrimaryButton label={tr.today.addFirst} onPress={() => router.push('/habit-form')} />
          </Card>
        ) : null}

        {daily.length > 0 || resting.length > 0 ? (
          <View style={styles.section}>
            <SectionLabel right={daily.length ? tr.today.doneOf(doneCount, daily.length) : undefined}>{tr.today.daily}</SectionLabel>
            {daily.map((h) => (
              <HabitRow key={h.id} habit={h} day={day} showReminder={isToday} editable={editable} />
            ))}
            {resting.length ? (
              <Text style={[styles.note, styles.resting, { color: t.sub }]}>
                {tr.today.resting(inlineDayName(day, today), resting.map((h) => tr.today.restingItem(h.name, frequencyText(h, weekStart))).join(', '))}
              </Text>
            ) : null}
          </View>
        ) : null}

        {weekly.length > 0 ? (
          <View style={styles.section}>
            <SectionLabel right={showsWeekNumber(weekStart) ? tr.dates.week(isoWeek(day)) : undefined}>{tr.today.thisWeek}</SectionLabel>
            {weekly.map((h) => (
              <WeeklyRow key={h.id} habit={h} day={day} editable={editable} />
            ))}
          </View>
        ) : null}

        {/* Trening fra Sett er en modul. Kortet vises bare når det er en økt den dagen (eller en som pågår). */}
        {hasSett ? (
          <View style={styles.section}>
            <SettCard file={settFile} day={day} today={today} />
          </View>
        ) : null}

        {/* Mat er en modul. Er den av, er kortet borte, men det som er logget, ligger der. */}
        {foodOn && (editable || hasFood) ? (
          <View style={styles.section}>
            <FoodCard day={day} today={today} editable={editable} />
          </View>
        ) : null}
      </LayoutAnimationConfig>
    </DayScroll>
  );
}

/** En dag fram i tid: målene, som kan legges til og fjernes, og vanene i én linje (de hukes av når dagen kommer). */
function PlanPage({ day, today, index }: { day: DateKey; today: DateKey; index: number }) {
  const t = useTheme();
  const habits = useStore((s) => s.habits);
  const names = dailyHabitsOn(habits, day).map((h) => h.name);
  return (
    <DayScroll index={index} contentContainerStyle={styles.content}>
      <View style={styles.section}>
        <GoalsCard day={day} today={today} when="future" />
        {names.length ? <Text style={[styles.note, styles.planned, { color: t.sub }]}>{tr.today.plannedHabits(joinNames(names))}</Text> : null}
      </View>
    </DayScroll>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 40 },
  note: { fontSize: 15, lineHeight: 21, marginHorizontal: 20, marginTop: 4 },
  resting: { marginHorizontal: 4, marginTop: 2 },
  planned: { marginHorizontal: 4, marginTop: 6 },
  section: { paddingHorizontal: 16, paddingTop: 18, gap: 8 },
  empty: { marginHorizontal: 16, marginTop: 18, padding: 20, gap: 12 },
  emptyTitle: { fontSize: 20, fontWeight: '700' },
  emptyText: { fontSize: 15, lineHeight: 21 },
});
