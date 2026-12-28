import * as Notifications from 'expo-notifications';
import { IosAuthorizationStatus } from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';
import { router, type Href } from 'expo-router';
import { Platform } from 'react-native';

import { tr } from '@/i18n';

import { parseTime, todayKey } from './dates';
import { canEditFood, foodOn, keepMealSnooze, MAX_FOOD_REMINDERS, MEAL_SNOOZE, planFoodReminders } from './food';
import { getFood, logSameAsBefore, useFood } from './foodStore';
import { getMoney, useMoney } from './moneyStore';
import { setCategory } from './notificationCategories';
import { handlePurchaseResponse } from './purchases';
import { planRecurringReminders, recurringOn } from './recurring';
import {
  ACTION_DONE,
  ACTION_INC,
  ACTION_SAME,
  ACTION_SNOOZE,
  CATEGORY_CHECK,
  CATEGORY_COUNT,
  CATEGORY_MEAL,
  CATEGORY_MEAL_SAME,
  EVENING,
  MAX_REMINDERS,
  MORNING,
  planReminders,
  wantsEvening,
} from './reminders';
import { getData, useStore } from './store';

const supported = Platform.OS === 'ios' || Platform.OS === 'android';
const HANDLED_KEY = 'vane-handled-responses';

export function configureNotifications() {
  if (!supported) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  const snooze = { identifier: ACTION_SNOOZE, buttonTitle: tr.notifications.snooze, options: { opensAppToForeground: false } };
  setCategory(CATEGORY_CHECK, [
    { identifier: ACTION_DONE, buttonTitle: tr.notifications.done, options: { opensAppToForeground: false } },
    snooze,
  ]).catch(() => {});
  setCategory(CATEGORY_COUNT, [
    { identifier: ACTION_INC, buttonTitle: '+1', options: { opensAppToForeground: false } },
    snooze,
  ]).catch(() => {});
  setCategory(CATEGORY_MEAL, [snooze]).catch(() => {});
  setCategory(CATEGORY_MEAL_SAME, [
    { identifier: ACTION_SAME, buttonTitle: tr.food.sameAsYesterday, options: { opensAppToForeground: false } },
    snooze,
  ]).catch(() => {});
}

function allowed(p: Notifications.NotificationPermissionsStatus): boolean {
  return p.granted || p.ios?.status === IosAuthorizationStatus.PROVISIONAL;
}

export async function hasPermission(): Promise<boolean> {
  if (!supported) return false;
  return allowed(await Notifications.getPermissionsAsync());
}

/** `ask`: iOS har ikke spurt ennå. `denied`: brukeren har sagt nei, og må slå det på i Innstillinger. */
export type PermissionStatus = 'granted' | 'ask' | 'denied';

export async function permissionStatus(): Promise<PermissionStatus> {
  if (!supported) return 'denied';
  const p = await Notifications.getPermissionsAsync();
  return allowed(p) ? 'granted' : p.canAskAgain ? 'ask' : 'denied';
}

/** Spør om lov til varsler hvis vi ikke har spurt før. Returnerer om vi har lov. */
export async function requestPermission(): Promise<boolean> {
  if (!supported) return false;
  const current = await Notifications.getPermissionsAsync();
  if (allowed(current)) return true;
  if (!current.canAskAgain) return false;
  const res = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  return allowed(res);
}

let syncTimer: ReturnType<typeof setTimeout> | null = null;
let syncing: Promise<void> = Promise.resolve();

/** Planlegger varsler på nytt litt etter siste endring, så mange raske trykk gir én jobb. */
export function scheduleNotificationSync(delay = 800) {
  if (!supported) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    syncNotificationsNow().catch(() => {});
  }, delay);
}

/**
 * Planlegger varslene etter jobben som eventuelt pågår, og svarer når det er gjort. To jobber
 * samtidig kunne slette varslene den andre nettopp la inn (oppstarten og bakgrunnsoppgaven kan
 * komme samtidig, se `backgroundRefill.ts`).
 */
