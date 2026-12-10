import Storage from 'expo-sqlite/kv-store';
import { addUserInteractionListener } from 'expo-widgets';
import { Platform } from 'react-native';

import LockWidget from '@/widgets/LockWidget';
import PengerWidget from '@/widgets/PengerWidget';
import ProteinWidget from '@/widgets/ProteinWidget';
import TodayWidget from '@/widgets/TodayWidget';

import { addDays, fromKey, todayKey } from './dates';
import { pendingPurchases } from './money';
import { getFood, useFood } from './foodStore';
import { getMoney } from './moneyStore';
import { applyProteinTaps, buildProteinProps } from './proteinWidget';
import { newId } from './state';
import { getData, useStore } from './store';
import { applyWidgetTaps, buildLockProps, buildPengerProps, buildTodayProps, lockEntryTimes, pushedValues, type Pushed } from './widgetProps';

const supported = Platform.OS === 'ios';
/** Verdiene appen sist sendte til hjemskjerm-widgeten (se `Pushed`). */
const PUSHED_KEY = 'vane-widget-pushed';

function readPushed(): Pushed {
  try {
    return JSON.parse(Storage.getItemSync(PUSHED_KEY) ?? '{}');
  } catch {
    return {};
  }
}

/** Leser trykk gjort i widgeten inn i appen. */
async function pullToday() {
  let entries: Awaited<ReturnType<typeof TodayWidget.getTimeline>>;
  try {
    entries = await TodayWidget.getTimeline();
  } catch {
    return;
  }
  const data = getData();
  const next = applyWidgetTaps(data, entries.map((e) => e.props ?? {}), readPushed(), todayKey());
  if (next !== data) useStore.setState(next);
}

/** Leser forslag lagt inn eller tatt bort i protein-widgeten inn i Mat. */
async function pullProtein() {
  let entries: Awaited<ReturnType<typeof ProteinWidget.getTimeline>>;
  try {
    entries = await ProteinWidget.getTimeline();
  } catch {
    return;
  }
  const food = getFood();
  const now = new Date();
  const next = applyProteinTaps(food, entries.map((e) => e.props ?? {}), todayKey(now), now, () => newId('e'));
  if (next !== food) useFood.setState(next);
}

/** Hver widget for seg, så en feil i den ene ikke stopper lesingen av trykkene i den andre. */
async function pull() {
  try {
    await pullToday();
  } catch (e) {
    console.warn('[vane] Kunne ikke lese trykk fra hjemskjerm-widgeten', e);
  }
  try {
    await pullProtein();
  } catch (e) {
    console.warn('[vane] Kunne ikke lese trykk fra protein-widgeten', e);
  }
}

/**
 * Sender dagens tilstand til widgetene, pluss oppslag som tar over senere: hjemskjermen bytter ved
 * midnatt, låseskjermen også kl. 12 (se `lockEntryTimes`).
 */
function push() {
  const data = getData();
  const moneyOn = data.settings.modules.money;
  // Med Penger av viser «I dag» ikke merket for kjøp som venter.
  const waiting = moneyOn ? pendingPurchases(getMoney()).length : 0;
  const now = new Date();
  const today = todayKey(now);
  const tomorrow = addDays(today, 1);
  // Hver widget for seg, så en feil i den ene ikke stopper den andre.
  try {
    const todayEntries = [
      { date: now, props: buildTodayProps(data, today, now, waiting) },
      { date: fromKey(tomorrow), props: buildTodayProps(data, tomorrow, fromKey(tomorrow), waiting) },
    ];
    TodayWidget.updateTimeline(todayEntries);
    Storage.setItemSync(PUSHED_KEY, JSON.stringify(pushedValues(todayEntries.map((e) => e.props))));
  } catch (e) {
    console.warn('[vane] Kunne ikke oppdatere hjemskjerm-widgeten', e);
  }
  try {
    LockWidget.updateTimeline(lockEntryTimes(now).map((at) => ({ date: at, props: buildLockProps(data, todayKey(at), at) })));
  } catch (e) {
    console.warn('[vane] Kunne ikke oppdatere låseskjerm-widgeten', e);
  }
  try {
    PengerWidget.updateTimeline([{ date: now, props: buildPengerProps(waiting, moneyOn) }]);
  } catch (e) {
    console.warn('[vane] Kunne ikke oppdatere penger-widgeten', e);
  }
  // Bare én oppføring, uten en for i morgen: et trykk lagres bare i oppføringen som vises, og når den
  // er den siste, ber iOS om ny tidslinje og tegner widgeten på nytt, så måltidet følger klokka.
  // Dagsskiftet tar widgeten selv (se `ProteinWidget.tsx`).
  try {
    ProteinWidget.updateTimeline([{ date: now, props: buildProteinProps(getFood(), data.settings, today) }]);
  } catch (e) {
    console.warn('[vane] Kunne ikke oppdatere protein-widgeten', e);
  }
}

let queue: Promise<void> = Promise.resolve();
let timer: ReturnType<typeof setTimeout> | null = null;

/**
 * Synker med widgetene: leser først trykk fra widgeten, og sender så appens tilstand tilbake.
 * Alt går i kø, så appen aldri sender (og overskriver widgeten) før den har lest trykkene der.
 */
export function syncWidgets(): Promise<void> {
  if (!supported) return Promise.resolve();
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  // Feiler en synk, må ikke køen bli stående avvist: da ville neste synk hoppet over `pull` og sendt
  // over trykk som ikke er lest.
  queue = queue
    .then(pull)
    .then(push)
    .catch((e) => console.warn('[vane] Kunne ikke synke widgetene', e));
  return queue;
}

/** Samler raske endringer i appen til én synk. */
export function scheduleSyncWidgets() {
  if (!supported) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    syncWidgets();
  }, 100);
}

/** Når appen kjører og noen trykker i widgeten: hent endringen og send oppdatert tilstand tilbake. */
export function listenToWidgetTaps() {
  if (!supported) return () => {};
  const sub = addUserInteractionListener((event) => {
    if (event.source === 'TodayWidget' || event.source === 'ProteinWidget') syncWidgets();
  });
  return () => sub.remove();
}
