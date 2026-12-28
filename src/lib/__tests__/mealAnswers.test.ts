import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { NotificationResponse } from 'expo-notifications';

import { EMPTY_FOOD } from '../food';
import { useFood } from '../foodStore';
import { updateMeal } from '../foodState';
import { configureNotifications, handleNotificationResponse, syncNotifications } from '../notifications';
import { useStore } from '../store';

// Knappene på «Har du logget lunsj?», slik appen får svarene når den er lukket eller i bakgrunnen.

jest.mock('expo-sqlite/kv-store', () => {
  const kv = new Map<string, string>();
  return {
    __esModule: true,
    default: { getItemSync: (k: string) => kv.get(k) ?? null, setItemSync: (k: string, v: string) => void kv.set(k, v), removeItemSync: (k: string) => void kv.delete(k) },
  };
});
type Scheduled = { identifier: string; content: { title: string; body: string; data: object; categoryIdentifier?: string }; trigger: { seconds?: number } };
/** Som iOS: den samlede lista leses, og skrives etterpå. */
const mock = { scheduled: [] as Scheduled[], categories: {} as Record<string, string[]>, opened: [] as unknown[] };
jest.mock('expo-notifications', () => ({
  DEFAULT_ACTION_IDENTIFIER: 'default',
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date', TIME_INTERVAL: 'timeInterval' },
  setNotificationHandler() {},
  setNotificationCategoryAsync: async (id: string, actions: { buttonTitle: string }[]) => {
    const before = mock.categories;
    await new Promise<void>((r) => setImmediate(() => r()));
    mock.categories = { ...before, [id]: actions.map((a) => a.buttonTitle) };
  },
  getPermissionsAsync: async () => ({ granted: true }),
  getAllScheduledNotificationsAsync: async () => [...mock.scheduled],
  cancelScheduledNotificationAsync: async (id: string) => void (mock.scheduled = mock.scheduled.filter((n) => n.identifier !== id)),
  scheduleNotificationAsync: async (n: Scheduled) => void (mock.scheduled = [...mock.scheduled.filter((s) => s.identifier !== n.identifier), n]),
}));
jest.mock('expo-router', () => ({ router: { navigate: (href: unknown) => void mock.opened.push(href) } }));

const TODAY = '2026-11-13';
let sent = 0;
const answer = (actionIdentifier: string, day = TODAY) =>
  handleNotificationResponse({
    actionIdentifier,
    notification: {
      date: ++sent,
      request: { identifier: `food:meal:lunsj:${day}`, content: { title: 'Har du logget lunsj?', body: 'I går: 38 g · Kyllingsalat', data: { kind: 'food', day, mealId: 'lunsj' }, categoryIdentifier: 'foodMealSame' } },
    },
  } as unknown as NotificationResponse);
const names = (day = TODAY) => (useFood.getState().entries[day] ?? []).map((e) => `${e.mealId} ${e.name} ${e.time}`);
const food = (name: string) => ({ time: '12:00', mealId: 'lunsj', name, protein: 380, kcal: null, ref: null, amount: null });
const snoozed = () => mock.scheduled.filter((n) => n.identifier.startsWith('mealsnooze:'));

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 10, 13, 14, 5), doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'nextTick', 'queueMicrotask'] });
  Object.assign(mock, { scheduled: [], categories: {}, opened: [] });
  useFood.setState(updateMeal(EMPTY_FOOD, 'lunsj', { remind: true }));
  const { settings, updateSettings } = useStore.getState();
  updateSettings({ onboarded: true, modules: { ...settings.modules, food: true } });
  useFood.getState().addEntry('2026-11-12', food('Kyllingsalat'));
});
afterEach(() => {
  jest.useRealTimers();
});

describe('knappene på måltidsvarselet', () => {
  it('alle knappene blir registrert, også når flere registreres samtidig', async () => {
    configureNotifications();
    await new Promise((r) => setTimeout(r, 50));
    expect(mock.categories).toEqual({ 'habit-check': ['Gjort', 'Om 1 time'], 'habit-count': ['+1', 'Om 1 time'], foodMeal: ['Om 1 time'], foodMealSame: ['Som i går', 'Om 1 time'] });
  });

  it('«Som i går» legger inn det samme, og aldri dobbelt', () => {
    answer('foodSame');
    expect(names()).toEqual(['lunsj Kyllingsalat 14:05']);
    answer('foodSame');
    expect(names()).toHaveLength(1);
    expect(mock.opened).toEqual([]);
  });

  it('«Som i går» rører ikke et måltid som er logget, en gammel dag eller Mat når den er av', () => {
    useFood.getState().addEntry(TODAY, food('Suppe'));
    answer('foodSame');
    expect(names()).toEqual(['lunsj Suppe 12:00']);
    useFood.getState().addEntry('2026-11-08', food('Laks'));
    answer('foodSame', '2026-11-09');
    expect(names('2026-11-09')).toEqual([]);
    const { settings, updateSettings } = useStore.getState();
    updateSettings({ modules: { ...settings.modules, food: false } });
    useFood.setState({ entries: { '2026-11-12': useFood.getState().entries['2026-11-12'] } });
    answer('foodSame');
    expect(names()).toEqual([]);
  });

  it('«Om 1 time» blir stående når varslene legges inn på nytt, til måltidet er logget', async () => {
    answer('snooze');
    expect(snoozed()).toMatchObject([{ content: { title: 'Har du logget lunsj?', categoryIdentifier: 'foodMealSame', data: { mealId: 'lunsj' } }, trigger: { seconds: 3600 } }]);
    await syncNotifications();
    expect(snoozed()).toHaveLength(1);
    expect(mock.scheduled.find((n) => n.identifier === 'food:meal:lunsj:2026-11-14')?.content.categoryIdentifier).toBe('foodMeal');
    useFood.getState().addEntry(TODAY, food('Suppe'));
    await syncNotifications();
    expect(snoozed()).toEqual([]);
    answer('snooze');
    expect(snoozed()).toEqual([]);
  });

  it('et trykk på varselet åpner loggearket som før', async () => {
    answer('default');
    await new Promise((r) => setTimeout(r, 80));
    expect(mock.opened).toEqual([{ pathname: '/food-log', params: { day: TODAY, meal: 'lunsj' } }]);
  });
});
