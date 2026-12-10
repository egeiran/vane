import { afterEach, describe, expect, it } from '@jest/globals';

import { setLang } from '@/i18n';
import type { ProteinWidgetProps } from '@/widgets/types';

import { EMPTY_FOOD, suggestionKey, suggestions } from '../food';
import { suggestionEntry } from '../foodItems';
import * as F from '../foodState';
import { applyProteinTaps, buildProteinProps } from '../proteinWidget';
import type { Food, FoodData } from '../types';

const SKYR: Food = { id: 'skyr', name: 'Skyr', portion: { label: 'beger', grams: 160, protein: 176, kcal: 99 }, per100: { protein: 110, kcal: 62 }, mvtId: null };
const TWO_CUPS = { kind: 'portion' as const, count: 2, label: 'beger', grams: 160 };
const ON = { modules: { money: true, journal: false, health: false, recurring: false, food: true, sett: false } };
const OFF = { modules: { ...ON.modules, food: false } };

// Lørdag 17. oktober 2026 kl. 08:30, frokost.
const TODAY = '2026-10-17';
const NOW = new Date(2026, 9, 17, 8, 30);

/** Skyr to ganger og egg én gang til frokost de siste dagene, og et mål på 120 g. */
function eaten(): FoodData {
  let d: FoodData = { ...EMPTY_FOOD, foods: [SKYR], goals: [{ from: '2026-10-01', grams: 120 }] };
  d = F.addEntry(d, '2026-10-15', { time: '07:30', mealId: 'frokost', name: 'Skyr', protein: 352, kcal: 198, ref: { kind: 'food', id: 'skyr' }, amount: TWO_CUPS }, 'e1');
  d = F.addEntry(d, '2026-10-16', { time: '07:40', mealId: 'frokost', name: 'Skyr', protein: 352, kcal: 198, ref: { kind: 'food', id: 'skyr' }, amount: TWO_CUPS }, 'e2');
  d = F.addEntry(d, '2026-10-16', { time: '07:45', mealId: 'frokost', name: 'Egg', protein: 120, kcal: 150, ref: null, amount: null }, 'e3');
  return d;
}

/** Det widgeten lagrer etter et trykk på et forslag (`added` snudd, `sent` som appen sendte). */
function tap(props: ProteinWidgetProps, mealId: string, key: string): ProteinWidgetProps {
  return {
    ...props,
    meals: props.meals.map((m) => (m.id === mealId ? { ...m, items: m.items.map((i) => (i.key === key ? { ...i, added: !i.added } : i)) } : m)),
  };
}

const ids = () => {
  let n = 0;
  return () => `w${++n}`;
};

/** Widget-lagringen kan ikke lagre null eller undefined. */
function storable(value: unknown, path = 'props'): string[] {
  if (value === null || value === undefined) return [path];
  if (typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => storable(v, `${path}.${k}`));
  return [];
}

afterEach(() => setLang('nb'));

