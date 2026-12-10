import { describe, expect, it } from '@jest/globals';

import { CHAIN_LIST, NOT_CHAINS } from '../chains';
import {
  chainCategories,
  chainKey,
  DEFAULT_CATEGORIES,
  EMPTY_MONEY,
  merchantKey,
  nativePurchaseConfig,
  suggestionFor,
  suggestionForPlace,
  topCategories,
} from '../money';
import { addCategory, approveAllSuggestions, approveSuggestion, categorize, importPurchase, loadMoney, updateCategory } from '../moneyState';
import type { MoneyData } from '../types';

const TODAY = '2026-12-10';

let seq = 0;
/** Et kjøp fra Apple Pay i dag (eller `day`), som venter. */
function pay(d: MoneyData, merchant: string, day = TODAY): [MoneyData, string] {
  const id = `p${++seq}`;
  const [y, m, dd] = day.split('-').map(Number);
  return [importPurchase(d, { id, amountText: '100', merchant, at: new Date(y, m - 1, dd, 12, 0) }), id];
}

/** Et kjøp som får kategori med én gang. */
function paid(d: MoneyData, merchant: string, categoryId: string, day = TODAY): MoneyData {
  const [next, id] = pay(d, merchant, day);
  return categorize(next, id, categoryId);
}

const find = (d: MoneyData, id: string) => d.purchases.find((p) => p.id === id)!;

// Samme eksempler som `PurchaseText.chainKey` i app-intents/PurchaseText.swift.
describe('kjeden et sted hører til', () => {
  it.each([
    ['KIWI 312 STORO', 'KIWI'],
    ['Kiwi 505 Bogstadveien', 'KIWI'],
    ['REMA 1000 MAJORSTUEN', 'REMA'],
    ['Circle K Ring 3', 'CIRCLE'],
    ['7-Eleven Majorstuen', '7ELEVEN'],
    ["McDonald's Storo", 'MCDONALDS'],
    ['H&M Storo', 'HM'],
    ['SUMUP *FUGLEN KAFFEBAR 0123456 NO', 'FUGLEN'],
    ['Apotek 1 Storo', 'APOTEK'],
    ['ELKJØP STORO', 'ELKJØP'],
    ['Ruter', 'RUTER'],
  ])('%s → %s', (name, key) => {
    expect(chainKey(name)).toBe(key);
  });

  it.each([['Vipps Kafe Hansen'], ['The Kasbah'], ['1234 Bensin'], ['Ukjent sted'], [''], ['K'], ['Oslo Sushi'], ['SUMUP *KAFE FUGLEN 0123456 NO'], ['Restaurant Kampen']])('%s er ingen kjede', (name) => {
    expect(chainKey(name)).toBe('');
  });

  it('startlista bruker bare standardkategorier og nøkler som `chainKey` kan gi', () => {
    const ids = new Set(DEFAULT_CATEGORIES.map((c) => c.id));
    for (const [chain, id] of Object.entries(CHAIN_LIST)) {
      expect(ids.has(id)).toBe(true);
      expect(merchantKey(chain)).toBe(chain);
      expect(NOT_CHAINS.has(chain)).toBe(false);
    }
    expect(Object.keys(CHAIN_LIST).length).toBeGreaterThanOrEqual(100);
  });
});

