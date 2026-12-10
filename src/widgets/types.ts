import type { Strings } from '@/i18n';

/**
 * Data widgetene får fra appen. Fargene og teksten sendes med, fordi widget-koden ikke kan
 * importere noe. Ingen felt kan være `null` eller `undefined`: iOS kan ikke lagre det, og da feiler
 * hele sendingen.
 */

export type WidgetColors = { solid: string; soft: string; ink: string };

export type TodayWidgetItem = {
  id: string;
  name: string;
  kind: 'check' | 'count';
  target: number;
  value: number;
  /** Ukentlige vaner vises bare i den store widgeten og teller ikke med i «2 av 5». */
  weekly: boolean;
  /** Påminnelsen ('HH:MM'), eller '' uten påminnelse. Vaner med påminnelse tas først, etter klokkeslett. */
  time: string;
  /** Påminnelsen slik telefonen viser klokka: «18:00» eller «6:00 PM». '' uten påminnelse. */
  timeLabel: string;
  /** «glass» i «5 av 8 glass». */
  unit: string;
  light: WidgetColors;
  dark: WidgetColors;
};

export type TodayWidgetGoal = { id: string; text: string; done: boolean };

/** Teksten på telefonens språk. Tekst med tall er maler med {navn} som widgeten fyller inn. */
export type TodayWidgetText = Strings['widgets']['today'];
export type PengerWidgetText = Strings['widgets']['money'];
export type ProteinWidgetText = Strings['widgets']['protein'];

export type TodayWidgetProps = {
  /** Dagen innholdet gjelder ('YYYY-MM-DD'). Appen leser det tilbake for å fange opp trykk. */
  day: string;
  items: TodayWidgetItem[];
  goals: TodayWidgetGoal[];
  /** Ingen mål satt ennå om morgenen: widgeten spør «Hva vil du få til i dag?». */
  goalPrompt: boolean;
  hasHabits: boolean;
  /** Kjøp som venter på kategori. Vises som et lite merke i hjørnet når det er noen. */
  waiting: number;
  text: TodayWidgetText;
};

/**
 * «Penger» på hjemskjermen. Swift-koden i app-intents/ teller `waiting` opp og ned i oppslaget
 * når kjøp kommer inn eller godkjennes i varselet uten at appen kjører.
 */
export type PengerWidgetProps = {
  waiting: number;
  /** Penger er slått på. Er den av, sier widgeten det, uten knapp. */
  enabled: boolean;
  text: PengerWidgetText;
};

/** Et forslag i protein-widgeten: noe man pleier å spise i måltidet, med mengden fra sist. */
export type ProteinWidgetItem = {
  /** Samme nøkkel som `suggestions` i appen (`suggestionKey`). */
  key: string;
  name: string;
  /** Mengden: «170 g», «2 skiver». '' for et raskt tall. */
  amount: string;
  /** Protein i tideler gram, som i appen. */
  protein: number;
  /** Lagt inn i dag i dette måltidet. Et trykk i widgeten snur det. */
  added: boolean;
  /** `added` slik appen sendte det. Appen ser på forskjellen for å finne trykkene. */
  sent: boolean;
  /**
   * Føringen et trykk tar bort: den siste av forslaget i måltidet. Appen tar bort akkurat den, så samme
   * trykk aldri tar bort to, og widgeten trekker fra proteinet (tideler) i den, som kan være en annen
   * mengde enn forslaget. '' og 0 når det ikke er lagt inn.
   */
  loggedId?: string;
  loggedProtein?: number;
  /** Klokka da det sist ble trykket i widgeten («HH:MM»). Føringen får den tiden, ikke tiden appen leser trykket. */
  at?: string;
};

export type ProteinWidgetMeal = {
  id: string;
  name: string;
  /** Tidsrommet i minutter etter midnatt, eller -1 for et måltid uten (mellommåltid). */
  start: number;
  end: number;
  items: ProteinWidgetItem[];
  /** «Legg inn lunsj», når måltidet ikke har forslag. */
  add: string;
  /** «Forslag til lunsj». */
  line: string;
};

/** Dagen widgeten hadde før den begynte på en ny selv, med trykk appen kanskje ikke har lest. */
export type ProteinWidgetPrev = { day: string; meals: ProteinWidgetMeal[] };

/**
 * «Protein» på hjemskjermen. Én tilstand, uten flere oppføringer i tidslinjen: et trykk lagres bare i
 * oppføringen som vises, så med flere ville summen falt tilbake ved neste oppføring. iOS tegner en
 * oppføring bare én gang, men ber om ny tidslinje når den siste er passert, og da tegnes widgeten
 * på nytt med klokka. Slik bytter måltidet litt etter måltidsskiftet.
 */
export type ProteinWidgetProps = {
  day: string;
  /** Mat er slått på. Er den av, sier widgeten det, uten knapper. */
  enabled: boolean;
  /** Proteinmålet i gram, eller 0 uten mål. */
  goal: number;
  /** Protein i dag i tideler gram, da appen sendte det. */
  protein: number;
  meals: ProteinWidgetMeal[];
  text: ProteinWidgetText;
  /** Settes av widgeten når den begynner på en ny dag selv. Appen sender den aldri. */
  prev?: ProteinWidgetPrev;
};

/**
 * Låseskjermen har tre tilstander:
 * - `goals`: dagens mål finnes – vis første uferdige mål
 * - `prompt`: morgen uten mål – inviter til å sette ett (trykk åpner målskjermen)
 * - `habits`: ellers – vis det som er igjen av vanene
 */
export type LockWidgetMode = 'goals' | 'prompt' | 'habits';

export type LockWidgetProps = {
  day: string;
  mode: LockWidgetMode;
  /** Daglige vaner gjort og totalt, til ringen. */
  done: number;
  total: number;
  /** Hovedlinja ved siden av ringen: «Rydde boden», «2 igjen», «Sett dagens mål». */
  main: string;
  /** Linja under: «1 av 2 mål», «Lese, Skjermfri kveld». */
  sub: string;
  inline: string;
  /** Ordet under sola i den runde varianten om morgenen: «Mål». */
  short: string;
  url: string;
};
