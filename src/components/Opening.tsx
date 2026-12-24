import { usePathname } from 'expo-router';
import { useEffect, useEffectEvent, useLayoutEffect, useState, type ComponentRef, type RefObject } from 'react';
import { StyleSheet, useColorScheme, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, interpolate, interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { create } from 'zustand';

import { dayOf, SPLASH_BG, spotsIn, STRIP, TILE, TILES, type Spot } from '@/lib/opening';
import { useTheme } from '@/theme';

/** Logoen står stille et øyeblikk, så man rekker å se den. */
const HOLD_MS = 100;
/** Rutene legger seg på linje, som en uke, og linja løfter seg på plass mens skjermen kommer fram. */
const LAND_MS = 640;
/** Når linja er ferdig og når den begynner å løfte seg, som andel av tida. De går litt over i hverandre. */
const LINE_END = 0.5;
const LIFT_START = 0.38;
/** Så mye senere den siste ruta løfter seg enn den første. */
const STAGGER = 0.08;
/** Den siste ruta slipper fram tallet i dagen, eller startbildet tones ut når det ikke er noen uke å lande i. */
const FADE_MS = 160;

type StripRef = RefObject<ComponentRef<typeof View> | null>;

/** Ukestripa rutene skal lande i, hvilken dag i den som er i dag, og om sirkelen venter på ruta si. */
const useLanding = create<{ strip: StripRef | null; today: number; waiting: boolean }>(() => ({ strip: null, today: -1, waiting: false }));
let played = false;

/**
 * Kjører `then` når det som nettopp ble tegnet, er kommet på skjermen. Native tegner etter React, og
 * den første skjermen tar tid: skjules startbildet før det, blir skjermen svart et øyeblikk. Går appen
 * i bakgrunnen, tegnes ingenting, så etter et sekund kjøres den uansett.
 */
export function afterPaint(then: () => void): () => void {
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(run);
  });
  const fallback = setTimeout(run, 1000);
  function cancel() {
    cancelAnimationFrame(frame);
    clearTimeout(fallback);
  }
  function run() {
    cancel();
    then();
  }
  return cancel;
}

/**
 * For ukestripa på den første skjermen: rutene måler den og lander på dagene. `today` er plassen til
 * dagen i dag, fra venstre. Sier om den mørke sirkelen skal være usynlig fordi ruta er på vei. Etter
 * åpningen gjør den ingenting.
 */
export function useLandingStrip(ref: StripRef, today: number, enabled: boolean): boolean {
  const waiting = useLanding((s) => s.waiting);
  useLayoutEffect(() => {
    if (!enabled || played) return;
    useLanding.setState({ strip: ref, today });
    return () => useLanding.setState({ strip: null });
  }, [ref, today, enabled]);
  return enabled && waiting;
}

/**
 * Åpningen: startbildet blir levende. Logoen er et lite rutenett av dager. Rutene folder seg ut til
 * uka øverst på I dag, og ruta som treffer dagen i dag, blir den mørke sirkelen. Ligger over alt i
 * `_layout.tsx` og begynner på det samme bildet som det native startbildet, så byttet ikke synes.
 *
 * Spilles bare når appen starter på nytt. Den stopper ingen: skjermen under er klar og tar imot trykk
 * hele tida. Åpnes appen fra en lenke (widgetene, et varsel), vises oppstarten, eller er «Reduser
 * bevegelse» på, går man rett inn.
 */
export function Opening() {
  const reduced = useReducedMotion();
  const [done, setDone] = useState(played || reduced);
  if (done) return null;
  return (
    <Tiles
      onDone={() => {
        played = true;
        useLanding.setState({ strip: null, waiting: false });
        setDone(true);
      }}
    />
  );
}

function Tiles({ onDone }: { onDone: () => void }) {
  const bg = useColorScheme() === 'dark' ? SPLASH_BG.dark : SPLASH_BG.light;
  const screen = useWindowDimensions();
  const pathname = usePathname();
  const [spots, setSpots] = useState<Spot[] | null>(null);
  const [today, setToday] = useState(-1);
  const land = useSharedValue(0);
  const fade = useSharedValue(1);

  const leave = () => {
    fade.set(
      withTiming(0, { duration: FADE_MS }, () => {
        scheduleOnRN(onDone);
      })
    );
  };
  const landed = () => {
    // Sirkelen er på plass under ruta, som så tones ut over tallet.
    useLanding.setState({ waiting: false });
    leave();
  };
  const begin = useEffectEvent(() => {
    const landing = useLanding.getState();
    const strip = landing.strip?.current;
    if (pathname !== '/' || !strip) return leave();
    strip.measureInWindow((x, y, width) => {
      const target = spotsIn({ x, y, width }, screen);
      if (!target) return leave();
      setSpots(target);
      setToday(landing.today);
      useLanding.setState({ waiting: true });
      land.set(
        withTiming(1, { duration: LAND_MS, easing: Easing.linear }, () => {
          scheduleOnRN(landed);
        })
      );
    });
  });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const cancel = afterPaint(() => {
      timer = setTimeout(() => begin(), HOLD_MS);
    });
    return () => {
      cancel();
      clearTimeout(timer);
    };
  }, []);

  const wrap = useAnimatedStyle(() => ({ opacity: fade.get() }));
  const curtain = useAnimatedStyle(() => ({ opacity: interpolate(land.get(), [0.42, 0.8], [1, 0], 'clamp') }));

  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, wrap]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: bg }, curtain]} />
      {TILES.map((tile, i) => (
        <Tile
          key={i}
          color={tile.color}
          from={{ x: screen.width / 2 + tile.x, y: screen.height / 2 + tile.y }}
          to={spots?.[i] ?? null}
          order={i / (TILES.length - 1)}
          today={dayOf(i) === today}
          land={land}
        />
      ))}
    </Animated.View>
  );
}

const SIZE = STRIP.circle;
const SMALL = TILE.size / SIZE;

function Tile({ color, from, to, order, today, land }: { color: string; from: Spot; to: Spot | null; order: number; today: boolean; land: SharedValue<number> }) {
  const t = useTheme();
  const middle = useWindowDimensions().height / 2;
  const dx = to ? to.x - from.x : 0;
  const line = middle - from.y;
  const lift = to ? to.y - middle : 0;
  const style = useAnimatedStyle(() => {
    const ease = Easing.inOut(Easing.cubic);
    const wait = order * STAGGER;
    const spread = ease(interpolate(land.get(), [0, LINE_END], [0, 1], 'clamp'));
    const p = interpolate(land.get(), [LIFT_START + wait, 1 - STAGGER + wait], [0, 1], 'clamp');
    return {
      opacity: today ? 1 : interpolate(p, [0.7, 1], [1, 0], 'clamp'),
      backgroundColor: today ? interpolateColor(p, [0.45, 0.95], [color, t.inverse]) : color,
      borderRadius: interpolate(p, [0, 0.7], [TILE.radius / SMALL, SIZE / 2], 'clamp'),
      transform: [{ translateX: dx * spread }, { translateY: line * spread + lift * ease(p) }, { scale: today ? interpolate(p, [0.4, 1], [SMALL, 1], 'clamp') : SMALL }],
    };
  });
  return <Animated.View style={[styles.tile, { left: from.x - SIZE / 2, top: from.y - SIZE / 2 }, style]} />;
}

const styles = StyleSheet.create({
  tile: { position: 'absolute', width: SIZE, height: SIZE },
});
