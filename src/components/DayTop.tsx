import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type ScrollViewProps } from 'react-native';
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { hexToRgba, useTheme } from '@/theme';

/** UTKAST: a = overskriften krymper, b = bare uka blir igjen, c = én linje. */
const V = (process.env.EXPO_OS === 'web' && new URLSearchParams(globalThis.location?.search).get('v')) || 'b';

type Top = {
  /** Hvor langt hver side er rullet, etter plassen i bladingen. */
  offsets: SharedValue<Record<number, number>>;
  /** Hvor bladingen står: 3.5 er midt mellom side 3 og 4. */
  page: SharedValue<number>;
  height: number;
};
const TopContext = createContext<Top | null>(null);
export const useTopPage = () => useContext(TopContext)?.page;

const HEAD = 84;
const STRIP = 82;
const ROW = 52;

export function DayTop({ index, title, date, action, strip, children }: { index: number; title: ReactNode; date: string; action: ReactNode; strip: ReactNode; children: ReactNode }) {
  const t = useTheme();
  const offsets = useSharedValue<Record<number, number>>({});
  const page = useSharedValue(index);
  const [head, setHead] = useState(HEAD);
  const [week, setWeek] = useState(STRIP);
  const range = V === 'b' ? head - 6 : V === 'a' ? head - ROW : head - ROW + week;
  const y = useDerivedValue(() => {
    const i = Math.floor(page.get());
    const all = offsets.get();
    return Math.max(0, interpolate(page.get(), [i, i + 1], [all[i] ?? 0, all[i + 1] ?? 0]));
  });

  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: V === 'c' ? 0 : -Math.min(y.get(), range) }] }));
  const headStyle = useAnimatedStyle(() => {
    const p = Math.min(1, y.get() / (V === 'b' ? 56 : head - ROW));
    return V === 'b' ? { opacity: 1 - p } : { transform: [{ translateY: V === 'a' ? Math.min(y.get(), range) : 0 }] };
  });
  const dateStyle = useAnimatedStyle(() => ({ opacity: V === 'b' ? 1 : interpolate(y.get(), [0, 20], [1, 0], 'clamp') }));
  const titleStyle = useAnimatedStyle(() => {
    if (V === 'b') return {};
    const p = Math.min(1, y.get() / (head - ROW));
    return { transformOrigin: 'left center', transform: [{ translateY: -24 * p }, { scale: 1 - 0.36 * p }] };
  });
  const actionStyle = useAnimatedStyle(() => {
    if (V === 'b') return {};
    const p = Math.min(1, y.get() / (head - ROW));
    return { transform: [{ translateY: -22 * p }, { scale: 1 - 0.18 * p }] };
  });
  const smallDate = useAnimatedStyle(() => ({ opacity: V === 'c' ? interpolate(y.get(), [range - 40, range], [0, 1], 'clamp') : 0 }));
  const stripStyle = useAnimatedStyle(() => (V === 'c' ? { transform: [{ translateY: -Math.min(y.get(), range) }], opacity: interpolate(y.get(), [4, 40], [1, 0], 'clamp') } : {}));
  const cover = useAnimatedStyle(() => ({ height: head + week - Math.min(y.get(), range) }));
  const edge = useAnimatedStyle(() => ({ opacity: interpolate(y.get(), [range, range + 14], [0, 1], 'clamp') }));

  return (
    <TopContext value={{ offsets, page, height: head + week }}>
      <View style={styles.clip}>
        <View pointerEvents="box-none" style={styles.top}>
          <Animated.View style={[StyleSheet.absoluteFill, { bottom: undefined, backgroundColor: t.bg }, cover]}>
            <Animated.View pointerEvents="none" style={[styles.edge, { borderTopColor: t.separator, backgroundImage: `linear-gradient(to bottom, ${hexToRgba(t.bg, 1)}, ${hexToRgba(t.bg, 0)})` }, edge]} />
          </Animated.View>
          <Animated.View pointerEvents="box-none" style={slide}>
            <Animated.View onLayout={(e) => setHead(Math.round(e.nativeEvent.layout.height))} style={[styles.head, headStyle]}>
              <View style={{ gap: 2, flexShrink: 1 }}>
                <Animated.Text style={[styles.date, { color: t.sub }, dateStyle]}>{date}</Animated.Text>
                <Animated.View style={titleStyle}>{title}</Animated.View>
              </View>
              <Animated.Text style={[styles.small, { color: t.sub }, smallDate]}>{date}</Animated.Text>
              <Animated.View style={actionStyle}>{action}</Animated.View>
            </Animated.View>
            <Animated.View onLayout={(e) => setWeek(Math.round(e.nativeEvent.layout.height))} style={stripStyle}>
              {strip}
            </Animated.View>
          </Animated.View>
        </View>
        {children}
      </View>
    </TopContext>
  );
}

/** Den loddrette rullingen til én dag. */
export function DayScroll({ index, contentContainerStyle, ...props }: ScrollViewProps & { index: number }) {
  const { offsets, height } = useContext(TopContext)!;
  const onScroll = useAnimatedScrollHandler((e) => {
    const y = e.contentOffset.y;
    offsets.modify((all) => {
      'worklet';
      all[index] = y;
      return all;
    });
  });
  useEffect(() => () => offsets.set((all) => ({ ...all, [index]: 0 })), [offsets, index]);
  return <Animated.ScrollView {...(props as object)} onScroll={onScroll} scrollEventThrottle={16} scrollIndicatorInsets={{ top: height }} contentContainerStyle={[contentContainerStyle, { paddingTop: height + 4 }]} />;
}

const styles = StyleSheet.create({
  clip: { flex: 1, overflow: 'hidden' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
  head: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 },
  date: { fontSize: 15, lineHeight: 20, fontWeight: '500' },
  small: { position: 'absolute', right: 76, top: 16, fontSize: 15, lineHeight: 20, fontWeight: '500' },
  edge: { position: 'absolute', top: '100%', left: 0, right: 0, height: 14, borderTopWidth: StyleSheet.hairlineWidth },
});