describe('forslag fra kjeden og startlista', () => {
  it('en ny Kiwi får kategorien de andre Kiwi-butikkene har', () => {
    let d = paid(EMPTY_MONEY, 'KIWI 505 BOGSTADVEIEN', 'hjem');
    let id: string;
    [d, id] = pay(d, 'KIWI 312 STORO');
    expect(suggestionFor(d, find(d, id))?.id).toBe('hjem');
  });

  it('det brukeren har valgt for stedet, vinner over kjeden', () => {
    let d = paid(EMPTY_MONEY, 'KIWI 505 BOGSTADVEIEN', 'dagligvarer');
    d = paid(d, 'KIWI 312 STORO', 'fritid');
    let id: string;
    [d, id] = pay(d, 'KIWI 312 STORO');
    expect(suggestionFor(d, find(d, id))?.id).toBe('fritid');
  });

  it('er stedene i kjeden uenige, foreslås ingenting, heller ikke fra lista', () => {
    let d = paid(EMPTY_MONEY, 'KIWI 505 BOGSTADVEIEN', 'dagligvarer');
    d = paid(d, 'KIWI 312 STORO', 'fritid');
    let id: string;
    [d, id] = pay(d, 'KIWI 100 SENTRUM');
    expect(suggestionFor(d, find(d, id))).toBeNull();
    expect(chainCategories(d).KIWI).toBeUndefined();
  });

  it('startlista gir forslag for kjente kjeder uten at noe er valgt', () => {
    let d = EMPTY_MONEY;
    let rema: string, circle: string, apotek: string, ukjent: string;
    [d, rema] = pay(d, 'REMA 1000 MAJORSTUEN');
    [d, circle] = pay(d, 'Circle K Ring 3');
    [d, apotek] = pay(d, 'APOTEK 1 STORO');
    [d, ukjent] = pay(d, 'Bakeriet på hjørnet');
    expect(suggestionFor(d, find(d, rema))?.id).toBe('dagligvarer');
    expect(suggestionFor(d, find(d, circle))?.id).toBe('transport');
    expect(suggestionFor(d, find(d, apotek))?.id).toBe('helse');
    expect(suggestionFor(d, find(d, ukjent))).toBeNull();
  });

  it('er Helse skjult, foreslår startlista Annet, og en skjult kategori foreslås aldri', () => {
    let d = updateCategory(EMPTY_MONEY, 'helse', { hidden: true });
    d = updateCategory(d, 'transport', { hidden: true });
    let apotek: string, circle: string;
    [d, apotek] = pay(d, 'Apotek 1 Storo');
    [d, circle] = pay(d, 'Circle K Ring 3');
    expect(suggestionFor(d, find(d, apotek))?.id).toBe('annet');
    expect(suggestionFor(d, find(d, circle))).toBeNull();
    d = updateCategory(d, 'annet', { hidden: true });
    expect(suggestionFor(d, find(d, apotek))).toBeNull();
  });

  it('en kategori brukeren har skjult for kjeden, slipper ikke lista til', () => {
    let d = paid(EMPTY_MONEY, 'REMA 1000 STORO', 'shopping');
    d = updateCategory(d, 'shopping', { hidden: true });
    let id: string;
    [d, id] = pay(d, 'REMA 1000 MAJORSTUEN');
    expect(suggestionFor(d, find(d, id))).toBeNull();
  });

  it('en kjede som ikke står i lista, trenger to steder som er enige', () => {
    let d = paid(EMPTY_MONEY, 'Bakeriet Majorstuen', 'spise-ute');
    let id: string;
    [d, id] = pay(d, 'Bakeriet Storo');
    expect(suggestionFor(d, find(d, id))).toBeNull();
    expect(chainCategories(d).BAKERIET).toBeUndefined();
    d = paid(d, 'Bakeriet Grünerløkka', 'spise-ute');
    expect(suggestionFor(d, find(d, id))?.id).toBe('spise-ute');
    // Ett sted i en kjede fra lista holder, fordi lista alt sier at det er en kjede.
    d = paid(d, 'KIWI 505 BOGSTADVEIEN', 'hjem');
    expect(chainCategories(d).KIWI).toBe('hjem');
  });

  it('byer og vanlige ord blir ikke kjeder, selv om flere steder er enige', () => {
    let d = paid(EMPTY_MONEY, 'Oslo Parkering', 'transport');
    d = paid(d, 'Oslo Bysykkel', 'transport');
    let id: string;
    [d, id] = pay(d, 'Oslo Sushi');
    expect(suggestionFor(d, find(d, id))).toBeNull();
    expect(chainCategories(d).OSLO).toBeUndefined();
  });

  it('har brukeren en egen helsekategori, foreslår startlista den for apotek', () => {
    let d = updateCategory(EMPTY_MONEY, 'helse', { hidden: true });
    d = addCategory(d, { name: 'Health ', icon: 'heart', color: 'rose' }, 'c1');
    let id: string;
    [d, id] = pay(d, 'Apotek 1 Storo');
    expect(suggestionFor(d, find(d, id))?.id).toBe('c1');
    expect(nativePurchaseConfig(d).chains.APOTEK).toBe('c1');
    // Er standard-Helse synlig, er det den som gjelder.
    d = updateCategory(d, 'helse', { hidden: false });
    expect(suggestionFor(d, find(d, id))?.id).toBe('helse');
  });

  it('betalingsformidlere gir aldri forslag fra en annen kafé', () => {
    let d = paid(EMPTY_MONEY, 'Vipps Kafe Hansen', 'spise-ute');
    let id: string;
    [d, id] = pay(d, 'Vipps Frisør Olsen');
    expect(suggestionFor(d, find(d, id))).toBeNull();
  });

  it('forslaget huskes først når det godkjennes', () => {
    let d = EMPTY_MONEY;
    let id: string;
    [d, id] = pay(d, 'KIWI 312 STORO');
    expect(d.merchants).toEqual({});
    d = approveSuggestion(d, id);
    expect(find(d, id).parts).toEqual([{ categoryId: 'dagligvarer', amount: 10000 }]);
    expect(d.merchants.KIWI312STORO).toEqual({ categoryId: 'dagligvarer' });
  });

  it('«Godkjenn alle forslag» tar med forslag fra kjeden og lista', () => {
    let d = paid(EMPTY_MONEY, 'Bakeriet Majorstuen', 'spise-ute');
    d = paid(d, 'Bakeriet Grünerløkka', 'spise-ute');
    let a: string, b: string, c: string;
    [d, a] = pay(d, 'Bakeriet Storo');
    [d, b] = pay(d, 'Circle K Ring 3');
    [d, c] = pay(d, 'Kafé uten kjede');
    d = approveAllSuggestions(d);
    expect(find(d, a).parts[0].categoryId).toBe('spise-ute');
    expect(find(d, b).parts[0].categoryId).toBe('transport');
    expect(find(d, c).parts).toEqual([]);
  });

  it('et kjøp lagt inn for hånd får forslag fra navnet som skrives', () => {
    expect(suggestionForPlace(EMPTY_MONEY, merchantKey('Kiwi'), 'Kiwi')?.id).toBe('dagligvarer');
    expect(suggestionForPlace(EMPTY_MONEY, merchantKey('Ki'), 'Ki')).toBeNull();
  });

  it('Swift får det samme oppslaget, med bare synlige kategorier', () => {
    let d = paid(EMPTY_MONEY, 'KIWI 505 BOGSTADVEIEN', 'hjem');
    d = updateCategory(d, 'fritid', { hidden: true });
    const { chains } = nativePurchaseConfig(d);
    expect(chains.KIWI).toBe('hjem');
    expect(chains.REMA).toBe('dagligvarer');
    expect(chains.APOTEK).toBe('helse');
    expect(chains.NETFLIX).toBeUndefined();
    expect(Object.values(chains).every((id) => d.categories.some((c) => c.id === id && !c.hidden))).toBe(true);
  });
});

