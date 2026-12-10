import { Button, HStack, Image, Link, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  background,
  buttonStyle,
  clipShape,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  kerning,
  lineLimit,
  monospacedDigit,
  padding,
  tint,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { ProteinWidgetItem, ProteinWidgetMeal, ProteinWidgetProps, ProteinWidgetText } from './types';

/**
 * «Protein» på hjemskjermen: dagens protein mot målet, og det man pleier å spise i måltidet klokka
 * sier, med mengden fra sist. Et trykk legger det inn i dag uten at appen åpnes, og et trykk til tar
 * det bort. Appen leser trykkene når den synker (`applyProteinTaps`).
 *
 * Widgeten har én tilstand og velger måltid selv hver gang den tegnes, med samme regel som
 * `suggestMeal` i appen. iOS tegner den på nytt etter et trykk, når appen synker, og når iOS ber om ny
 * tidslinje (se `ProteinWidgetProps`), så måltidet bytter litt etter måltidsskiftet. Er dagen den
 * har, gammel (appen er ikke åpnet siden), begynner den på dagen selv, så den kan brukes i flere
 * dager uten appen.
 *
 * Et trykk mens widgeten ennå viser forrige måltid eller gårsdagen, blir ikke regnet med: knappen
 * finnes ikke nå (måltidet og dagen står i `target`). Widgeten tegnes da på nytt, og ingenting
 * legges inn feil.
 *
 * NB: Koden under kjører i widgetens egen runtime. Alt den trenger må ligge inne i funksjonen.
 */
const ProteinWidget = (props: ProteinWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const dark = environment.colorScheme === 'dark';
  const bg = dark ? '#1C1C1E' : '#FFFFFF';
  const text = dark ? '#F2F2F0' : '#1C1C1E';
  const sub = dark ? '#A1A1A6' : '#6A6A6F';
  // Samme farger som proteinlinja i appen (fersken).
  const solid = dark ? '#D08F67' : '#C7835A';
  const soft = dark ? '#36261C' : '#F5E4D8';
  const ink = dark ? '#EBC3A8' : '#7A3F1C';
  const plain = dark ? '#2C2C2E' : '#F2F2EE';
  const small = (environment.widgetFamily ?? 'systemSmall') === 'systemSmall';
  const T = props.text ?? ({} as ProteinWidgetText);
  const fill = (template: string | undefined, values: Record<string, string>) =>
    (template ?? '').replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');

  const base = [containerBackground(bg, 'widget'), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' })];
  const label = (
    <Text modifiers={[font({ size: 11, weight: 'bold' }), kerning(0.6), foregroundStyle(sub), lineLimit(1)]}>{T.label ?? ''}</Text>
  );

  // Mat er slått av i appen: si det, uten knapper. Trykk åpner appen.
  if (props.enabled === false) {
    return (
      <VStack alignment="leading" spacing={4} modifiers={[...base, widgetURL('vane://')]}>
        {label}
        <Spacer />
        <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle(sub), lineLimit(3)]}>{T.off ?? ''}</Text>
      </VStack>
    );
  }

  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  const now = new Date();
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const isToday = props.day === today;
  // Appen har ikke sendt i dag (den er ikke åpnet siden i går): da begynner dagen her, på 0 og uten
  // haker, så widgeten kan brukes uten appen. Et trykk flytter tilstanden til i dag, så appen leser
  // det som dagens, og den gamle dagen legges i `prev`, så trykk appen ikke har lest ennå, ikke blir
  // borte. En dag fram i tid (klokka er stilt tilbake) får ingen trykk.
  const fresh = !isToday && (props.day ?? '') < today;
  const meals = fresh
    ? (props.meals ?? []).map((m) => ({ ...m, items: (m.items ?? []).map((i) => ({ ...i, added: false, sent: false })) }))
    : (props.meals ?? []);

  // Måltidet nå: det som har tidsrommet, ellers det uten tidsrom (mellommåltid), ellers det siste som
  // har startet, ellers det første. Som `suggestMeal`.
  const minute = now.getHours() * 60 + now.getMinutes();
  const meal: ProteinWidgetMeal | undefined =
    meals.find((m) => m.start >= 0 && m.end >= 0 && m.start <= minute && minute < m.end) ??
    meals.find((m) => m.start < 0) ??
    meals.filter((m) => m.start >= 0 && m.start <= minute).sort((a, b) => b.start - a.start)[0] ??
    meals[0];

  // Summen følger trykkene med en gang: det appen sendte, pluss det som er lagt til eller tatt bort her.
  let tenths = fresh ? 0 : (props.protein ?? 0);
  for (const m of meals) {
    for (const i of m.items ?? []) {
      if (i.added && !i.sent) tenths += i.protein;
      if (!i.added && i.sent) tenths -= i.loggedProtein ?? i.protein;
    }
  }
  const grams = Math.max(0, Math.round(tenths / 10));
  const goal = props.goal ?? 0;
  const reached = goal > 0 && grams >= goal;

  // Dagen widgeten viser. Den står i knappenes `target`, så et trykk på en knapp som ble tegnet i går
  // (iOS har ikke tegnet på nytt etter midnatt), ikke finnes når trykket kjøres, og ikke gjør noe.
  // Haken står der også: har appen lagt inn det samme siden widgeten ble tegnet, tar ikke et trykk
  // på den gamle plussen det bort igjen.
  const shown = fresh ? today : (props.day ?? '');
  const toggled = (mealId: string, key: string) => {
    if (!isToday && !fresh) return {};
    // Klokka nå, så føringen får tiden for trykket og ikke tiden appen leser det.
    const at = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const next = meals.map((m) => (m.id === mealId ? { ...m, items: m.items.map((i) => (i.key === key ? { ...i, added: !i.added, at } : i)) } : m));
    return fresh ? { day: today, protein: 0, meals: next, prev: { day: props.day ?? '', meals: props.meals ?? [] } } : { meals: next };
  };

  const header = (
    <HStack spacing={4}>
      {label}
      <Spacer />
      {reached ? <Image systemName="checkmark" size={13} color={solid} modifiers={[accessibilityLabel(T.goalReached ?? '')]} /> : null}
    </HStack>
  );
  const sum = (
    <HStack alignment="firstTextBaseline" spacing={4}>
      <Text modifiers={[font({ size: 34, weight: 'bold' }), foregroundStyle(text), monospacedDigit(), lineLimit(1)]}>
        {goal > 0 ? `${grams}` : `${grams} g`}
      </Text>
      <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle(sub), lineLimit(1)]}>{goal > 0 ? `/ ${goal} g` : (T.today ?? '')}</Text>
    </HStack>
  );
  // Linja mot målet, bare med mål. Ingen rødfarge og ingen feiring.
  const bar = goal > 0 ? <ProgressView value={Math.min(grams / goal, 1)} modifiers={[tint(solid)]} /> : null;

  const plus = (i: ProteinWidgetItem) => `+${Math.round(i.protein / 10)} g`;
  // Pluss når det ikke er lagt inn, hake når det er det. Hake som i appen, ingen feiring.
  const dot = (i: ProteinWidgetItem, size: number) => (
    <Image systemName={i.added ? 'checkmark.circle.fill' : 'plus.circle'} size={size} color={solid} />
  );

  const itemButton = (m: ProteinWidgetMeal, i: ProteinWidgetItem, large: boolean) => {
    const detail = i.added
      ? large && i.amount
        ? `${T.added ?? ''} · ${i.amount}`
        : (T.added ?? '')
      : large && i.amount
        ? `${i.amount} · ${plus(i)}`
        : plus(i);
    return (
      <Button
        key={`${m.id}:${i.key}`}
        target={`protein:${shown}:${m.id}:${i.key}:${i.added ? 1 : 0}`}
        onPress={() => toggled(m.id, i.key)}
        modifiers={[buttonStyle('plain'), accessibilityLabel(fill(i.added ? T.removeItem : T.addItem, { name: i.name }))]}
      >
        <HStack spacing={6} modifiers={[padding({ leading: 10, trailing: 8, top: 6, bottom: 6 }), frame({ maxWidth: Infinity, minHeight: large ? 52 : 44 }), background(soft), clipShape('roundedRectangle', large ? 14 : 12)]}>
          <VStack alignment="leading" spacing={1} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
            <Text modifiers={[font({ size: large ? 15 : 13, weight: 'semibold' }), foregroundStyle(ink), lineLimit(1)]}>{i.name}</Text>
            <Text modifiers={[font({ size: large ? 12 : 11 }), foregroundStyle(ink), monospacedDigit(), lineLimit(1)]}>{detail}</Text>
          </VStack>
          {dot(i, large ? 26 : 22)}
        </HStack>
      </Button>
    );
  };

  // Uten forslag (eller en ny bruker): én knapp som åpner loggearket på måltidet. Pluss først, som en
  // lenke og ikke et forslag. «Noe annet» er nøytral, så forslaget ved siden av er det som synes.
  const addLink = (m: ProteinWidgetMeal | undefined, large: boolean, title: string, neutral: boolean) => (
    <Link destination={m ? `vane://food-log?meal=${encodeURIComponent(m.id)}` : 'vane://food'}>
      <HStack spacing={8} modifiers={[padding({ leading: 10, trailing: 10, top: 6, bottom: 6 }), frame({ maxWidth: Infinity, minHeight: large ? 52 : 44, alignment: 'leading' }), background(neutral ? plain : soft), clipShape('roundedRectangle', large ? 14 : 12)]}>
        <Image systemName="plus.circle" size={large ? 24 : 20} color={neutral ? text : ink} />
        <Text modifiers={[font({ size: large ? 15 : 13, weight: 'semibold' }), foregroundStyle(neutral ? text : ink), lineLimit(2), frame({ maxWidth: Infinity, alignment: 'leading' })]}>{title}</Text>
      </HStack>
    </Link>
  );

  const items = meal?.items ?? [];
  const root = [...base, widgetURL('vane://food')];

  if (small) {
    return (
      <VStack alignment="leading" spacing={2} modifiers={root}>
        {header}
        {sum}
        {bar}
        <Spacer />
        {meal && items.length ? itemButton(meal, items[0], false) : addLink(meal, false, meal?.add ?? T.addFood ?? '', false)}
      </VStack>
    );
  }

  return (
    <HStack spacing={14} modifiers={root}>
      <VStack alignment="leading" spacing={2} modifiers={[frame({ minWidth: 128, maxWidth: 128, maxHeight: Infinity, alignment: 'topLeading' })]}>
        {header}
        {sum}
        {bar}
        <Spacer />
        {meal && items.length ? <Text modifiers={[font({ size: 12 }), foregroundStyle(sub), lineLimit(2)]}>{meal.line}</Text> : null}
      </VStack>
      <VStack spacing={8} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity })]}>
        {meal && items.length ? itemButton(meal, items[0], true) : addLink(meal, true, meal?.add ?? T.addFood ?? '', false)}
        {/* Bare ett forslag: den andre plassen blir «Noe annet», som åpner loggearket. */}
        {meal && items.length ? (items[1] ? itemButton(meal, items[1], true) : addLink(meal, true, T.other ?? '', true)) : null}
      </VStack>
    </HStack>
  );
};

export default createWidget<ProteinWidgetProps>('ProteinWidget', ProteinWidget, {
  day: '',
  enabled: true,
  goal: 0,
  protein: 0,
  meals: [],
  // Bare det som vises før appen har sendt noe. Appen sender all tekst på telefonens språk.
  text: { label: 'PROTEIN', today: 'i dag', addFood: 'Legg inn mat', off: 'Mat er slått av i Vane' } as ProteinWidgetText,
});
