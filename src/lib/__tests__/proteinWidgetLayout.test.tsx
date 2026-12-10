import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { ProteinWidgetProps } from '@/widgets/types';

import { EMPTY_FOOD } from '../food';
import * as F from '../foodState';
import { applyProteinTaps, buildProteinProps } from '../proteinWidget';
import type { Food, FoodData } from '../types';

// Layouten i `ProteinWidget.tsx` kjøres her slik widgeten gjør det. Babel gjør funksjonen med
// `'widget'` om til tekst, og widget-runtimen (`expo-widgets/bundle/index.ts`) kjører teksten med
// komponentene, modifikatorene og `_jsx` som globale navn. Det gjør testen også, så bruker layouten
// noe den ikke har tilgang til på telefonen, feiler testen. Et trykk regnes ut som i runtimen:
// layouten tegnes på nytt, knappen med `target` finnes, og svaret slås sammen med tilstanden.

jest.mock('expo-widgets', () => ({
  createWidget: (name: string, layout: unknown, defaults: unknown) => ({ name, layout, defaults }),
}));

const COMPONENTS = ['Button', 'HStack', 'Image', 'Link', 'ProgressView', 'Spacer', 'Text', 'VStack'];
const MODIFIERS = [
  'accessibilityLabel',
  'background',
  'buttonStyle',
  'clipShape',
  'containerBackground',
  'font',
  'foregroundStyle',
  'frame',
  'kerning',
  'lineLimit',
  'monospacedDigit',
  'padding',
  'tint',
  'widgetURL',
];

type Element = { type: string; key: string | null; props: { children?: unknown; modifiers?: { name: string; args: unknown[] }[]; [k: string]: unknown } };
type Layout = (props: ProteinWidgetProps, env: { colorScheme: string; widgetFamily: string }) => Element;

