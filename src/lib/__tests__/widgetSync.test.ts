import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { addDays, todayKey } from '../dates';
import { EMPTY_FOOD } from '../food';
import { useFood } from '../foodStore';
import * as F from '../foodState';
import { valueOn } from '../habits';
import * as Money from '../money';
import { EMPTY_MONEY } from '../money';
import { importPurchase } from '../moneyState';
import { useMoney } from '../moneyStore';
import { useStore } from '../store';
import { EMPTY_DATA, type FoodData } from '../types';
import * as WidgetProps from '../widgetProps';
import { scheduleSyncWidgets, syncWidgets } from '../widgetSync';

type Entry = { date: Date; props: any };

const mockKv = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (k: string) => mockKv.get(k) ?? null,
    setItemSync: (k: string, v: string) => void mockKv.set(k, v),
    removeItemSync: (k: string) => void mockKv.delete(k),
  },
}));
jest.mock('expo-widgets', () => ({ addUserInteractionListener: () => ({ remove() {} }) }));

/** Widget-lagringen (App Group) slik iOS har den: den kan ikke lagre null eller undefined. */
const mockWidget = { timeline: [] as Entry[] };
function mockAssertStorable(value: unknown, path = 'props'): void {
  if (value === null || value === undefined) throw new Error(`Kan ikke lagres i widget-lagringen: ${path}`);
  if (typeof value === 'object' && !(value instanceof Date)) {
    for (const [k, v] of Object.entries(value)) mockAssertStorable(v, `${path}.${k}`);
  }
}
jest.mock('@/widgets/TodayWidget', () => ({
  __esModule: true,
  default: {
    updateTimeline: (entries: Entry[]) => {
      mockAssertStorable(entries);
      mockWidget.timeline = structuredClone(entries);
    },
    getTimeline: async () => structuredClone(mockWidget.timeline),
  },
}));
jest.mock('@/widgets/LockWidget', () => ({ __esModule: true, default: { updateTimeline: (e: Entry[]) => mockAssertStorable(e) } }));
const mockPenger = { timeline: [] as Entry[] };
jest.mock('@/widgets/PengerWidget', () => ({
  __esModule: true,
  default: {
    updateTimeline: (entries: Entry[]) => {
      mockAssertStorable(entries);
      mockPenger.timeline = structuredClone(entries);
    },
  },
}));

const mockProtein = { timeline: [] as Entry[] };
jest.mock('@/widgets/ProteinWidget', () => ({
  __esModule: true,
  default: {
    updateTimeline: (entries: Entry[]) => {
      mockAssertStorable(entries);
      mockProtein.timeline = structuredClone(entries);
    },
    getTimeline: async () => structuredClone(mockProtein.timeline),
  },
}));

