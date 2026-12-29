/**
 * Målene i åpningen (`src/components/Opening.tsx`): logoen slik startbildet viser den, og hvor rutene
 * lander i ukestripa. Alt er målt i bildefila, så det første bildet er likt startbildet.
 */

/** `imageWidth` for startbildet i app.json, og størrelsen på bildefila. */
const SPLASH_WIDTH = 120;
const UNIT = SPLASH_WIDTH / 512;

export const TILE = { size: 93 * UNIT, radius: 26 * UNIT, step: 120 * UNIT };

/** Bakgrunnen i startbildet, fra app.json. */
export const SPLASH_BG = { light: '#F6F6F3', dark: '#111112' };

/** Rutene i logoen, kolonne for kolonne, så ingen krysser hverandre når de legger seg på linje. */
const COLUMNS = [
  ['#6F9A68', '#A0BC9A', '#CCDBC7'],
  ['#8EB088', '#6F9A68', '#7DA476'],
  ['#6F9A68', '#6F9A68', '#6F9A68'],
];
export const TILES = COLUMNS.flatMap((colors, col) => colors.map((color, row) => ({ color, x: (col - 1) * TILE.step, y: (row - 1) * TILE.step })));

/** Ukestripa: luft på sidene, størrelsen på dagsirkelen, og høyden på bokstaven over den. */
export const STRIP = { pad: 10, circle: 44, letter: 16, gap: 4 };

/** Toppen av dagsirkelen: under bokstaven, som vokser med tekststørrelsen på telefonen. */
export const circleTop = (fontScale: number) => STRIP.letter * fontScale + STRIP.gap;

export type Spot = { x: number; y: number };

/**
 * Hvor hver rute lander: ni ruter på sju dager, fra venstre, så to av dagene får to. `box` er
 * ukestripa på skjermen. Gir `null` når stripa ikke er målt eller ikke er å se.
 */
export function spotsIn(box: { x: number; y: number; width: number }, screen: { width: number; height: number; fontScale: number }): Spot[] | null {
  const y = box.y + circleTop(screen.fontScale) + STRIP.circle / 2;
  if (!(box.width > 0) || box.x < 0 || box.x + box.width > screen.width + 1 || y <= 0 || y >= screen.height) return null;
  const col = (box.width - STRIP.pad * 2) / 7;
  return TILES.map((_, i) => ({ x: box.x + STRIP.pad + col * (dayOf(i) + 0.5), y }));
}

/** Dagen i uka (0–6 fra venstre) som rute `i` lander på. */
export function dayOf(i: number): number {
  return Math.floor((i * 7) / TILES.length);
}
