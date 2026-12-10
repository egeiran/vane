import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { addHabit, updateSettings } from '../state';
import { EMPTY_DATA, type HabitInput } from '../types';

// Appen slik iOS starter den bare for å kjøre bakgrunnsoppgaven: dataene ligger i lagringen fra før,
// og ingen skjerm er åpnet. Modulene lastes på nytt i hver test, etter at lagringen er fylt.

const mockKv = new Map<string, string>();
/** Nøkler som ikke kan leses (en skadet database). */
const mockKvBroken = new Set<string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (k: string) => {
      if (mockKvBroken.has(k)) throw new Error('database disk image is malformed');
      return mockKv.get(k) ?? null;
    },
    setItemSync: (k: string, v: string) => void mockKv.set(k, v),
    removeItemSync: (k: string) => void mockKv.delete(k),
  },
}));

const mockTasks = new Map<string, () => Promise<number>>();
jest.mock('expo-task-manager', () => ({
  defineTask: (name: string, fn: () => Promise<number>) => void mockTasks.set(name, fn),
}));

const mockRegister = jest.fn(async (_name: string, _options?: object) => {});
const mockUnregister = jest.fn(async (_name: string) => {});
jest.mock('expo-background-task', () => ({
  BackgroundTaskResult: { Success: 1, Failed: 2 },
  registerTaskAsync: (name: string, options?: object) => mockRegister(name, options),
  unregisterTaskAsync: (name: string) => mockUnregister(name),
}));

type Scheduled = { identifier: string; content: { title: string; body: string }; trigger: { date?: Date } };
const mockNotifications = { granted: true, scheduled: [] as Scheduled[], fail: false, order: [] as string[] };
jest.mock('expo-notifications', () => ({
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date', TIME_INTERVAL: 'timeInterval' },
  getPermissionsAsync: async () => ({ granted: mockNotifications.granted, ios: { status: mockNotifications.granted ? 2 : 1 } }),
  getAllScheduledNotificationsAsync: async () => [...mockNotifications.scheduled],
  cancelScheduledNotificationAsync: async (id: string) => {
    mockNotifications.scheduled = mockNotifications.scheduled.filter((n) => n.identifier !== id);
  },
  scheduleNotificationAsync: async (n: Scheduled) => {
    if (mockNotifications.fail) throw new Error('iOS sa nei');
    mockNotifications.order.push('varsel');
    mockNotifications.scheduled = [...mockNotifications.scheduled.filter((s) => s.identifier !== n.identifier), n];
    return n.identifier;
  },
}));
jest.mock('expo-router', () => ({ router: { navigate() {} } }));

const mockWidgets = { syncs: 0 };
jest.mock('../widgetSync', () => ({
  syncWidgets: async () => {
    mockWidgets.syncs++;
    mockNotifications.order.push('widgeter');
  },
}));

const mockSett = { reads: 0 };
jest.mock('../settFile', () => ({
  readSettFromDisk: () => {
    mockSett.reads++;
    return null;
  },
}));

const READ: HabitInput = {
  name: 'Lese',
  color: 'fersken',
  type: 'check',
  target: 1,
  unit: '',
  schedule: { kind: 'daily' },
  reminder: '21:00',
};

/** Lagrer dataene slik appen har gjort det (zustand `persist`, `vane-data`). */
function saveOnPhone(onboarded = true) {
  let data = addHabit(EMPTY_DATA, READ, '2026-10-01', 'h1');
  data = updateSettings(data, { onboarded, remindersEnabled: true, morningEnabled: false });
  mockKv.set('vane-data', JSON.stringify({ state: data, version: 1 }));
}

type Module = typeof import('../backgroundRefill');
/** Starter appen på nytt: modulene lastes fra start og leser lagringen slik den er nå. */
function load(): Module {
  let mod!: Module;
  jest.isolateModules(() => {
    mod = jest.requireActual<Module>('../backgroundRefill');
  });
  return mod;
}