describe('Helse for den som har appen fra før', () => {
  const OLD_CATEGORIES = DEFAULT_CATEGORIES.filter((c) => c.id !== 'helse');

  it('en ny installasjon får Helse synlig, foran Annet', () => {
    const ids = loadMoney(undefined).categories.map((c) => c.id);
    expect(ids.slice(-2)).toEqual(['helse', 'annet']);
    expect(loadMoney(undefined).categories.find((c) => c.id === 'helse')!.hidden).toBe(false);
  });

  it('data fra før får Helse skjult, foran Annet, og ellers uendret', () => {
    const old = { purchases: [], categories: OLD_CATEGORIES, merchants: {}, imported: [], setupSeen: true };
    const loaded = loadMoney(old);
    expect(loaded.categories.map((c) => c.id)).toEqual(['dagligvarer', 'spise-ute', 'transport', 'hjem', 'shopping', 'fritid', 'helse', 'annet']);
    expect(loaded.categories.find((c) => c.id === 'helse')).toEqual({ id: 'helse', name: 'Helse', icon: 'cross.case', color: 'rose', hidden: true });
    expect(loadMoney(loaded).categories).toEqual(loaded.categories);
  });

  it('Helse følger Annet dit den er flyttet, og kommer sist uten Annet', () => {
    const moved = [OLD_CATEGORIES[6], ...OLD_CATEGORIES.slice(0, 6)];
    expect(loadMoney({ categories: moved }).categories.map((c) => c.id).slice(0, 3)).toEqual(['helse', 'annet', 'dagligvarer']);
    const noOther = OLD_CATEGORIES.slice(0, 3);
    expect(loadMoney({ categories: noOther }).categories.map((c) => c.id)).toEqual(['dagligvarer', 'spise-ute', 'transport', 'helse']);
  });

  it('har man alt en egen kategori som heter Helse, legges ingen ny til', () => {
    const own = addCategory({ ...EMPTY_MONEY, categories: OLD_CATEGORIES }, { name: 'helse', icon: 'heart', color: 'rose' }, 'c1');
    expect(loadMoney(own).categories.filter((c) => c.name.toLowerCase() === 'helse')).toHaveLength(1);
    const english = addCategory({ ...EMPTY_MONEY, categories: OLD_CATEGORIES }, { name: 'Health ', icon: 'heart', color: 'rose' }, 'c2');
    expect(loadMoney(english).categories.some((c) => c.id === 'helse')).toBe(false);
  });

  it('en skjult Helse som er slått på, blir værende synlig', () => {
    const loaded = loadMoney({ categories: OLD_CATEGORIES });
    const shown = updateCategory(loaded, 'helse', { hidden: false });
    expect(loadMoney(shown).categories.find((c) => c.id === 'helse')!.hidden).toBe(false);
  });
});

