import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { appear, disappear, reflow } from '@/components/motion';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { TimeField } from '@/components/TimeField';
import { Card, Chip, Row, Segmented, Stepper, SwitchRow } from '@/components/ui';
import { tr } from '@/i18n';
import { fitPast, NO_PAST, pastSummary, type PastHabit } from '@/lib/backfill';
import { weekOrder } from '@/lib/dates';
import { requestPermission, scheduleNotificationSync } from '@/lib/notifications';
import { usePast } from '@/lib/pastStore';
import { weekStartOf } from '@/lib/region';
import { settOn } from '@/lib/sett';
import { useSett } from '@/lib/settStore';
import { newId } from '@/lib/state';
import { useStore } from '@/lib/store';
import type { ColorKey, Habit, HabitInput, Schedule } from '@/lib/types';
import { useToday } from '@/lib/useToday';
import { COLOR_KEYS, useTheme } from '@/theme';

type Freq = Schedule['kind'];

function initialForm(h?: Habit) {
  return {
    name: h?.name ?? '',
    color: (h?.color ?? 'salvie') as ColorKey,
    type: h?.type ?? ('check' as Habit['type']),
    target: h?.type === 'count' ? h.target : 8,
    unit: h?.unit ?? tr.habitForm.defaultUnit,
    freq: (h?.schedule.kind ?? 'daily') as Freq,
    days: h?.schedule.kind === 'days' ? h.schedule.days : [true, false, true, false, true, false, false],
    times: h?.schedule.kind === 'weekly' ? h.schedule.times : 3,
    reminderOn: !!h?.reminder,
    reminder: h?.reminder ?? '08:00',
    settOn: !!h?.sett,
    /** `null` = alle økter. */
    settRoutines: h?.sett?.routines ?? (null as string[] | null),
  };
}

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** Ny vane eller endre en eksisterende (?id=…). */
export default function HabitFormScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useStore((s) => s.habits.find((h) => h.id === id));
  const weekStart = useStore((s) => weekStartOf(s.settings));
  const addHabit = useStore((s) => s.addHabit);
  const updateHabit = useStore((s) => s.updateHabit);
  const settModule = useStore((s) => settOn(s.settings));
  const settFile = useSett((s) => s.file);
  const [f, setF] = useState(() => initialForm(existing));
  const set = (patch: Partial<typeof f>) => setF((prev) => ({ ...prev, ...patch }));
  // Endringer som ikke er lagret: spør før arket lukkes (Avbryt, sveip ned eller tilbake).
  const [initial] = useState(() => JSON.stringify(initialForm(existing)));
  // Dagene man har gjort en ny vane før, delt med kalenderarket.
  const [pastKey] = useState(() => newId('ny'));
  const marks = usePast((s) => s.marks[pastKey]) ?? NO_PAST;
  const showPast = usePast((s) => s.show);
  const forgetPast = usePast((s) => s.forget);
  useEffect(() => () => forgetPast(pastKey), [forgetPast, pastKey]);
  const allowClose = useDiscardGuard(JSON.stringify(f) !== initial || Object.keys(marks.days).length > 0);
  const done = () => {
    allowClose();
    close();
  };

  const c = t.colors[f.color];
  const isCheck = f.freq === 'weekly' || f.type === 'check';
  // Koblingen vises når modulen er på og Sett har skrevet fila (eller vanen allerede er koblet).
  const showSett = isCheck && settModule && (settFile !== null || !!existing?.sett);
  const routines = settFile?.routines ?? [];
  const toggleRoutine = (id: string) => {
    const current = f.settRoutines ?? [];
    const next = current.includes(id) ? current.filter((r) => r !== id) : [...current, id];
    set({ settRoutines: next.length ? next : null });
  };
  const canSave = f.name.trim().length > 0 && (f.freq !== 'days' || f.days.some(Boolean));

  const schedule: Schedule =
    f.freq === 'daily' ? { kind: 'daily' } : f.freq === 'days' ? { kind: 'days', days: f.days } : { kind: 'weekly', times: f.times };
  const pastHabit: PastHabit = { name: f.name, color: f.color, type: f.type, target: f.target, schedule };
  const pastText = pastSummary(fitPast(marks, pastHabit, today), today);
  const openPast = () => {
    Keyboard.dismiss();
    showPast(pastKey, pastHabit);
    router.push('/habit-past');
  };

  const save = () => {
    if (!canSave) return;
    const input: HabitInput = {
      name: f.name,
      color: f.color,
      type: f.freq === 'weekly' ? 'check' : f.type,
      target: f.target,
      unit: f.type === 'count' ? f.unit : '',
      schedule,
      reminder: f.reminderOn ? f.reminder : null,
      sett: f.settOn ? { routines: f.settRoutines } : undefined,
    };
    if (existing) updateHabit(existing.id, input);
    else addHabit(input, today, marks);
    // En påminnelse trenger lov til å sende varsler. iOS spør bare hvis den ikke har spurt før.
    if (input.reminder) requestPermission().then((ok) => ok && scheduleNotificationSync(0)).catch(() => {});
    done();
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScreenHeader
        title={existing ? tr.habitForm.editTitle : tr.habitForm.newTitle}
        left={[{ label: tr.common.cancel, onPress: close }]}
        right={[{ label: existing ? tr.common.save : tr.common.add, variant: 'done', onPress: save, disabled: !canSave }]}
      />

      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <Card style={styles.card}>
          <Text style={[styles.label, { color: t.sub }]} nativeID="name-label">
            {tr.common.name}
          </Text>
          <TextInput
            value={f.name}
            onChangeText={(name) => set({ name })}
            placeholder={tr.habitForm.namePlaceholder}
            placeholderTextColor={t.faint}
            autoFocus={!existing}
            returnKeyType="done"
            accessibilityLabelledBy="name-label"
            style={[styles.input, { backgroundColor: t.field, color: t.text }]}
          />
          <Text style={[styles.label, { color: t.sub, marginTop: 6 }]}>{tr.common.color}</Text>
          <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel={tr.common.color}>
            {COLOR_KEYS.map((k) => {
              const on = k === f.color;
              return (
                <Pressable
                  key={k}
                  onPress={() => set({ color: k })}
                  accessibilityRole="radio"
                  accessibilityLabel={tr.colors[k]}
                  accessibilityState={{ selected: on }}
                  style={styles.swatchHit}>
                  <View
                    style={[
                      styles.swatch,
                      { backgroundColor: t.colors[k].solid },
                      on && { borderWidth: 3, borderColor: t.card, outlineWidth: 2, outlineColor: t.colors[k].solid },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>
        </Card>

        <Card style={styles.card}>
          <Text style={[styles.label, { color: t.sub }]}>{tr.habitForm.frequency}</Text>
          <Segmented
            label={tr.habitForm.frequency}
            value={f.freq}
            onChange={(freq) => set({ freq })}
            options={[
              { value: 'daily', label: tr.habitForm.daily },
              { value: 'days', label: tr.habitForm.days },
              { value: 'weekly', label: tr.habitForm.weekly },
            ]}
          />
          {f.freq === 'days' ? (
            <Animated.View entering={appear} exiting={disappear} style={styles.days}>
              {/* Vist i ukas rekkefølge, men lagret med mandag = 0 (se `weekOrder`). */}
              {weekOrder(weekStart).map((i) => {
                const on = f.days[i];
                return (
                  <Pressable
                    key={i}
                    onPress={() => set({ days: f.days.map((d, j) => (j === i ? !d : d)) })}
                    accessibilityRole="checkbox"
                    accessibilityLabel={tr.dates.weekdayLong[i]}
                    accessibilityState={{ checked: on }}
                    style={[styles.dayChip, { backgroundColor: on ? c.ink : t.field }]}>
                    <Text style={{ fontSize: 15, fontWeight: '600', color: on ? t.card : t.text }}>{tr.dates.weekdayLetters[i]}</Text>
                  </Pressable>
                );
              })}
            </Animated.View>
          ) : null}
          {f.freq === 'weekly' ? (
            <Animated.View entering={appear} exiting={disappear} style={styles.inline}>
              <Text style={[styles.inlineLabel, { color: t.text }]}>{tr.habitForm.timesPerWeek}</Text>
              <Stepper
                value={String(f.times)}
                onDecrease={() => set({ times: Math.max(1, f.times - 1) })}
                onIncrease={() => set({ times: Math.min(6, f.times + 1) })}
                decreaseLabel={tr.habitForm.oneLess}
                increaseLabel={tr.habitForm.oneMore}
              />
            </Animated.View>
          ) : null}
        </Card>

        {f.freq !== 'weekly' ? (
          <Animated.View entering={appear} exiting={disappear} layout={reflow}>
            <Card style={styles.card}>
              <Text style={[styles.label, { color: t.sub }]}>{tr.habitForm.howToCheck}</Text>
              <Segmented
                label={tr.habitForm.type}
                value={f.type}
                onChange={(type) => set({ type })}
                options={[
                  { value: 'check', label: tr.habitForm.check },
                  { value: 'count', label: tr.habitForm.count },
                ]}
              />
              {f.type === 'count' ? (
                <Animated.View entering={appear} exiting={disappear} style={styles.countBlock}>
                  <View style={styles.inline}>
                    <Text style={[styles.inlineLabel, { color: t.text }]}>{tr.habitForm.targetPerDay}</Text>
                    <Stepper
                      value={String(f.target)}
                      onDecrease={() => set({ target: Math.max(2, f.target - 1) })}
                      onIncrease={() => set({ target: Math.min(99, f.target + 1) })}
                      decreaseLabel={tr.habitForm.targetLess}
                      increaseLabel={tr.habitForm.targetMore}
                    />
                  </View>
                  <View style={styles.inline}>
                    <Text style={[styles.inlineLabel, { color: t.text }]} nativeID="unit-label">
                      {tr.habitForm.unit}
                    </Text>
                    <TextInput
                      value={f.unit}
                      onChangeText={(unit) => set({ unit })}
                      placeholder={tr.habits.defaultUnit}
                      placeholderTextColor={t.faint}
                      accessibilityLabelledBy="unit-label"
                      style={[styles.unit, { backgroundColor: t.field, color: t.text }]}
                    />
                  </View>
                </Animated.View>
              ) : null}
            </Card>
          </Animated.View>
        ) : null}

        {/* Bare for en ny vane. Etterpå rettes eldre dager med «Rett» på I dag. */}
        {!existing ? (
          <Animated.View layout={reflow}>
            <Card style={{ overflow: 'hidden' }}>
              <Pressable onPress={openPast} accessibilityRole="button" accessibilityLabel={`${tr.past.row} ${pastText ?? tr.past.rowHelp}`}>
                <Row first>
                  <View style={styles.pastText}>
                    <Text style={{ fontSize: 16, color: t.text }}>{tr.past.row}</Text>
                    <Text style={{ fontSize: 13, lineHeight: 18, color: t.sub }}>{pastText ?? tr.past.rowHelp}</Text>
                  </View>
                  <Icon name="chevron.right" size={14} color={t.sub} />
                </Row>
              </Pressable>
            </Card>
          </Animated.View>
        ) : null}

        {showSett ? (
          <Animated.View entering={appear} exiting={disappear} layout={reflow}>
            <Card style={{ overflow: 'hidden' }}>
              <SwitchRow first label={tr.habitForm.sett} value={f.settOn} onChange={(settOn) => set({ settOn })} />
              {f.settOn && routines.length ? (
                <Animated.View entering={appear} exiting={disappear} style={styles.routines}>
                  <Chip label={tr.habitForm.settAll} on={f.settRoutines === null} onPress={() => set({ settRoutines: null })} />
                  {routines.map((r) => (
                    <Chip key={r.id} role="button" label={r.name} on={!!f.settRoutines?.includes(r.id)} onPress={() => toggleRoutine(r.id)} />
                  ))}
                </Animated.View>
              ) : null}
            </Card>
            <Text style={[styles.footnote, { color: t.sub }]}>{tr.habitForm.settHelp}</Text>
          </Animated.View>
        ) : null}

        <Animated.View layout={reflow}>
          <Card style={{ overflow: 'hidden' }}>
            <SwitchRow first label={tr.habitForm.reminder} value={f.reminderOn} onChange={(reminderOn) => set({ reminderOn })} />
            {f.reminderOn ? (
              <Animated.View entering={appear} exiting={disappear}>
                <Row>
                  <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{tr.habitForm.time}</Text>
                  <TimeField value={f.reminder} label={tr.habitForm.time} onChange={(v) => set({ reminder: v })} />
                </Row>
              </Animated.View>
            ) : null}
          </Card>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  card: { paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  label: { fontSize: 13, fontWeight: '600' },
  input: { height: 44, borderRadius: 12, paddingHorizontal: 12, fontSize: 17 },
  swatches: { flexDirection: 'row', justifyContent: 'space-between' },
  swatchHit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 34, height: 34, borderRadius: 17 },
  countBlock: { gap: 10 },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  dayChip: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  inlineLabel: { fontSize: 16 },
  pastText: { flex: 1, gap: 2, paddingVertical: 8 },
  routines: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 14 },
  footnote: { fontSize: 13, lineHeight: 18, paddingHorizontal: 4, marginTop: 6 },
  unit: { width: 140, height: 44, borderRadius: 12, paddingHorizontal: 12, fontSize: 16, textAlign: 'right' },
});