export function syncNotificationsNow(): Promise<void> {
  if (!supported) return Promise.resolve();
  const run = syncing.then(syncNotifications);
  syncing = run.catch(() => {});
  return run;
}

/**
 * Om dataene er lest inn. Feiler lesingen (en skadet database), ser appen ny ut: da ville alle
 * varslene blitt slettet og ingen lagt inn. Gjelder også oppstarten når iOS starter appen bare for
 * bakgrunnsoppgaven.
 */
export function dataLoaded(): boolean {
  return useStore.persist.hasHydrated() && useMoney.persist.hasHydrated() && useFood.persist.hasHydrated();
}

/**
 * Legger inn morgenvarselet, kveldsvarselet, påminnelsene for de neste dagene og varslene dagen før
 * faste utgifter på nytt. Rører ingenting hvis dataene ikke er lest inn.
 */
export async function syncNotifications(): Promise<void> {
  if (!dataLoaded() || !(await hasPermission())) return;
  const data = getData();
  const recurring = planRecurringReminders(getMoney(), data.settings);
  const food = planFoodReminders(getFood(), data.settings).slice(0, MAX_FOOD_REMINDERS);

  // Et måltid som er utsatt med «Om 1 time», blir stående til det er logget.
  const doneSnooze = (n: Notifications.NotificationRequest) => {
    const { day, mealId } = (n.content.data ?? {}) as ResponseData;
    return n.identifier.startsWith(MEAL_SNOOZE) && !(day && mealId && keepMealSnooze(getFood(), data.settings, day, mealId, todayKey()));
  };

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter(
        (n) =>
          n.identifier === MORNING.id ||
          n.identifier === EVENING.id ||
          n.identifier.startsWith('habit:') ||
          n.identifier.startsWith('recurring:') ||
          n.identifier.startsWith('food:') ||
          doneSnooze(n)
      )
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );

  if (data.settings.morningEnabled) {
    const { hour, minute } = parseTime(data.settings.morningTime);
    await Notifications.scheduleNotificationAsync({
      identifier: MORNING.id,
      content: { title: MORNING.title, body: MORNING.body, data: { kind: 'morning' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute },
    });
  }

  if (wantsEvening(data.settings)) {
    const { hour, minute } = parseTime(data.settings.eveningTime);
    await Notifications.scheduleNotificationAsync({
      identifier: EVENING.id,
      content: { title: EVENING.title, body: EVENING.body, data: { kind: 'evening' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute },
    });
  }

  // Alle på én gang: appen kan ha kort tid når den bare er startet i bakgrunnen. Varslene for faste
  // utgifter og mat tar plass fra vanepåminnelsene, så det samlede tallet holder seg under iOS-grensen.
  await Promise.all([
    ...planReminders(data, new Date(), MAX_REMINDERS - recurring.length - food.length).map((r) =>
      Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body, data: r.data, categoryIdentifier: r.category },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.date },
      })
    ),
    ...[...recurring.map((r) => ({ ...r, category: undefined })), ...food].map((r) =>
      Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body, data: r.data, ...(r.category ? { categoryIdentifier: r.category } : {}) },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.date },
      })
    ),
  ]);
}

