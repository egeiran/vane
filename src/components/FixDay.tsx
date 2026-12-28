import { useState } from 'react';
import { AccessibilityInfo, Keyboard, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { tr } from '@/i18n';
import { compareKeys, formatLong, type DateKey } from '@/lib/dates';
import { useTheme } from '@/theme';

import { appear, disappear } from './motion';
import { TextButton, tick } from './ui';

/**
 * «Rett»: en eldre dag er låst til man åpner den. `fixing` er dagen som er åpen. Går man til en annen
 * dag, låses den igjen. Brukes på I dag og Mat, hver for seg.
 */
export function useFixDay() {
  const [fixing, setFixing] = useState<DateKey | null>(null);
  return {
    fixing,
    start: (day: DateKey) => {
      tick();
      setFixing(day);
      AccessibilityInfo.announceForAccessibility(tr.today.fixing + tr.today.fixingDay(formatLong(day)));
    },
    stop: () => {
      // Et tekstfelt i dagboken skal ikke stå med tastatur på en låst dag.
      Keyboard.dismiss();
      setFixing(null);
    },
    /** Kalles mens skjermen tegnes: låser når dagen som vises, er en annen. */
    follow: (day: DateKey) => {
      if (fixing !== null && fixing !== day) setFixing(null);
    },
  };
}

/**
 * Den første dagen man kan bla til, og aldri en senere enn før mens appen kjører. Tar man bort det
 * siste på den eldste dagen, blir man stående der i stedet for å havne på i dag.
 */
export function useFirstDay(first: DateKey): DateKey {
  const [floor, setFloor] = useState(first);
  if (compareKeys(first, floor) < 0) setFloor(first);
  return compareKeys(first, floor) < 0 ? first : floor;
}

/** Linja helt øverst mens en eldre dag er åpen. Den står over det som ruller, så den alltid synes. */
export function FixBar({ day, onDone }: { day: DateKey; onDone: () => void }) {
  const t = useTheme();
  const c = t.colors.sand;
  return (
    <Animated.View entering={appear} exiting={disappear} style={[styles.bar, { backgroundColor: c.soft }]}>
      <Text style={[styles.text, { color: c.ink }]} accessibilityRole="header">
        {tr.today.fixing}
        <Text style={{ fontWeight: '700' }}>{tr.today.fixingDay(formatLong(day))}</Text>
      </Text>
      <TextButton label={tr.common.done} bold color={c.ink} onPress={onDone} />
    </Animated.View>
  );
}

/** Knappene øverst på en eldre dag: «Rett» og «I dag». */
export function OlderActions({ onFix, onToday }: { onFix: () => void; onToday: () => void }) {
  return (
    <View style={styles.actions}>
      <TextButton label={tr.today.fix} accessibilityLabel={tr.today.fixLabel} bold onPress={onFix} />
      <TextButton label={tr.dates.today} accessibilityLabel={tr.today.backToToday} bold onPress={onToday} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginTop: 4, borderRadius: 14, paddingLeft: 14, paddingRight: 4 },
  text: { flex: 1, fontSize: 15, lineHeight: 20 },
  actions: { flexDirection: 'row', alignItems: 'center' },
});