describe('det protein-widgeten får fra appen', () => {
  it('summen, målet og det man pleier å spise i hvert måltid, med mengden fra sist', () => {
    const props = buildProteinProps(eaten(), ON, TODAY);
    expect(props).toMatchObject({ day: TODAY, enabled: true, goal: 120, protein: 0 });
    expect(props.meals.map((m) => m.id)).toEqual(['frokost', 'lunsj', 'middag', 'kveldsmat', 'mellom']);
    const breakfast = props.meals[0];
    expect(breakfast).toMatchObject({ name: 'Frokost', start: 6 * 60, end: 10 * 60, add: 'Legg inn frokost', line: 'Forslag til frokost' });
    // Oftest først, og to forslag.
    expect(breakfast.items).toEqual([
      { key: 'food:skyr', name: 'Skyr', amount: '2 beger', protein: 352, added: false, sent: false, loggedId: '', loggedProtein: 0 },
      { key: suggestionKey({ ref: null, name: 'Egg', protein: 120, kcal: 150 }), name: 'Egg', amount: '', protein: 120, added: false, sent: false, loggedId: '', loggedProtein: 0 },
    ]);
    // Mellommåltid har ikke tidsrom.
    expect(props.meals[4]).toMatchObject({ start: -1, end: -1 });
    expect(storable(props)).toEqual([]);
  });

  it('et forslag som alt er lagt inn i dag i måltidet, har hake, og summen er med', () => {
    const d = F.addEntry(eaten(), TODAY, { time: '08:00', mealId: 'frokost', name: 'Skyr', protein: 352, kcal: 198, ref: { kind: 'food', id: 'skyr' }, amount: TWO_CUPS }, 'e4');
    const props = buildProteinProps(d, ON, TODAY);
    expect(props.protein).toBe(352);
    expect(props.meals[0].items[0]).toMatchObject({ key: 'food:skyr', added: true, sent: true, loggedId: 'e4', loggedProtein: 352 });
    expect(props.meals[0].items[1]).toMatchObject({ added: false, sent: false, loggedProtein: 0 });
  });

  it('et forslag som er lagt inn med en annen mengde, sender proteinet i føringen et trykk tar bort', () => {
    // Tre beger skyr til frokost i appen i dag, og ett beger til lunsj etterpå: forslaget er ett beger.
    let d = F.addEntry(eaten(), TODAY, { time: '07:50', mealId: 'frokost', name: 'Skyr', protein: 528, kcal: 297, ref: { kind: 'food', id: 'skyr' }, amount: { ...TWO_CUPS, count: 3 } }, 'f');
    d = F.addEntry(d, TODAY, { time: '08:10', mealId: 'lunsj', name: 'Skyr', protein: 176, kcal: 99, ref: { kind: 'food', id: 'skyr' }, amount: { ...TWO_CUPS, count: 1 } }, 'l');
    const skyr = buildProteinProps(d, ON, TODAY).meals[0].items.find((i) => i.key === 'food:skyr');
    expect(skyr).toMatchObject({ added: true, loggedProtein: 528 });
    expect(skyr?.protein).not.toBe(528);
  });

  it('uten mål er målet 0; skjulte måltider er ikke med', () => {
    const d = { ...eaten(), goals: [], meals: eaten().meals.map((m) => (m.id === 'kveldsmat' ? { ...m, hidden: true } : m)) };
    const props = buildProteinProps(d, ON, TODAY);
    expect(props.goal).toBe(0);
    expect(props.meals.map((m) => m.id)).not.toContain('kveldsmat');
  });

  it('Mat slått av: ingen måltider, og widgeten sier det', () => {
    const props = buildProteinProps(eaten(), OFF, TODAY);
    expect(props).toMatchObject({ enabled: false, meals: [] });
    expect(props.text.off).toBe('Mat er slått av i Vane');
    expect(storable(props)).toEqual([]);
  });

  it('teksten følger telefonens språk', () => {
    setLang('en');
    const props = buildProteinProps(eaten(), ON, TODAY);
    expect(props.meals[0]).toMatchObject({ name: 'Breakfast', add: 'Log breakfast', line: 'Suggestions for breakfast' });
    expect(props.text.added).toBe('Logged');
  });
});

