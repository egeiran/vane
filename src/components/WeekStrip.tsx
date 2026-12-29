import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { cubicBezier, useReducedMotion } from 'react-native-reanimated';

import { tr } from '@/i18n';
import { addDays, compareKeys, daysBetween, fromKey, relativeDayName, startOfWeek, weekdayIndex, weekStarts, type DateKey, type WeekStart } from '@/lib/dates';
import { dayStats } from '@/lib/habits';
import { useData } from '@/lib/store';
import { circleTop, STRIP } from '@/lib/opening';
import { hexToRgba, useTheme } from '@/theme';

import { useLandingStrip } from './Opening';

type Props = {
  today: DateKey;
  selected: DateKey;
  /** Den første dagen man kan bla til. Dager før er grå. */
  first: DateKey;
  /** Den siste dagen man kan velge. Dager etter er grå. Uten den: i dag. */
  last?: DateKey;
  weekStart: WeekStart;
  onSelect: (day: DateKey) => void;
  /** Hvor sterk prikken under dagen er, 0–1. Uten den: hvor mye av vanene og målene som ble gjort. */
  dot?: (day: DateKey) => number | null;
  /** For den første skjermen: her lander rutene i logoen når appen åpnes. */
  landing?: boolean;
};

const CIRCLE = STRIP.circle;
const PAD = STRIP.pad;
const EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);

/**
 * Ukestripa: én uke om gangen (mandag–søndag eller søndag–lørdag, etter ukestart), som i Kalender.
 * Dra sidelengs for forrige uke, trykk på en dag for å åpne den. Markøren glir til dagen som er valgt,
 * og stripa blar selv til uka når dagen byttes med sveip i innholdet. Alle dagene fra `first` kan
 * leses; bare i dag og i går kan endres (det sjekker skjermene selv). På I dag kan man også velge dager
 * fram i tid (`last`), for å planlegge. På Mat er de grå.
 */
export function WeekStrip({ today, selected, first, last = today, weekStart, onSelect, dot, landing = false }: Props) {
  const [width, setWidth] = useState(0);
  const weeks = weekStarts(first, last, weekStart);
  const selWeek = Math.max(0, weeks.indexOf(startOfWeek(selected, weekStart)));
  const list = useRef<FlatList<DateKey>>(null);
  const shownWeek = useRef(selWeek);
  const strip = useRef<ComponentRef<typeof View>>(null);
  const waiting = useLandingStrip(strip, daysBetween(startOfWeek(today, weekStart), today), landing);

  // Byttes dagen (sveip i innholdet, eller «I dag»), og stripa viser en annen uke, blar den dit.
  useEffect(() => {
    if (!width || shownWeek.current === selWeek) return;
    shownWeek.current = selWeek;
    list.current?.scrollToIndex({ index: selWeek, animated: true });
  }, [selected, selWeek, width]);

  return (
    <View ref={strip} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} style={styles.wrap}>
      {width ? (
        <FlatList
          ref={list}
          key={width}
          data={weeks}
          keyExtractor={(w) => w}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          contentInsetAdjustmentBehavior="never"
          initialScrollIndex={selWeek}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          windowSize={3}
          initialNumToRender={1}
          onScroll={(e) => {
            // Uka man har bladd til. Stripa blar ikke tilbake av seg selv før dagen byttes.
            const i = Math.round(e.nativeEvent.contentOffset.x / width);
            if (Math.abs(e.nativeEvent.contentOffset.x - i * width) < 1) shownWeek.current = i;
          }}
          scrollEventThrottle={32}
          renderItem={({ item }) => (
            <Week start={item} width={width} today={today} selected={selected} first={first} last={last} onSelect={onSelect} dot={dot} waiting={waiting} />
          )}
        />
      ) : (
        <View style={{ height: 73 }} />
      )}
    </View>
  );
}

function Week({ start, width, today, selected, first, last, onSelect, dot, waiting }: Omit<Props, 'weekStart' | 'landing' | 'last'> & { start: DateKey; last: DateKey; width: number; waiting: boolean }) {
  const t = useTheme();
  const data = useData();
  const reduced = useReducedMotion();
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const { fontScale } = useWindowDimensions();
  const col = (width - PAD * 2) / 7;
  const selIndex = days.indexOf(selected);

  return (
    <View style={[styles.week, { width }]}>
      {selIndex >= 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pill,
            {
              top: circleTop(fontScale),
              backgroundColor: t.inverse,
              opacity: waiting ? 0 : 1,
              transform: [{ translateX: PAD + col * selIndex + (col - CIRCLE) / 2 }],
              transitionProperty: 'transform',
              transitionDuration: reduced ? 0 : 260,
              transitionTimingFunction: EASE_OUT,
            },
          ]}
        />
      ) : null}
      {days.map((day) => {
        const future = compareKeys(day, today) > 0;
        const before = compareKeys(day, first) < 0;
        const off = before || compareKeys(day, last) > 0;
        const isSel = day === selected;
        const isToday = day === today;
        const avg = off || future ? null : dot ? dot(day) : dayStats(data, day).average;
        return (
          <View key={day} style={[styles.day, { width: col }]}>
            <Text style={[styles.letter, { color: t.sub }]}>{tr.dates.weekdayLetters[weekdayIndex(day)]}</Text>
            <Pressable
              disabled={off}
              onPress={() => onSelect(day)}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityState={{ selected: isSel, disabled: off }}
              accessibilityLabel={future ? relativeDayName(day, today) : compareKeys(day, addDays(today, -1)) >= 0 ? relativeDayName(day, today) : tr.dates.readOnly(relativeDayName(day, today))}
              style={[styles.num, !isSel && isToday && { borderWidth: 1.5, borderColor: t.inverse }]}>
              <Text
                maxFontSizeMultiplier={2}
                style={{
                  fontSize: 16,
                  fontWeight: isSel || isToday ? '700' : '500',
                  color: isSel ? t.onInverse : off ? t.faint : t.text,
                  fontVariant: ['tabular-nums'],
                }}>
                {fromKey(day).getDate()}
              </Text>
            </Pressable>
            <View style={[styles.dot, { backgroundColor: avg === null || avg <= 0 ? 'transparent' : hexToRgba(t.slate, 0.25 + 0.75 * avg) }]} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Prikkene får luft til streken under stripa.
  wrap: { minHeight: 82, paddingBottom: 9 },
  week: { flexDirection: 'row', paddingHorizontal: PAD },
  day: { alignItems: 'center', gap: STRIP.gap },
  letter: { fontSize: 12, lineHeight: STRIP.letter, fontWeight: '600' },
  num: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, alignItems: 'center', justifyContent: 'center' },
  pill: { position: 'absolute', left: 0, width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2 },
  dot: { width: 5, height: 5, borderRadius: 3 },
});
