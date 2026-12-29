import { describe, expect, it } from '@jest/globals';

import app from '../../../app.json';
import { circleTop, dayOf, SPLASH_BG, spotsIn, TILE, TILES } from '../opening';

const SCREEN = { width: 390, height: 844, fontScale: 1 };

describe('spotsIn', () => {
  it('dagsirkelen følger bokstaven når teksten er større', () => {
    expect(circleTop(1)).toBe(20);
    expect(circleTop(2)).toBe(36);
    const y = (fontScale: number) => spotsIn({ x: 0, y: 120, width: 390 }, { ...SCREEN, fontScale })![0].y;
    expect(y(2) - y(1)).toBe(16);
  });

  it('legger rutene midt i dagene, fra venstre, på samme linje', () => {
    const spots = spotsIn({ x: 0, y: 120, width: 390 }, SCREEN)!;
    expect(spots).toHaveLength(9);
    expect(spots[0].x).toBeCloseTo(10 + 370 / 14);
    expect(spots[8].x).toBeCloseTo(380 - 370 / 14);
    expect(new Set(spots.map((s) => s.y))).toEqual(new Set([162]));
  });

  it('gir ingenting når uka ikke er målt eller ikke er å se', () => {
    expect(spotsIn({ x: 0, y: 0, width: 0 }, SCREEN)).toBeNull();
    expect(spotsIn({ x: 390, y: 120, width: 390 }, SCREEN)).toBeNull();
    expect(spotsIn({ x: 0, y: 900, width: 390 }, SCREEN)).toBeNull();
  });
});

it('treffer alle sju dagene, så i dag alltid får en rute', () => {
  expect([...new Set(TILES.map((_, i) => dayOf(i)))]).toEqual([0, 1, 2, 3, 4, 5, 6]);
});

// Åpningen begynner på det native startbildet. Endres det ene uten det andre, hopper logoen.
it('begynner på det samme bildet som startbildet i app.json', () => {
  const plugin = app.expo.plugins.find((p) => p[0] === 'expo-splash-screen')!;
  const splash = plugin[1] as { backgroundColor: string; imageWidth: number; dark: { backgroundColor: string } };
  expect(splash.backgroundColor).toBe(SPLASH_BG.light);
  expect(splash.dark.backgroundColor).toBe(SPLASH_BG.dark);
  expect(TILE.size).toBeCloseTo((93 * splash.imageWidth) / 512);
});