describe('trykk i protein-widgeten', () => {
  it('et forslag med ny hake legges inn i dag, med mengden fra sist og klokka nå', () => {
    const d = eaten();
    const next = applyProteinTaps(d, [tap(buildProteinProps(d, ON, TODAY), 'frokost', 'food:skyr')], TODAY, NOW, ids());
    expect(next.entries[TODAY]).toEqual([
      { id: 'w1', time: '08:30', mealId: 'frokost', name: 'Skyr', protein: 352, kcal: 198, ref: { kind: 'food', id: 'skyr' }, amount: TWO_CUPS },
    ]);
  });

  it('føringen får klokka for trykket når widgeten har den, ikke klokka appen leser det', () => {
    const d = eaten();
    const tapped = tap(buildProteinProps(d, ON, TODAY), 'frokost', 'food:skyr');
    const at = (value: unknown) => ({ ...tapped, meals: tapped.meals.map((m) => ({ ...m, items: m.items.map((i) => ({ ...i, at: value as string })) })) });
    // Trykket kl. 07:05, appen åpnes kl. 21.
    const evening = new Date(2026, 9, 17, 21, 0);
    expect(applyProteinTaps(d, [at('07:05')], TODAY, evening, ids()).entries[TODAY][0].time).toBe('07:05');
    // Et klokkeslett som ikke kan stemme, gir klokka nå, som før.
    for (const bad of ['25:00', '7:05', '07:60', '', 705]) {
      expect(applyProteinTaps(d, [at(bad)], TODAY, evening, ids()).entries[TODAY][0].time).toBe('21:00');
    }
  });

  it('et raskt tall med navn legges inn med de samme tallene', () => {
    const d = eaten();
    const props = buildProteinProps(d, ON, TODAY);
    const egg = props.meals[0].items[1].key;
    const next = applyProteinTaps(d, [tap(props, 'frokost', egg)], TODAY, NOW, ids());
    expect(next.entries[TODAY]).toEqual([{ id: 'w1', time: '08:30', mealId: 'frokost', name: 'Egg', protein: 120, kcal: 150, ref: null, amount: null }]);
  });

  it('samme trykk leses aldri to ganger, selv om appen leser før den har sendt nytt', () => {
    const d = eaten();
    const tapped = [tap(buildProteinProps(d, ON, TODAY), 'frokost', 'food:skyr')];
    const once = applyProteinTaps(d, tapped, TODAY, NOW, ids());
    const twice = applyProteinTaps(once, tapped, TODAY, NOW, ids());
    expect(twice).toBe(once);
    expect(twice.entries[TODAY]).toHaveLength(1);
  });

  it('en hake som tas bort, fjerner det siste som er lagt inn av det i måltidet', () => {
    let d = eaten();
    d = F.addEntry(d, TODAY, { time: '07:00', mealId: 'frokost', name: 'Skyr', protein: 176, kcal: 99, ref: { kind: 'food', id: 'skyr' }, amount: { ...TWO_CUPS, count: 1 } }, 'a');
    d = F.addEntry(d, TODAY, { time: '08:00', mealId: 'frokost', name: 'Skyr', protein: 352, kcal: 198, ref: { kind: 'food', id: 'skyr' }, amount: TWO_CUPS }, 'b');
    // Skyr til lunsj er et annet måltid og blir stående.
    d = F.addEntry(d, TODAY, { time: '12:00', mealId: 'lunsj', name: 'Skyr', protein: 352, kcal: 198, ref: { kind: 'food', id: 'skyr' }, amount: TWO_CUPS }, 'c');
    const next = applyProteinTaps(d, [tap(buildProteinProps(d, ON, TODAY), 'frokost', 'food:skyr')], TODAY, NOW, ids());
    expect(next.entries[TODAY].map((e) => e.id)).toEqual(['a', 'c']);
  });

  it('samme hake tatt bort og lest to ganger, tar bare bort én (føringen widgeten viste)', () => {
    let d = eaten();
    d = F.addEntry(d, TODAY, { time: '07:00', mealId: 'frokost', name: 'Skyr', protein: 176, kcal: 99, ref: { kind: 'food', id: 'skyr' }, amount: { ...TWO_CUPS, count: 1 } }, 'a');
    d = F.addEntry(d, TODAY, { time: '08:00', mealId: 'frokost', name: 'Skyr', protein: 352, kcal: 198, ref: { kind: 'food', id: 'skyr' }, amount: TWO_CUPS }, 'b');
    // Appen leser trykket, men får ikke sendt ny tilstand (widgeten feilet), og leser det igjen senere.
    const removed = [tap(buildProteinProps(d, ON, TODAY), 'frokost', 'food:skyr')];
    const once = applyProteinTaps(d, removed, TODAY, NOW, ids());
    expect(once.entries[TODAY].map((e) => e.id)).toEqual(['a']);
    expect(applyProteinTaps(once, removed, TODAY, NOW, ids())).toBe(once);
    // En tilstand fra før id-en fantes: den siste, som før.
    const old = removed.map((p) => ({ ...p, meals: p.meals.map((m) => ({ ...m, items: m.items.map(({ loggedId: _id, ...i }) => i) })) }));
    expect(applyProteinTaps(d, old, TODAY, NOW, ids()).entries[TODAY].map((e) => e.id)).toEqual(['a']);
  });

  it('ingen trykk, eller en hake som er borte alt: dataene er de samme', () => {
    const d = eaten();
    const props = buildProteinProps(d, ON, TODAY);
    expect(applyProteinTaps(d, [props], TODAY, NOW, ids())).toBe(d);
    // Haken ble tatt bort i widgeten, men føringen er alt slettet i appen.
    const gone = { ...props, meals: props.meals.map((m) => ({ ...m, items: m.items.map((i) => ({ ...i, sent: true })) })) };
    expect(applyProteinTaps(d, [gone], TODAY, NOW, ids())).toBe(d);
  });

  it('i går kan endres, med starten på måltidet som klokkeslett; eldre dager og i morgen ikke', () => {
    const d = eaten();
    // I går var skyr lagt inn til frokost. Haken tatt bort i går kveld, og appen åpnes i dag: borte.
    const yesterday = tap(buildProteinProps(d, ON, '2026-10-16'), 'frokost', 'food:skyr');
    expect(applyProteinTaps(d, [yesterday], TODAY, NOW, ids()).entries['2026-10-16'].map((e) => e.id)).toEqual(['e3']);
    const lunch = F.addEntry(d, '2026-10-14', { time: '12:00', mealId: 'lunsj', name: 'Skyr', protein: 352, kcal: 198, ref: { kind: 'food', id: 'skyr' }, amount: TWO_CUPS }, 'l');
    const yLunch = tap(buildProteinProps(lunch, ON, '2026-10-16'), 'lunsj', 'food:skyr');
    expect(applyProteinTaps(lunch, [yLunch], TODAY, NOW, ids()).entries['2026-10-16'].at(-1)).toMatchObject({ mealId: 'lunsj', time: '11:00' });
    for (const day of ['2026-10-15', '2026-10-18']) {
      const old = tap(buildProteinProps(lunch, ON, day), 'lunsj', 'food:skyr');
      expect(applyProteinTaps(lunch, [old], TODAY, NOW, ids())).toBe(lunch);
    }
  });

  it('en matvare som er slettet etter at widgeten fikk den, legges ikke inn', () => {
    const d = eaten();
    const tapped = tap(buildProteinProps(d, ON, TODAY), 'frokost', 'food:skyr');
    const deleted = { ...d, foods: [] };
    expect(applyProteinTaps(deleted, [tapped], TODAY, NOW, ids())).toBe(deleted);
  });

  it('tåler en tilstand som mangler deler (eldre eller tom widget)', () => {
    const d = eaten();
    expect(applyProteinTaps(d, [{}, { day: TODAY }, { day: TODAY, meals: [{ id: 'frokost' } as never] }], TODAY, NOW, ids())).toBe(d);
  });
});

