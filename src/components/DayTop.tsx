import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type ScrollViewProps } from 'react-native';
import Animated, {
  FadeIn,
  interpolate,
  scrollTo,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import type { DateKey } from '@/lib/dates';
import { formatLong } from '@/lib/dates';
import { between, GAP, restAt, rolled, type Rolled } from '@/lib/dayTop';
import { hexToRgba, useTheme } from '@/theme';

type Top = {
  /** Hvor langt hver dag er rullet, etter plassen i bladingen. */
  days: SharedValue<Record<number, Rolled>>;
  /** Hvor bladingen står: 3.5 er midt mellom dag 3 og 4. */
  page: SharedValue<number>;
  height: number;
  range: number;
};
const TopContext = createContext<Top | null>(null);

/** Høydene med vanlig skrift. De måles, så toppen passer også med stor skrift. */
const HEAD = 84;
const WEEK = 82;
/** Overskriften er tonet ut når den er skjøvet så langt, før den når klokka. */
const FADED = 56;

type Props = {
  day: DateKey;
  /** Plassen til dagen i bladingen. */
  index: number;
  title: string;
  /** Knappen til høyre for overskriften. */
  action: ReactNode;
  /** Ukestripa. */
  week: ReactNode;
  /** Bladingen (`DayPager`), der hver dag ligger i en `DayScroll`. */
  children: ReactNode;
};

/**
 * Toppen på I dag og Mat. Den ligger over innholdet. Når man ruller, glir overskriften ut sammen med
 * det, og uka blir stående, så man kan bytte dag. Streken under uka kommer først når noe ruller inn
 * under den. Blar man til en dag som ikke er rullet, kommer overskriften fram igjen i takt med fingeren.
 */
export function DayTop({ day, index, title, action, week, children }: Props) {
  const t = useTheme();
  const days = useSharedValue<Record<number, Rolled>>({});
  const page = useSharedValue(index);
  const [head, setHead] = useState(HEAD);
  const [strip, setStrip] = useState(WEEK);
  const range = head - GAP;
  const now = useDerivedValue(() => between(days.get(), page.get()));

  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: -now.get().up }] }));
  const fade = useAnimatedStyle(() => ({ opacity: interpolate(now.get().up, [0, FADED], [1, 0], 'clamp') }));
  const edge = useAnimatedStyle(() => ({ opacity: interpolate(now.get().under, [0, 14], [0, 1], 'clamp') }));

  return (
    <TopContext value={{ days, page, height: head + strip, range }}>
      <View style={styles.clip}>
        <Animated.View pointerEvents="box-none" style={[styles.top, slide]}>
          {/* Bakgrunnen går oppover også, så ingenting vises mellom uka og klokka. */}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: t.bg }]} />
          {/* Man kan dra i overskriften for å rulle: bare knappen tar imot trykk. */}
          <Animated.View pointerEvents="box-none" onLayout={(e) => setHead(Math.round(e.nativeEvent.layout.height))} style={[styles.head, fade]}>
            {/* Ny dag gir ny tekst, som tones inn. */}
            <Animated.View key={day} pointerEvents="none" entering={FadeIn.duration(160)} style={styles.texts}>
              <Text style={[styles.date, { color: t.sub }]}>{formatLong(day)}</Text>
              <Text style={[styles.title, { color: t.text }]} accessibilityRole="header" numberOfLines={1}>
                {title}
              </Text>
            </Animated.View>
            {action}
          </Animated.View>
          <View onLayout={(e) => setStrip(Math.round(e.nativeEvent.layout.height))}>{week}</View>
          {/* En hårlinje, som i Kalender, og en myk toning, så innholdet går tydelig inn under uka. */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.edge,
              { borderTopColor: t.separator, backgroundImage: `linear-gradient(to bottom, ${hexToRgba(t.bg, 1)}, ${hexToRgba(t.bg, 0)})` },
              edge,
            ]}
          />
        </Animated.View>
        {children}
      </View>
    </TopContext>
  );
}

/** For bladingen: her sier den fra hvor den står, så toppen følger med mellom dagene. */
export function useTopPage(): SharedValue<number> | undefined {
  return useContext(TopContext)?.page;
}

type ScrollProps = Pick<
  ScrollViewProps,
  'automaticallyAdjustKeyboardInsets' | 'children' | 'contentContainerStyle' | 'keyboardDismissMode' | 'keyboardShouldPersistTaps'
> & {
  /** Plassen til dagen i bladingen. */
  index: number;
};

/** Den loddrette rullingen til én dag, med plass til toppen. */
export function DayScroll({ index, contentContainerStyle, ...props }: ScrollProps) {
  const top = useContext(TopContext);
  if (!top) throw new Error('DayScroll må ligge i DayTop');
  const { days, height, range } = top;
  const reduced = useReducedMotion();
  const ref = useAnimatedRef<Animated.ScrollView>();
  const [view, setView] = useState(0);
  const [content, setContent] = useState(0);
  const folds = view > 0 && content - view >= range;

  const settle = (y: number) => {
    'worklet';
    const to = restAt(y, folds, range);
    if (to !== null) scrollTo(ref, 0, to, !reduced);
  };
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      const next = rolled(e.contentOffset.y, folds, range);
      days.modify((all) => {
        'worklet';
        all[index] = next;
        return all;
      });
    },
    // Slippes fingeren uten fart, kommer det ingen etterrulling.
    onEndDrag: (e) => {
      if (Math.abs(e.velocity?.y ?? 0) < 0.05) settle(e.contentOffset.y);
    },
    onMomentumEnd: (e) => settle(e.contentOffset.y),
  });
  // Dager langt unna tas bort, og står øverst neste gang de vises.
  useEffect(
    () => () =>
      days.modify((all) => {
        'worklet';
        delete all[index];
        return all;
      }),
    [days, index]
  );

  return (
    <Animated.ScrollView
      {...props}
      ref={ref}
      style={styles.scroll}
      contentInsetAdjustmentBehavior="automatic"
      onScroll={onScroll}
      scrollEventThrottle={16}
      onLayout={(e) => setView(e.nativeEvent.layout.height)}
      onContentSizeChange={(_, h) => setContent(h)}
      scrollIndicatorInsets={{ top: height }}
      contentContainerStyle={[contentContainerStyle, { paddingTop: height + 4 }]}
    />
  );
}

const styles = StyleSheet.create({
  clip: { flex: 1, overflow: 'hidden' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
  head: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 },
  texts: { gap: 2, flexShrink: 1 },
  date: { fontSize: 15, lineHeight: 20, fontWeight: '500' },
  title: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.5 },
  edge: { position: 'absolute', top: '100%', left: 0, right: 0, height: 14, borderTopWidth: StyleSheet.hairlineWidth },
  scroll: { flex: 1 },
});