describe('knappene i varselet for et nytt sted', () => {
  it('er de tre kategoriene brukt i flest kjøp de siste 90 dagene', () => {
    let d = EMPTY_MONEY;
    for (let i = 0; i < 3; i++) d = paid(d, `Sted ${i}`, 'fritid');
    for (let i = 0; i < 2; i++) d = paid(d, `Butikk ${i}`, 'hjem');
    d = paid(d, 'Kafe', 'spise-ute');
    // Mer enn 90 dager siden: telles ikke.
    for (let i = 0; i < 5; i++) d = paid(d, `Gammel ${i}`, 'shopping', '2026-09-11');
    expect(topCategories(d, TODAY).map((c) => c.id)).toEqual(['fritid', 'hjem', 'spise-ute']);
    d = paid(d, 'Grensen', 'shopping', '2026-09-12');
    d = paid(d, 'Grensen 2', 'shopping', '2026-09-12');
    expect(topCategories(d, TODAY).map((c) => c.id)).toEqual(['fritid', 'hjem', 'shopping']);
  });

  it('følger lista når det ikke finnes kjøp, og hopper over skjulte kategorier', () => {
    expect(topCategories(EMPTY_MONEY, TODAY).map((c) => c.id)).toEqual(['dagligvarer', 'spise-ute', 'transport']);
    let d = updateCategory(EMPTY_MONEY, 'spise-ute', { hidden: true });
    d = paid(d, 'Kafe', 'spise-ute');
    expect(topCategories(d, TODAY).map((c) => c.id)).toEqual(['dagligvarer', 'transport', 'hjem']);
  });
});
