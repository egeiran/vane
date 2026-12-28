import { afterEach, describe, expect, it } from '@jest/globals';

import { setLang } from '@/i18n';

import { applyPast, canMark, fitPast, monthRows, NO_PAST, pastCounts, pastOf, pastSummary, tapPast, type Past } from '../backfill';
import { addDays } from '../dates';
import { fractionOn } from '../habits';
import { addHabit, loadData, setValue } from '../state';
import type { HabitInput } from '../types';

afterEach(() => setLang('nb'));

const TODAY = '2026-11-04'; // onsdag
const walk: HabitInput = { name: 'Gå en tur', color: 'salvie', type: 'check', target: 1, unit: '', schedule: { kind: 'daily' }, reminder: null };
const water: HabitInput = { ...walk, name: 'Drikke vann', type: 'count', target: 3, unit: 'glass' };
const monWedFri: HabitInput = { ...walk, schedule: { kind: 'days', days: [true, false, true, false, true, false, false] } };

const tapAll = (h: HabitInput, ...days: string[]): Past => days.reduce((p, d) => tapPast(p, h, d, TODAY), NO_PAST);

describe('merke dager', () => {
  it('huker av og på for ja/nei og for ganger i uka', () => {
    for (const h of [walk, { ...walk, schedule: { kind: 'weekly', times: 3 } } as HabitInput]) {
      const once = tapAll(h, '2026-10-05');
      expect(once.days).toEqual({ '2026-10-05': 1 });
      expect(tapPast(once, h, '2026-10-05', TODAY).days).toEqual({});
    }
  });

  it('legger til én om gangen for antall, og tømmer etter målet', () => {
    let past = NO_PAST;
    const seen = [1, 2, 3, 4].map(() => (past = tapPast(past, water, '2026-11-01', TODAY)).days['2026-11-01']);
    expect(seen).toEqual([1, 2, 3, undefined]);
  });

  it('tar ikke dager som kommer, eller ukedager vanen ikke gjelder', () => {
    expect(canMark(walk, TODAY, TODAY)).toBe(true);
    expect(tapAll(walk, addDays(TODAY, 1)).days).toEqual({});
    expect(tapAll(monWedFri, '2026-11-03', '2026-11-02').days).toEqual({ '2026-11-02': 1 });
  });

  it('regner merkene om når målet, typen eller dagene endres i skjemaet', () => {
    const past = tapAll(water, '2026-11-01', '2026-11-01', '2026-11-01', '2026-11-02');
    expect(fitPast(past, { ...water, target: 8 }, TODAY)).toEqual({ target: 8, days: { '2026-11-01': 8, '2026-11-02': 1 } });
    expect(fitPast(past, walk, TODAY)).toEqual({ target: 1, days: { '2026-11-01': 1, '2026-11-02': 1 } });
    expect(fitPast(past, monWedFri, TODAY).days).toEqual({ '2026-11-02': 1 });
    expect(fitPast(tapAll(walk, '2026-11-01'), water, TODAY).days).toEqual({ '2026-11-01': 3 });
  });
});

describe('legge merkene på en ny vane', () => {
  const base = setValue(addHabit(loadData(undefined), walk, '2026-10-20', 'gammel'), 'gammel', '2026-10-21', 1);

  it('regner vanen fra den første merkede dagen, og lar de andre vanene være', () => {
    const data = applyPast(addHabit(base, water, TODAY, 'ny'), 'ny', tapAll(water, '2026-10-05', '2026-10-21', '2026-10-21', '2026-10-21'), TODAY);
    const habit = data.habits[1];
    expect(habit).toMatchObject({ id: 'ny', createdAt: '2026-10-05' });
    expect(data.habits[0]).toBe(base.habits[0]);
    expect(data.logs).toEqual({ '2026-10-05': { ny: 1 }, '2026-10-21': { gammel: 1, ny: 3 } });
    // Før den første dagen gjaldt den ikke. En dag uten merke etterpå er ikke gjort.
    expect(fractionOn(data, habit, '2026-10-04')).toBeNull();
    expect(fractionOn(data, habit, '2026-10-06')).toBe(0);
    expect(fractionOn(data, habit, '2026-10-21')).toBe(1);
  });

  it('starter i dag uten merker', () => {
    const added = addHabit(base, walk, TODAY, 'ny');
    expect(applyPast(added, 'ny', NO_PAST, TODAY)).toEqual(added);
  });

  it('kan legges på igjen når oppstarten åpnes på nytt', () => {
    const added = addHabit(base, water, TODAY, 'ny');
    const once = applyPast(added, 'ny', tapAll(water, '2026-10-05', '2026-10-06'), TODAY);
    const known = pastOf(once, { ...water, id: 'ny' });
    expect(applyPast(once, 'ny', known, TODAY)).toEqual(once);
    expect(applyPast(once, 'ny', NO_PAST, TODAY)).toEqual(added);
  });

  it('er med i sikkerhetskopien', () => {
    const data = applyPast(addHabit(base, walk, TODAY, 'ny'), 'ny', tapAll(walk, '2025-12-24'), TODAY);
    expect(loadData(JSON.parse(JSON.stringify(data)))).toEqual(data);
  });
});

describe('tekstene', () => {
  const past = tapAll(walk, '2026-10-05', '2026-10-06', TODAY);

  it('sier hvor mange ganger og fra når', () => {
    expect(pastSummary(past, TODAY)).toBe('3 ganger siden 5. okt');
    expect(pastCounts(past, TODAY)).toBe('Regnes fra 5. okt · 3 ganger');
    expect(pastSummary(tapAll(walk, '2025-12-24'), TODAY)).toBe('1 gang siden 24. desember 2025');
    expect(pastSummary(NO_PAST, TODAY)).toBeNull();
    expect(pastCounts(NO_PAST, TODAY)).toBeNull();
    setLang('en');
    expect(pastCounts(past, TODAY)).toBe('Counts from Oct 5 · 3 times');
  });
});

describe('månedene i kalenderen', () => {
  it('har hele måneden, i ukas rekkefølge', () => {
    const rows = monthRows('2026-11', 'mon'); // 1. november er en søndag
    expect(rows).toHaveLength(6);
    expect(rows[0]).toEqual([null, null, null, null, null, null, '2026-11-01']);
    expect(rows.flat().filter(Boolean)).toHaveLength(30);
    expect(monthRows('2026-11', 'sun')[0][0]).toBe('2026-11-01');
    expect(monthRows('2026-02', 'sun')).toHaveLength(4);
  });
});