/** `jsxProd` i `expo-widgets/bundle/jsx-runtime-stub.ts`. */
function jsx(type: string, config: Record<string, unknown>, maybeKey?: string): Element {
  const { key = maybeKey, ...props } = config;
  return { type, key: key === undefined ? null : String(key), props };
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const widget = require('@/widgets/ProteinWidget').default as { name: string; layout: string; defaults: ProteinWidgetProps };
const globals: Record<string, unknown> = {
  _jsx: jsx,
  _jsxs: jsx,
  ...Object.fromEntries(COMPONENTS.map((c) => [c, c])),
  ...Object.fromEntries(MODIFIERS.map((name) => [name, (...args: unknown[]) => ({ name, args })])),
};
const layout = new Function(...Object.keys(globals), `return (${widget.layout});`)(...Object.values(globals)) as Layout;

const SKYR: Food = { id: 'skyr', name: 'Skyr', portion: { label: 'beger', grams: 160, protein: 176, kcal: 99 }, per100: { protein: 110, kcal: 62 }, mvtId: null };
const TWO_CUPS = { kind: 'portion' as const, count: 2, label: 'beger', grams: 160 };
const ON = { modules: { money: true, journal: false, health: false, recurring: false, food: true, sett: false } };
const TODAY = '2026-10-17';

function eaten(): FoodData {
  let d: FoodData = { ...EMPTY_FOOD, foods: [SKYR], goals: [{ from: '2026-10-01', grams: 120 }] };
  d = F.addEntry(d, '2026-10-15', { time: '07:30', mealId: 'frokost', name: 'Skyr', protein: 352, kcal: 198, ref: { kind: 'food', id: 'skyr' }, amount: TWO_CUPS }, 'e1');
  d = F.addEntry(d, '2026-10-16', { time: '07:40', mealId: 'frokost', name: 'Skyr', protein: 352, kcal: 198, ref: { kind: 'food', id: 'skyr' }, amount: TWO_CUPS }, 'e2');
  d = F.addEntry(d, '2026-10-16', { time: '07:45', mealId: 'frokost', name: 'Egg', protein: 120, kcal: 150, ref: null, amount: null }, 'e3');
  // Til middag har man bare spist kylling én gang.
  d = F.addEntry(d, '2026-10-16', { time: '17:00', mealId: 'middag', name: 'Kylling', protein: 310, kcal: 165, ref: null, amount: null }, 'e4');
  // Allerede i dag: 23 g.
  return F.addEntry(d, TODAY, { time: '07:00', mealId: 'frokost', name: 'Kaffe med melk', protein: 230, kcal: 60, ref: null, amount: null }, 'e5');
}

/** Knappens `target`: dagen widgeten viser, måltidet og forslaget. */
const target = (rest: string, day = TODAY) => `protein:${day}:${rest}`;

/** Klokka på telefonen (lørdag 17. oktober 2026). */
function at(hour: number, minute = 0, day = 17) {
  jest.setSystemTime(new Date(2026, 9, day, hour, minute));
}

function all(node: unknown): Element[] {
  if (Array.isArray(node)) return node.flatMap(all);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const el = node as Element;
  return [el, ...all(el.props.children)];
}

function render(props: ProteinWidgetProps, family = 'systemSmall') {
  const root = layout(props, { colorScheme: 'light', widgetFamily: family });
  const nodes = all(root);
  const texts = nodes.filter((n) => n.type === 'Text').map((n) => String(n.props.children));
  const buttons = nodes.filter((n) => n.type === 'Button');
  const links = nodes.filter((n) => n.type === 'Link').map((n) => String(n.props.destination));
  const labelOf = (n: Element) => n.props.modifiers?.find((m) => m.name === 'accessibilityLabel')?.args[0];
  const url = root.props.modifiers?.find((m) => m.name === 'widgetURL')?.args[0];
  return {
    texts,
    links,
    url,
    targets: buttons.map((b) => String(b.props.target)),
    labels: [...buttons, ...nodes.filter((n) => n.type === 'Image')].map(labelOf).filter(Boolean),
    progress: nodes.find((n) => n.type === 'ProgressView')?.props.value,
    /** Lenkeknappene: hva som står først, og bakgrunnen. */
    linkLook: nodes
      .filter((n) => n.type === 'Link')
      .map((l) => {
        const row = l.props.children as Element;
        return { first: all(row.props.children)[0]?.type, background: row.props.modifiers?.find((m) => m.name === 'background')?.args[0] };
      }),
    /**
     * Det widgeten gjør ved et trykk: regner ut layouten på nytt (med klokka nå) og slår sammen svaret
     * med tilstanden. Finnes ikke knappen lenger, skjer ingenting.
     */
    press(id: string): ProteinWidgetProps {
      const again = all(layout(props, { colorScheme: 'light', widgetFamily: family }));
      const button = again.find((n) => n.type === 'Button' && n.props.target === id);
      if (!button) return props;
      return { ...props, ...(button.props.onPress as () => Partial<ProteinWidgetProps>)() };
    },
  };
}

function storable(value: unknown, path = 'props'): string[] {
  if (value === null || value === undefined) return [path];
  if (typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => storable(v, `${path}.${k}`));
  return [];
}

beforeEach(() => {
  jest.useFakeTimers();
  at(8, 30);
});
afterEach(() => {
  jest.useRealTimers();
});

describe('protein-widgeten på hjemskjermen', () => {
  it('liten: summen mot målet, og det første forslaget til frokost med mengden', () => {
    const w = render(buildProteinProps(eaten(), ON, TODAY));
    expect(widget.name).toBe('ProteinWidget');
    expect(w.texts).toEqual(['PROTEIN', '23', '/ 120 g', 'Skyr', '+35 g']);
    expect(w.targets).toEqual([target('frokost:food:skyr:0')]);
    expect(w.labels).toEqual(['Legg inn Skyr']);
    expect(w.progress).toBeCloseTo(23 / 120);
    expect(w.url).toBe('vane://food');
  });

  it('mellomstor: to forslag med mengden, og hvilket måltid de er til', () => {
    const w = render(buildProteinProps(eaten(), ON, TODAY), 'systemMedium');
    // Kaffen er lagt inn i dag, og har hake. Den og egget er spist like ofte; den siste kommer først.
    expect(w.texts).toEqual(['PROTEIN', '23', '/ 120 g', 'Forslag til frokost', 'Skyr', '2 beger · +35 g', 'Kaffe med melk', 'Lagt inn']);
    expect(w.labels).toEqual(['Legg inn Skyr', 'Ta bort Kaffe med melk']);
    expect(w.targets).toHaveLength(2);
  });

  it('et trykk legger inn og gir hake, og summen følger med; et trykk til tar det bort', () => {
    const food = eaten();
    const props = buildProteinProps(food, ON, TODAY);
    const tapped = render(props).press(target('frokost:food:skyr:0'));
    const w = render(tapped);
    expect(w.texts).toEqual(['PROTEIN', '58', '/ 120 g', 'Skyr', 'Lagt inn']);
    expect(w.labels).toEqual(['Ta bort Skyr']);
    expect(storable(tapped)).toEqual([]);
    expect(tapped.meals[0].items[0]).toMatchObject({ key: 'food:skyr', added: true, at: '08:30' });

    // Appen leser trykket kl. 21: skyr er lagt inn i dag, med mengden fra sist og klokka for trykket.
    at(21, 0);
    let n = 0;
    const read = applyProteinTaps(food, [tapped], TODAY, new Date(), () => `w${++n}`);
    expect(read.entries[TODAY].at(-1)).toMatchObject({ name: 'Skyr', mealId: 'frokost', time: '08:30', protein: 352, amount: TWO_CUPS });
    at(8, 30);

    // Trykk igjen før appen har lest det: tilbake til start, og appen ser ingen endring.
    const undone = render(tapped).press(target('frokost:food:skyr:1'));
    expect(render(undone).texts).toEqual(['PROTEIN', '23', '/ 120 g', 'Skyr', '+35 g']);
    expect(applyProteinTaps(food, [undone], TODAY, new Date(), () => 'x')).toBe(food);
  });

  it('å ta bort noe som er lagt inn med en annen mengde, trekker fra føringen, ikke forslaget', () => {
    // Tre beger til frokost i appen, så ett beger til lunsj: forslaget er nå ett beger.
    let food = F.addEntry(eaten(), TODAY, { time: '07:50', mealId: 'frokost', name: 'Skyr', protein: 528, kcal: 297, ref: { kind: 'food', id: 'skyr' }, amount: { ...TWO_CUPS, count: 3 } }, 'f');
    food = F.addEntry(food, TODAY, { time: '08:10', mealId: 'lunsj', name: 'Skyr', protein: 176, kcal: 99, ref: { kind: 'food', id: 'skyr' }, amount: { ...TWO_CUPS, count: 1 } }, 'l');
    const props = buildProteinProps(food, ON, TODAY);
    const w = render(props);
    expect(w.labels).toEqual(['Ta bort Skyr']);
    const removed = w.press(target('frokost:food:skyr:1'));
    expect(render(removed).texts[1]).toBe(String(Math.round((props.protein - 528) / 10)));
    // Og appen tar bort de tre begrene.
    expect(applyProteinTaps(food, [removed], TODAY, new Date(), () => 'x').entries[TODAY].map((e) => e.id)).toEqual(['e5', 'l']);
  });

  it('et trykk på en knapp fra i går (iOS har ikke tegnet på nytt etter midnatt) gjør ingenting', () => {
    // Lørdag kl. 23:50: skyr er lagt inn til mellommåltid i widgeten.
    at(23, 50);
    const evening = render(buildProteinProps(eaten(), ON, TODAY)).press(target('mellom:food:skyr:0'));
    const shown = render(evening);
    expect(shown.labels).toEqual(['Ta bort Skyr']);
    // Søndag kl. 00:10 trykker man på haken man ser: knappen er fra i går, så ingenting endres, og
    // skyr legges ikke inn søndag.
    at(0, 10, 18);
    expect(shown.press(shown.targets[0])).toEqual(evening);
    // Tegnet på nytt er det søndag, og et trykk der gjelder søndag.
    const sunday = render(evening).press(target('mellom:food:skyr:0', '2026-10-18'));
    expect(sunday).toMatchObject({ day: '2026-10-18', prev: { day: TODAY } });
  });

  it('et trykk på en pluss iOS ikke har tegnet på nytt etter at appen la inn det samme, tar det ikke bort', () => {
    const food = eaten();
    const old = render(buildProteinProps(food, ON, TODAY));
    expect(old.labels).toEqual(['Legg inn Skyr']);
    // Skyr legges inn i appen, og appen sender. Widgeten viser ennå plussen når man trykker.
    const logged = F.addEntry(food, TODAY, { time: '08:20', mealId: 'frokost', name: 'Skyr', protein: 352, kcal: 198, ref: { kind: 'food', id: 'skyr' }, amount: TWO_CUPS }, 's');
    const sent = buildProteinProps(logged, ON, TODAY);
    expect(render(sent).press(old.targets[0])).toEqual(sent);
  });

  it('målet nådd: hake ved overskriften og full linje, uten feiring', () => {
    const food = { ...eaten(), goals: [{ from: '2026-10-01', grams: 20 }] };
    const w = render(buildProteinProps(food, ON, TODAY));
    expect(w.labels).toContain('Målet er nådd');
    expect(w.progress).toBe(1);
  });

  it('uten mål: bare gram i dag, uten linje', () => {
    const w = render(buildProteinProps({ ...eaten(), goals: [] }, ON, TODAY));
    expect(w.texts.slice(0, 3)).toEqual(['PROTEIN', '23 g', 'i dag']);
    expect(w.progress).toBeUndefined();
  });

  it('måltidet følger klokka, som i appen', () => {
    const props = buildProteinProps(eaten(), ON, TODAY);
    at(17, 15);
    expect(render(props).targets).toEqual([target('middag:quick:kylling:310:165:0')]);
    // Mellom frokost og lunsj, og etter kveldsmat: mellommåltid, med det man spiser oftest ellers.
    at(10, 30);
    expect(render(props).targets).toEqual([target('mellom:food:skyr:0')]);
    at(23, 10);
    expect(render(props, 'systemMedium').texts).toContain('Forslag til mellommåltid');
    // Uten mellommåltid: måltidet som sist startet.
    const noSnack = buildProteinProps({ ...eaten(), meals: eaten().meals.map((m) => (m.id === 'mellom' ? { ...m, hidden: true } : m)) }, ON, TODAY);
    expect(render(noSnack, 'systemMedium').texts).toContain('Forslag til kveldsmat');
    // Før første måltid: det første.
    at(5, 0);
    expect(render(noSnack, 'systemMedium').texts).toContain('Forslag til frokost');
  });

  it('uten forslag åpner knappen loggearket på måltidet; ett forslag gir «Noe annet» ved siden av', () => {
    // Ingenting logget ennå.
    at(12, 0);
    const lunch = render(buildProteinProps(EMPTY_FOOD, ON, TODAY));
    expect(lunch.targets).toEqual([]);
    expect(lunch.links).toEqual(['vane://food-log?meal=lunsj']);
    expect(lunch.texts).toEqual(['PROTEIN', '0 g', 'i dag', 'Legg inn lunsj']);
    // Pluss først og fersken, som en lenke og ikke et forslag. Den mellomstore lover ingen forslag.
    expect(lunch.linkLook).toEqual([{ first: 'Image', background: '#F5E4D8' }]);
    expect(render(buildProteinProps(EMPTY_FOOD, ON, TODAY), 'systemMedium').texts).toEqual(['PROTEIN', '0 g', 'i dag', 'Legg inn lunsj']);
    // Bare kylling én gang.
    const once = F.addEntry(EMPTY_FOOD, '2026-10-16', { time: '17:00', mealId: 'middag', name: 'Kylling', protein: 310, kcal: 165, ref: null, amount: null }, 'k');
    at(17, 15);
    const dinner = render(buildProteinProps(once, ON, TODAY), 'systemMedium');
    expect(dinner.targets).toHaveLength(1);
    expect(dinner.links).toEqual(['vane://food-log?meal=middag']);
    expect(dinner.texts.at(-1)).toBe('Noe annet');
    // «Noe annet» er grå, så forslaget ved siden av er det som synes.
    expect(dinner.linkLook).toEqual([{ first: 'Image', background: '#F2F2EE' }]);
  });

  it('Mat slått av: sier det, uten knapper', () => {
    const w = render(buildProteinProps(eaten(), { modules: { ...ON.modules, food: false } }, TODAY), 'systemMedium');
    expect(w.texts).toEqual(['PROTEIN', 'Mat er slått av i Vane']);
    expect(w.targets).toEqual([]);
    expect(w.url).toBe('vane://');
  });

  it('før appen har sendt noe (rett etter at den er lagt til): 0 g og en knapp som åpner Mat', () => {
    const w = render(widget.defaults);
    expect(w.texts).toEqual(['PROTEIN', '0 g', 'i dag', 'Legg inn mat']);
    expect(w.links).toEqual(['vane://food']);
  });

  it('appen ikke åpnet siden i går: dagen begynner i widgeten, og trykket blir dagens', () => {
    // Appen sendte i går, med skyr lagt inn og 58 g.
    const food = F.addEntry(eaten(), '2026-10-16', { time: '08:00', mealId: 'frokost', name: 'Skyr', protein: 352, kcal: 198, ref: { kind: 'food', id: 'skyr' }, amount: TWO_CUPS }, 'y');
    const yesterday = buildProteinProps(food, ON, '2026-10-16');
    at(8, 30, 18);
    const w = render(yesterday);
    expect(w.texts).toEqual(['PROTEIN', '0', '/ 120 g', 'Skyr', '+35 g']);
    const tapped = w.press(target('frokost:food:skyr:0', '2026-10-18'));
    expect(tapped.day).toBe('2026-10-18');
    expect(render(tapped).texts).toEqual(['PROTEIN', '35', '/ 120 g', 'Skyr', 'Lagt inn']);
    expect(storable(tapped)).toEqual([]);
    // Appen leser det som i dag, ikke i går.
    const read = applyProteinTaps(food, [tapped], '2026-10-18', new Date(), () => 'w1');
    expect(read.entries['2026-10-18']).toEqual([expect.objectContaining({ id: 'w1', name: 'Skyr', time: '08:30' })]);
    expect(read.entries['2026-10-16']).toEqual(food.entries['2026-10-16']);
  });

  it('trykk fra i går kveld som appen ikke har lest, blir ikke borte når dagen begynner i widgeten', () => {
    const food = eaten();
    // Lørdag kl. 21: skyr til kveldsmat i widgeten. Appen åpnes ikke.
    at(21, 0);
    const evening = render(buildProteinProps(food, ON, TODAY)).press(target('kveldsmat:food:skyr:0'));
    // Søndag morgen: dagen begynner i widgeten, og skyr til frokost.
    at(8, 30, 18);
    const morning = render(evening).press(target('frokost:food:skyr:0', '2026-10-18'));
    expect(morning.prev?.day).toBe(TODAY);
    expect(storable(morning)).toEqual([]);
    // Et trykk til samme dag tar vare på det fra i går.
    const later = render(morning).press(target('frokost:food:skyr:1', '2026-10-18'));
    expect(later.prev).toEqual(morning.prev);
    // Appen åpnes søndag: begge er lagt inn, på hver sin dag.
    let n = 0;
    const read = applyProteinTaps(food, [morning], '2026-10-18', new Date(), () => `w${++n}`);
    expect(read.entries[TODAY].at(-1)).toMatchObject({ mealId: 'kveldsmat', name: 'Skyr', time: '21:00' });
    expect(read.entries['2026-10-18']).toEqual([expect.objectContaining({ mealId: 'frokost', name: 'Skyr', time: '08:30' })]);
  });

  it('en dag fram i tid (klokka stilt tilbake) tar ikke imot trykk', () => {
    const tomorrow = buildProteinProps(eaten(), ON, '2026-10-18');
    const w = render(tomorrow);
    // Knappen finnes, men trykket gjør ingenting.
    expect(w.targets).toEqual([target('frokost:food:skyr:0', '2026-10-18')]);
    expect(w.press(target('frokost:food:skyr:0', '2026-10-18'))).toEqual(tomorrow);
  });
});
