import { describe, expect, it } from '@jest/globals';

import { between, restAt, rolled } from '../dayTop';

const RANGE = 78;

describe('rolled', () => {
  it('skyver overskriften ut først, og ruller så innholdet inn under uka', () => {
    expect(rolled(0, true, RANGE)).toEqual({ up: 0, under: 0 });
    expect(rolled(40, true, RANGE)).toEqual({ up: 40, under: 0 });
    expect(rolled(100, true, RANGE)).toEqual({ up: 78, under: 22 });
  });

  it('lar overskriften stå når dagen er for kort', () => {
    expect(rolled(30, false, RANGE)).toEqual({ up: 0, under: 30 });
  });

  it('flytter ingenting når man drar forbi toppen', () => {
    expect(rolled(-60, true, RANGE)).toEqual({ up: 0, under: 0 });
  });
});

describe('between', () => {
  const all = { 3: { up: 78, under: 120 } };

  it('henter overskriften fram igjen i takt med fingeren når man blar til en dag som ikke er rullet', () => {
    expect(between(all, 3)).toEqual({ up: 78, under: 120 });
    expect(between(all, 3.5)).toEqual({ up: 39, under: 60 });
    expect(between(all, 2.5)).toEqual({ up: 39, under: 60 });
    expect(between(all, 2)).toEqual({ up: 0, under: 0 });
  });
});

describe('restAt', () => {
  it('stopper aldri med overskriften halvveis ute', () => {
    expect(restAt(20, true, RANGE)).toBe(0);
    expect(restAt(60, true, RANGE)).toBe(RANGE);
  });

  it('lar rullingen være når den står riktig, eller når overskriften ikke flytter seg', () => {
    for (const y of [-10, 0, RANGE, 300]) expect(restAt(y, true, RANGE)).toBeNull();
    expect(restAt(30, false, RANGE)).toBeNull();
  });
});