describe('forslagene i appen og widgeten', () => {
  it('nøkkelen er matvaren, eller navnet og tallene for et raskt tall', () => {
    expect(suggestionKey({ ref: { kind: 'food', id: 'skyr' }, name: 'Skyr', protein: 352, kcal: 198 })).toBe('food:skyr');
    expect(suggestionKey({ ref: null, name: ' Egg ', protein: 120, kcal: null })).toBe('quick:egg:120:');
    expect(suggestionKey({ ref: null, name: 'Egg', protein: 120, kcal: 150 })).not.toBe(suggestionKey({ ref: null, name: 'Egg', protein: 130, kcal: 150 }));
  });

  it('føringen et forslag gir, er den samme i loggearket og widgeten', () => {
    const d = eaten();
    const [skyr, egg] = suggestions(d, 'frokost', TODAY, 2);
    expect(suggestionEntry(d, skyr, 'frokost', '08:30')).toEqual({ time: '08:30', mealId: 'frokost', name: 'Skyr', protein: 352, kcal: 198, ref: { kind: 'food', id: 'skyr' }, amount: TWO_CUPS });
    expect(suggestionEntry(d, egg, 'lunsj', '')).toEqual({ time: '', mealId: 'lunsj', name: 'Egg', protein: 120, kcal: 150, ref: null, amount: null });
    expect(suggestionEntry({ ...d, foods: [] }, skyr, 'frokost', '08:30')).toBeNull();
  });
});