/** Et morgenvarsel om fem sekunder, så man kan se hvordan det ser ut. */
export async function sendTestNotification(): Promise<boolean> {
  if (!(await requestPermission())) return false;
  await Notifications.scheduleNotificationAsync({
    identifier: `test:${Date.now()}`,
    content: { title: MORNING.title, body: MORNING.body, data: { kind: 'morning' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5 },
  });
  return true;
}

/** Et svar skal bare telle én gang, selv om appen startes på nytt rett etterpå. */
function markHandled(r: Notifications.NotificationResponse): boolean {
  const key = `${r.notification.request.identifier}|${r.actionIdentifier}|${r.notification.date}`;
  let handled: string[] = [];
  try {
    handled = JSON.parse(Storage.getItemSync(HANDLED_KEY) ?? '[]');
  } catch {
    handled = [];
  }
  if (handled.includes(key)) return false;
  Storage.setItemSync(HANDLED_KEY, JSON.stringify([...handled, key].slice(-40)));
  return true;
}

function navigate(href: Href) {
  // Under oppstarten er resten av appen låst. Da blir man der man er.
  if (!getData().settings.onboarded) return;
  // Ved kald oppstart er ikke navigasjonen alltid klar på første tikk.
  setTimeout(() => {
    try {
      router.navigate(href);
    } catch {
      // Ingen navigasjon tilgjengelig – appen åpner på I dag uansett.
    }
  }, 50);
}

/**
 * Knappene på «Har du logget lunsj?». «Som i går» legger bare inn når måltidet fortsatt er tomt, og
 * «Om 1 time» gjør ingenting når det er logget i mellomtiden.
 */
function answerMeal(r: Notifications.NotificationResponse, { day, mealId }: ResponseData) {
  const { settings } = getData();
  if (!day || !mealId || !foodOn(settings) || !canEditFood(day, todayKey())) return;
  if (r.actionIdentifier === ACTION_SAME) {
    logSameAsBefore(day, mealId);
    return;
  }
  if (!keepMealSnooze(getFood(), settings, day, mealId, todayKey())) return;
  const { title, body, data, categoryIdentifier } = r.notification.request.content;
  Notifications.scheduleNotificationAsync({
    identifier: `${MEAL_SNOOZE}${mealId}:${day}`,
    content: { title: title ?? '', body: body ?? '', data, categoryIdentifier: categoryIdentifier ?? CATEGORY_MEAL },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3600 },
  }).catch(() => {});
}

type ResponseData = { kind?: string; habitId?: string; day?: string; mealId?: string };

export function handleNotificationResponse(r: Notifications.NotificationResponse) {
  if (!markHandled(r)) return;
  if (handlePurchaseResponse(r)) return;
  const content = r.notification.request.content;
  const data = (content.data ?? {}) as ResponseData;
  const opened = r.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER;

  if (data.kind === 'morning') {
    if (opened) navigate('/goals');
    return;
  }
  // Kveldsvarselet åpner I dag, der dagboken er.
  if (data.kind === 'evening') {
    if (opened) navigate('/');
    return;
  }
  // Varselet dagen før en fast utgift åpner lista, hvis modulen fortsatt er på.
  if (data.kind === 'recurring') {
    if (opened) navigate(recurringOn(getData().settings) ? '/recurring' : '/');
    return;
  }
  // Matvarslene åpner loggearket for dagen og måltidet, så lenge dagen fortsatt kan endres.
  if (data.kind === 'food') {
    if (r.actionIdentifier === ACTION_SAME || r.actionIdentifier === ACTION_SNOOZE) return answerMeal(r, data);
    if (!opened) return;
    if (!foodOn(getData().settings)) return navigate('/');
    if (!data.day || !canEditFood(data.day, todayKey())) return navigate('/food');
    navigate({ pathname: '/food-log', params: data.mealId ? { day: data.day, meal: data.mealId } : { day: data.day } });
    return;
  }
  if (data.kind !== 'habit' || !data.habitId || !data.day) return;

  const store = useStore.getState();
  if (!store.habits.some((h) => h.id === data.habitId)) return;

  switch (r.actionIdentifier) {
    case ACTION_DONE:
      store.complete(data.habitId, data.day);
      break;
    case ACTION_INC:
      store.increment(data.habitId, data.day, 1);
      break;
    case ACTION_SNOOZE:
      Notifications.scheduleNotificationAsync({
        identifier: `snooze:${data.habitId}:${Date.now()}`,
        content: {
          title: content.title ?? '',
          // Den siste påminnelsens «Åpne Vane …» hører ikke med i en utsatt påminnelse.
          body: (content.body ?? '').replace(` ${tr.notifications.openToContinue}`, ''),
          data: content.data,
          categoryIdentifier: content.categoryIdentifier ?? CATEGORY_CHECK,
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3600 },
      }).catch(() => {});
      break;
    default:
      if (opened) navigate('/');
  }
}