/** Det widgeten gjør ved et trykk: endrer verdien i oppslaget som vises. */
function tapInWidget(id: string, value: number) {
  const entry = mockWidget.timeline[0];
  entry.props.items = entry.props.items.map((i: any) => (i.id === id ? { ...i, value } : i));
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('synk med widgeten', () => {
  let unsubscribe: () => void;
  const today = todayKey();

  beforeEach(() => {
    mockKv.clear();
    useStore.setState(EMPTY_DATA);
    useStore.getState().addHabit(
      { name: 'Gå en tur', color: 'salvie', type: 'check', target: 1, unit: '', schedule: { kind: 'daily' }, reminder: null },
      '2026-01-01'
    );
    // Samme kobling som i appen: endringer i appen gir en synk.
    unsubscribe = useStore.subscribe((s, prev) => {
      if (s.logs !== prev.logs || s.goals !== prev.goals) scheduleSyncWidgets();
    });
  });
  afterEach(() => unsubscribe());

  it('kan angre i appen etter at noe er huket av i widgeten', async () => {
    const id = useStore.getState().habits[0].id;
    await syncWidgets();

    tapInWidget(id, 1);
    await syncWidgets(); // appen åpnes
    expect(valueOn(useStore.getState(), id, today)).toBe(1);
    await wait(150);

    useStore.getState().toggle(id, today); // angre i appen
    await wait(150);
    await syncWidgets();
    expect(valueOn(useStore.getState(), id, today)).toBe(0);
    expect(mockWidget.timeline[0].props.items[0].value).toBe(0);
  });

  it('sender endringer fra appen til widgeten', async () => {
    const id = useStore.getState().habits[0].id;
    await syncWidgets();
    useStore.getState().toggle(id, today);
    await wait(150);
    expect(mockWidget.timeline[0].props.items[0].value).toBe(1);
  });

  it('sender antall kjøp som venter til widgetene', async () => {
    useMoney.setState(importPurchase(EMPTY_MONEY, { id: 'k', amountText: '149', merchant: 'Kiwi', at: new Date() }));
    await syncWidgets();
    expect(mockPenger.timeline[0].props.waiting).toBe(1);
    expect(mockPenger.timeline[0].props.text.waiting).toBe('kjøp venter');
    expect(mockWidget.timeline[0].props.waiting).toBe(1);
    useMoney.setState(EMPTY_MONEY);
    await syncWidgets();
    expect(mockPenger.timeline[0].props.waiting).toBe(0);
  });

  it('viser ikke kjøp som venter når Penger er slått av', async () => {
    useMoney.setState(importPurchase(EMPTY_MONEY, { id: 'k', amountText: '149', merchant: 'Kiwi', at: new Date() }));
    const settings = useStore.getState().settings;
    useStore.setState({ settings: { ...settings, modules: { ...settings.modules, money: false } } });
    await syncWidgets();
    expect(mockWidget.timeline[0].props.waiting).toBe(0);
    expect(mockPenger.timeline[0].props).toMatchObject({ waiting: 0, enabled: false });
    useStore.setState({ settings });
    useMoney.setState(EMPTY_MONEY);
  });
});

describe('synk med protein-widgeten', () => {
  const today = todayKey();
  const skyr = { kind: 'food' as const, id: 'skyr' };
  const twoCups = { kind: 'portion' as const, count: 2, label: 'beger', grams: 160 };
  let settings: ReturnType<typeof useStore.getState>['settings'];

  beforeEach(() => {
    mockKv.clear();
    mockProtein.timeline = [];
    useStore.setState(EMPTY_DATA);
    settings = useStore.getState().settings;
    useStore.setState({ settings: { ...settings, modules: { ...settings.modules, food: true } } });
    // Skyr til mellommåltid i går, så det er forslaget uansett når på dagen testen kjører.
    let food: FoodData = { ...EMPTY_FOOD, foods: [{ id: 'skyr', name: 'Skyr', portion: { label: 'beger', grams: 160, protein: 176, kcal: 99 }, per100: null, mvtId: null }] };
    food = F.addEntry(food, addDays(today, -1), { time: '10:30', mealId: 'mellom', name: 'Skyr', protein: 352, kcal: 198, ref: skyr, amount: twoCups }, 'e1');
    useFood.setState(food);
  });
  afterEach(() => {
    useFood.setState(EMPTY_FOOD);
    useStore.setState(EMPTY_DATA);
  });

  /** Hake på skyr i alle måltidene i oppføringen som vises, som om man trykket i det som vises nå. */
  function tapSkyr() {
    const props = mockProtein.timeline[0].props;
    props.meals = props.meals.map((m: any) => ({ ...m, items: m.items.map((i: any) => (i.key === 'food:skyr' && m.id === 'mellom' ? { ...i, added: !i.added } : i)) }));
  }

  it('får én oppføring for i dag, som kan lagres i widgeten', async () => {
    await syncWidgets();
    expect(mockProtein.timeline).toHaveLength(1);
    expect(mockProtein.timeline[0].props).toMatchObject({ day: today, enabled: true, protein: 0 });
    const snack = mockProtein.timeline[0].props.meals.find((m: any) => m.id === 'mellom');
    expect(snack.items[0]).toMatchObject({ key: 'food:skyr', amount: '2 beger', added: false, sent: false });
  });

  it('et trykk legges inn når appen synker, én gang, og widgeten får hake fra appen', async () => {
    await syncWidgets();
    tapSkyr();
    await syncWidgets();
    expect(useFood.getState().entries[today]).toEqual([expect.objectContaining({ name: 'Skyr', mealId: 'mellom', protein: 352, amount: twoCups })]);
    const snack = mockProtein.timeline[0].props.meals.find((m: any) => m.id === 'mellom');
    expect(snack.items[0]).toMatchObject({ added: true, sent: true });
    expect(mockProtein.timeline[0].props.protein).toBe(352);
    // Synker igjen: ingenting dobbelt.
    await syncWidgets();
    expect(useFood.getState().entries[today]).toHaveLength(1);
    // Haken tatt bort i widgeten: borte i appen også.
    tapSkyr();
    await syncWidgets();
    expect(useFood.getState().entries[today] ?? []).toEqual([]);
  });

  it('en feil i hjemskjerm-widgeten stopper ikke trykkene i protein-widgeten', async () => {
    await syncWidgets();
    tapSkyr();
    // Trykkene i «I dag» kan ikke leses. Skyr fra protein-widgeten skal likevel inn, og ikke overskrives.
    const broken = jest.spyOn(WidgetProps, 'applyWidgetTaps').mockImplementation(() => {
      throw new Error('kan ikke leses');
    });
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      await syncWidgets();
    } finally {
      broken.mockRestore();
      warn.mockRestore();
    }
    expect(useFood.getState().entries[today]).toEqual([expect.objectContaining({ name: 'Skyr', mealId: 'mellom' })]);
    expect(mockProtein.timeline[0].props.protein).toBe(352);
  });

  it('en feil når appen sender, stopper ikke de andre widgetene, og neste synk leser trykkene først', async () => {
    await syncWidgets();
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      // «I dag» kan ikke bygges: protein-widgeten får likevel sitt.
      const today_ = jest.spyOn(WidgetProps, 'buildTodayProps').mockImplementation(() => {
        throw new Error('kan ikke bygges');
      });
      tapSkyr();
      await syncWidgets();
      today_.mockRestore();
      expect(mockProtein.timeline[0].props.protein).toBe(352);
      // Hele synken feiler: neste synk leser likevel trykket først og sender det ikke bort.
      const money = jest.spyOn(Money, 'pendingPurchases').mockImplementation(() => {
        throw new Error('kan ikke telles');
      });
      await syncWidgets();
      money.mockRestore();
      tapSkyr();
      await syncWidgets();
      expect(useFood.getState().entries[today] ?? []).toEqual([]);
      expect(mockProtein.timeline[0].props.protein).toBe(0);
    } finally {
      warn.mockRestore();
    }
  });

  it('et trykk i går som widgeten la i `prev` da dagen begynte, tas inn', async () => {
    const yesterday = addDays(today, -1);
    // I går var skyr lagt inn to ganger til mellommåltid (e1, og e2 senere). Widgeten viste e1, og
    // haken ble tatt bort der. Appen ble ikke åpnet, og i dag begynte widgeten på dagen selv med i
    // går i `prev`.
    useFood.setState(F.addEntry(useFood.getState(), yesterday, { time: '15:00', mealId: 'mellom', name: 'Skyr', protein: 352, kcal: 198, ref: skyr, amount: twoCups }, 'e2'));
    await syncWidgets();
    const props = mockProtein.timeline[0].props;
    const sentYesterday = { day: yesterday, meals: props.meals.map((m: any) => ({ ...m, items: m.items.map((i: any) => (m.id === 'mellom' && i.key === 'food:skyr' ? { ...i, added: false, sent: true, loggedId: 'e1' } : i)) })) };
    mockProtein.timeline[0].props = { ...props, prev: sentYesterday };
    await syncWidgets();
    // Akkurat den widgeten viste, er borte. Den andre står.
    expect(useFood.getState().entries[yesterday].map((e) => e.id)).toEqual(['e2']);
  });

  it('Mat slått av: widgeten sier det, og et trykk gjort før det, blir ikke borte', async () => {
    await syncWidgets();
    tapSkyr();
    useStore.setState({ settings: { ...settings, modules: { ...settings.modules, food: false } } });
    await syncWidgets();
    expect(mockProtein.timeline[0].props).toMatchObject({ enabled: false, meals: [] });
    expect(useFood.getState().entries[today]).toHaveLength(1);
  });
});
