import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockKv = new Map<string, string>();
let mockFull = false;
jest.mock('../kvStorage', () => ({
  kvStorage: {
    getItem: (k: string) => mockKv.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (mockFull) throw new Error('full');
      mockKv.set(k, v);
    },
    removeItem: (k: string) => void mockKv.delete(k),
  },
}));

/* eslint-disable import/first */
import { createBackup } from '../backup';
import { bringBack, clearOldCopy, copyDate, KEEP_DAYS, replaceKeepingCopy } from '../beforeImport';
import { EMPTY_FOOD } from '../food';
import { getFood, replaceFood } from '../foodStore';
import { EMPTY_MONEY } from '../money';
import { getMoney, replaceMoney } from '../moneyStore';
import { addPurchase, importPurchase } from '../moneyState';
import { addGoal, loadData } from '../state';
import { getData, replaceData } from '../store';
/* eslint-enable import/first */

const NOW = new Date('2026-11-04T12:00:00Z');
const later = (days: number) => new Date(NOW.getTime() + days * 86_400_000);
const mine = addGoal(loadData(undefined), '2026-11-04', 'Mitt mål', 'g1');
const kiwi = { amount: 4900, merchant: 'Kiwi', day: '2026-11-04', time: '10:00', parts: [], skipped: false, note: '' };
const money = addPurchase({ ...EMPTY_MONEY, currency: 'NOK' }, kiwi, 'p1');
const file = createBackup(addGoal(loadData(undefined), '2026-10-01', 'Fra filen', 'g2'), { ...EMPTY_MONEY, currency: 'NOK' }, EMPTY_FOOD, NOW);

beforeEach(() => {
  mockFull = false;
  mockKv.clear();
  replaceData(mine);
  replaceMoney(money);
  replaceFood(EMPTY_FOOD);
});

describe('det som lå der før en import', () => {
  it('kommer tilbake helt likt', () => {
    const before = [getData(), getMoney(), getFood()];
    expect(replaceKeepingCopy(file, NOW)).toBe(true);
    expect(getData().goals).toEqual(file.data.goals);
    expect(getMoney().purchases).toEqual([]);
    expect(bringBack(later(1))).toBe(true);
    expect([getData(), getMoney(), getFood()]).toEqual(before);
  });

  it('bytter om, så det som kom etter importen, heller ikke går tapt', () => {
    replaceKeepingCopy(file, NOW);
    replaceMoney(importPurchase(getMoney(), { id: 'ap1', amountText: '12,50', merchant: 'Ruter', at: NOW }));
    bringBack(later(1));
    expect(getMoney().purchases.map((p) => p.id)).toEqual(['p1']);
    bringBack(later(2));
    expect(getMoney().purchases).toHaveLength(1);
    expect(getMoney().purchases[0].merchant).toBe('Ruter');
  });

  it('endrer ingenting når kopien ikke kan lagres eller leses', () => {
    mockFull = true;
    expect(replaceKeepingCopy(file, NOW)).toBe(false);
    expect(getData().goals).toEqual(mine.goals);
    mockFull = false;
    expect(bringBack(NOW)).toBe(false);
    replaceKeepingCopy(file, NOW);
    mockKv.set('vane-for-import', '{');
    expect(bringBack(NOW)).toBe(false);
    expect(getData().goals).toEqual(file.data.goals);
  });

  it('ligger i 30 dager', () => {
    expect(copyDate(NOW)).toBeNull();
    replaceKeepingCopy(file, NOW);
    clearOldCopy(later(KEEP_DAYS));
    expect(copyDate(later(KEEP_DAYS))).toEqual(NOW);
    expect(copyDate(later(KEEP_DAYS + 1))).toBeNull();
    clearOldCopy(later(KEEP_DAYS + 1));
    expect([...mockKv.keys()].filter((k) => k.startsWith('vane-for-import'))).toEqual([]);
  });
});
