/**
 * Toppen på I dag og Mat (`src/components/DayTop.tsx`): når man ruller, glir overskriften ut og uka
 * blir stående. `range` er hvor langt den glir. Funksjonene kjører mens man ruller, på UI-tråden.
 */

/** Så mye luft uka får til klokka når overskriften er borte. */
export const GAP = 6;

export type Rolled = {
  /** Hvor langt overskriften er skjøvet ut, fra 0 til `range`. */
  up: number;
  /** Hvor langt innholdet er rullet inn under toppen. */
  under: number;
};

/**
 * Er dagen for kort til å skyve ut hele overskriften, blir den stående, så den aldri stopper halvveis.
 */
export function rolled(y: number, folds: boolean, range: number): Rolled {
  'worklet';
  const down = Math.max(0, y);
  const up = folds ? Math.min(down, range) : 0;
  return { up, under: down - up };
}

/** Mellom to dager man blar mellom: `page` 3.5 er midt mellom side 3 og 4. En side som ikke er rullet, mangler. */
export function between(all: Record<number, Rolled>, page: number): Rolled {
  'worklet';
  const i = Math.floor(page);
  const part = page - i;
  const a = all[i] ?? { up: 0, under: 0 };
  const b = all[i + 1] ?? { up: 0, under: 0 };
  return { up: a.up + (b.up - a.up) * part, under: a.under + (b.under - a.under) * part };
}

/** Hvor rullingen skal gli når den stopper med overskriften halvveis ute. `null` når den står riktig. */
export function restAt(y: number, folds: boolean, range: number): number | null {
  'worklet';
  if (!folds || y <= 1 || y >= range - 1) return null;
  return y < range / 2 ? 0 : range;
}
