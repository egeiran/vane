import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, createElement } from 'react';
import { createRoot } from 'test-renderer';

import { FoodCard } from '@/components/FoodCard';

import { EMPTY_FOOD } from '../food';
import { useFood } from '../foodStore';

// Hold inne + på I dag. Menyen finnes bare på iPhone, så her fanges valgene den får.

jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync() {}, removeItemSync() {} } }));
type Item = { label: string; onPress: () => void };
const mock = { items: [] as Item[], title: undefined as string | undefined, undo: null as { text: string; run: () => void } | null };
jest.mock('@/components/RowMenu', () => ({
  RowMenu: (p: { items: Item[]; title?: string; children: unknown }) => {
    mock.items = p.items;
    mock.title = p.title;
    return p.children;
  },
}));
jest.mock('@/components/UndoToast', () => ({ showUndo: (text: string, run: () => void) => void (mock.undo = { text, run }) }));
jest.mock('@/components/ui', () => ({ IconButton: () => null, tick() {} }));
jest.mock('@/components/ProteinBar', () => ({ ProteinBar: () => null }));

const food = (name: string, mealId = 'lunsj', protein = 380) => ({ time: '12:00', mealId, name, protein, kcal: null, ref: null, amount: null });
const names = (day: string) => (useFood.getState().entries[day] ?? []).map((e) => `${e.mealId} ${e.name}`);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 10, 13, 12, 0), doNotFake: ['setTimeout', 'setImmediate', 'nextTick', 'queueMicrotask'] });
  useFood.setState(EMPTY_FOOD);
  const { addEntry } = useFood.getState();
  addEntry('2026-11-12', food('Kyllingsalat'));
  addEntry('2026-11-11', food('Suppe', 'lunsj', 90));
  addEntry('2026-11-10', food('Suppe', 'lunsj', 90));
  addEntry('2026-11-10', food('Laks', 'middag', 400));
  addEntry('2026-11-09', food('Skyr', 'frokost', 170));
});
afterEach(() => {
  jest.useRealTimers();
});

async function show(day: string, editable = true) {
  mock.items = [];
  const root = createRoot();
  await act(async () => root.render(createElement(FoodCard, { day, today: '2026-11-13', editable })));
  return () => act(async () => root.unmount());
}

describe('hold inne + på matkortet', () => {
  it('viser «Som i går» og de tre øverste for måltidet nå', async () => {
    const close = await show('2026-11-13');
    expect(mock.title).toBe('Lunsj');
    expect(mock.items.map((i) => i.label.replace(/\u00A0/g, ' '))).toEqual(['Som i går · 38 g', 'Suppe · 9 g', 'Kyllingsalat · 38 g', 'Laks · 40 g']);
    await act(async () => mock.items[0].onPress());
    expect(names('2026-11-13')).toEqual(['lunsj Kyllingsalat']);
    // Måltidet er ikke tomt lenger, så «Som i går» er borte.
    expect(mock.items[0].label).not.toMatch('Som i går');
    await act(async () => mock.undo!.run());
    expect(names('2026-11-13')).toEqual([]);
    await act(async () => mock.items[1].onPress());
    expect(names('2026-11-13')).toEqual(['lunsj Suppe']);
    await close();
  });

  it('en eldre dag som er åpnet med «Rett», får «Som dagen før», og en låst dag får ingen meny', async () => {
    let close = await show('2026-11-11');
    expect(mock.items.some((i) => i.label.startsWith('Som'))).toBe(false); // lunsjen er logget
    await close();
    close = await show('2026-11-10', false);
    expect(mock.items).toEqual([]);
    await close();
    useFood.getState().addEntry('2026-11-07', food('Pasta'));
    close = await show('2026-11-08');
    expect(mock.items[0].label).toMatch(/^Som dagen før/);
    await close();
  });
});