const runTask = () => mockTasks.get('vane-refill-reminders')!();
const habitReminders = () => mockNotifications.scheduled.filter((n) => n.identifier.startsWith('habit:'));

// Lørdag 17. oktober 2026 kl. 03:00, midt i natten, mens telefonen lader.
const NIGHT = new Date(2026, 9, 17, 3, 0);

beforeEach(() => {
  mockKv.clear();
  mockKvBroken.clear();
  mockTasks.clear();
  mockNotifications.granted = true;
  mockNotifications.scheduled = [];
  mockNotifications.order = [];
  mockNotifications.fail = false;
  mockSett.reads = 0;
  mockWidgets.syncs = 0;
  mockRegister.mockClear();
  mockUnregister.mockClear();
  jest.useFakeTimers({ now: NIGHT, doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'nextTick', 'queueMicrotask'] });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('påminnelsene fylles på i bakgrunnen', () => {
  it('oppgaven er definert så snart fila er lastet, før noen skjerm finnes', async () => {
    load();
    expect(mockTasks.has('vane-refill-reminders')).toBe(true);
  });

  it('legger inn påminnelsene fra dataene på telefonen, og husker når', async () => {
    saveOnPhone();
    // Det som lå inne fra forrige gang appen var åpen: bare én påminnelse igjen.
    mockNotifications.scheduled = [{ identifier: 'habit:h1:2026-10-17', content: { title: 'Lese', body: '' }, trigger: {} }];
    load();
    expect(await runTask()).toBe(1);
    const reminders = habitReminders();
    expect(reminders.length).toBeGreaterThan(7);
    expect(reminders.every((n) => n.trigger.date! > NIGHT)).toBe(true);
    expect(reminders.some((n) => n.identifier.includes('2026-10-25'))).toBe(true);
    expect(mockSett.reads).toBe(1);
    // Widgetene: trykkene leses inn, og de får dagen i dag. Før varslene, så mat lagt inn i widgeten
    // er med når matvarslene planlegges.
    expect(mockWidgets.syncs).toBe(1);
    expect(mockNotifications.order[0]).toBe('widgeter');
    expect(mockNotifications.order.slice(1).every((o) => o === 'varsel')).toBe(true);
    expect(mockKv.get('vane-background-refill')).toBe(NIGHT.toISOString());
  });

  it('rører ingenting når dataene ikke kunne leses (appen ser ny ut)', async () => {
    const before: Scheduled = { identifier: 'habit:h1:2026-10-17', content: { title: 'Lese', body: '' }, trigger: {} };
    mockNotifications.scheduled = [before];
    load();
    expect(await runTask()).toBe(1);
    expect(mockNotifications.scheduled).toEqual([before]);
    expect(mockKv.has('vane-background-refill')).toBe(false);
  });

  it('når dataene ikke kan leses, sletter verken oppgaven eller appens egen oppstart noe', async () => {
    saveOnPhone();
    mockKvBroken.add('vane-data');
    const before: Scheduled = { identifier: 'habit:h1:2026-10-17', content: { title: 'Lese', body: '' }, trigger: {} };
    mockNotifications.scheduled = [before];
    // Oppgaven og varslene fra samme lasting, slik iOS starter hele appen for oppgaven.
    let notifications!: typeof import('../notifications');
    jest.isolateModules(() => {
      jest.requireActual<Module>('../backgroundRefill');
      notifications = jest.requireActual<typeof import('../notifications')>('../notifications');
    });
    expect(notifications.dataLoaded()).toBe(false);
    // Appens egen oppstart (`effects.ts`) planlegger uten å vente på oppgaven.
    await notifications.syncNotificationsNow();
    jest.useFakeTimers({ now: NIGHT });
    const task = runTask();
    await jest.advanceTimersByTimeAsync(5000);
    expect(await task).toBe(1);
    expect(mockNotifications.scheduled).toEqual([before]);
    expect(mockWidgets.syncs).toBe(0);
    expect(mockKv.has('vane-background-refill')).toBe(false);
  });

  it('gjør ingenting før oppstarten er fullført eller uten lov til varsler', async () => {
    saveOnPhone(false);
    let mod = load();
    expect(await mod.refillInBackground()).toBe(false);
    saveOnPhone();
    mockNotifications.granted = false;
    mod = load();
    expect(await mod.refillInBackground()).toBe(false);
    expect(mockNotifications.scheduled).toEqual([]);
    expect(mockKv.has('vane-background-refill')).toBe(false);
  });

  it('en feil gir «Failed» til iOS, og tidspunktet skrives ikke', async () => {
    saveOnPhone();
    mockNotifications.fail = true;
    load();
    expect(await runTask()).toBe(2);
    expect(mockKv.has('vane-background-refill')).toBe(false);
  });

  it('venter på at dataene er lest inn, og gir opp etter fem sekunder', async () => {
    saveOnPhone();
    // Oppgaven og Penger-lageret fra samme lasting, så lageret kan late som det ikke er lest ennå.
    let mod!: Module;
    let money!: typeof import('../moneyStore').useMoney;
    jest.isolateModules(() => {
      mod = jest.requireActual<Module>('../backgroundRefill');
      money = jest.requireActual<typeof import('../moneyStore')>('../moneyStore').useMoney;
    });
    let finish = () => {};
    let done = false;
    const hydrated = jest.spyOn(money.persist, 'hasHydrated').mockImplementation(() => done);
    jest.spyOn(money.persist, 'onFinishHydration').mockImplementation((fn) => {
      finish = () => {
        done = true;
        fn(money.getState());
      };
      return () => {};
    });
    const waiting = mod.refillInBackground();
    await Promise.resolve();
    expect(habitReminders()).toEqual([]);
    finish();
    expect(await waiting).toBe(true);
    expect(habitReminders().length).toBeGreaterThan(0);

    // Blir de aldri lest, gir oppgaven opp i stedet for å slette varslene.
    mockNotifications.scheduled = [];
    done = false;
    jest.spyOn(money.persist, 'onFinishHydration').mockImplementation(() => () => {});
    jest.useFakeTimers({ now: NIGHT });
    const givingUp = mod.refillInBackground();
    await jest.advanceTimersByTimeAsync(5000);
    expect(await givingUp).toBe(false);
    expect(mockNotifications.scheduled).toEqual([]);
    hydrated.mockRestore();
  });
});

describe('oppgaven meldes på og av', () => {
  it('på med lov til varsler, omtrent to ganger i døgnet; av uten, og da glemmes tidspunktet', async () => {
    mockKv.set('vane-background-refill', NIGHT.toISOString());
    const mod = load();
    await mod.syncBackgroundRefill(true);
    expect(mockRegister).toHaveBeenCalledWith('vane-refill-reminders', { minimumInterval: 720 });
    expect(mod.lastBackgroundRefill()).toBe(NIGHT.toISOString());
    await mod.syncBackgroundRefill(false);
    expect(mockUnregister).toHaveBeenCalledWith('vane-refill-reminders');
    expect(mod.lastBackgroundRefill()).toBeNull();
  });

  it('Innstillinger får beskjed når tidspunktet skrives eller glemmes', async () => {
    saveOnPhone();
    const mod = load();
    const seen: (string | null)[] = [];
    const off = mod.onRefillChange(() => seen.push(mod.lastBackgroundRefill()));
    await runTask();
    await mod.syncBackgroundRefill(false);
    expect(seen).toEqual([NIGHT.toISOString(), null]);
    off();
    await runTask();
    expect(seen).toHaveLength(2);
  });

  it('en feil (simulatoren, eldre bygg) stopper ikke appen', async () => {
    const mod = load();
    mockRegister.mockRejectedValueOnce(new Error('ikke støttet'));
    await expect(mod.syncBackgroundRefill(true)).resolves.toBeUndefined();
  });

  it('tidspunktet leses til linja i Innstillinger', async () => {
    mockKv.set('vane-background-refill', NIGHT.toISOString());
    expect(load().lastBackgroundRefill()).toBe(NIGHT.toISOString());
  });
});
