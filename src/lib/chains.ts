/**
 * Startlista: kjente kjeder og hvilken standardkategori de hører til, så det første kjøpet fra
 * en ny Kiwi eller et Apotek 1 får forslag (#33). Nøkkelen er `chainKey`: første ord i det rensede
 * navnet, skrevet som `merchantKey` («Circle K Ring 3» → `CIRCLE`, «7-Eleven» → `7ELEVEN`).
 *
 * Lista brukes bare når kategorien finnes og ikke er skjult. Er Helse skjult, blir det Annet. Har
 * brukeren selv gitt kategori til et sted i kjeden, gjelder det i stedet (se `chainCategories`).
 * Betalingsformidlere (Vipps, SumUp, Zettle …) er ikke kjeder og skal aldri stå her.
 */
const LIST: Record<string, string[]> = {
  dagligvarer: [
    'REMA', 'REMA1000', 'KIWI', 'COOP', 'EXTRA', 'PRIX', 'MENY', 'SPAR', 'EUROSPAR', 'JOKER', 'BUNNPRIS',
    'ODA', 'MATKROKEN', 'NÆRBUTIKKEN', 'ICA', 'WILLYS', 'HEMKÖP', 'LIDL', 'ALDI', 'NETTO', 'FØTEX', 'BILKA',
    'TESCO', 'SAINSBURYS', 'WAITROSE', 'ASDA', 'CARREFOUR', 'MONOPRIX', 'EDEKA', 'REWE', 'MERCADONA',
  ],
  'spise-ute': [
    'MCDONALDS', 'BURGER', 'MAX', 'KFC', 'SUBWAY', 'DOMINOS', 'PEPPES', 'DOLLY', 'EGON', 'PIZZABAKEREN',
    'STARBUCKS', 'ESPRESSO', 'KAFFEBRENNERIET', 'WAYNES', 'JORDBÆRPIKENE', 'BAKER', 'COSTA', 'PRET',
    '7ELEVEN', 'NARVESEN', 'FOODORA', 'WOLT',
  ],
  transport: [
    'RUTER', 'VY', 'ENTUR', 'ATB', 'SKYSS', 'KOLUMBUS', 'FLYTOGET', 'FLYBUSS', 'FLYBUSSEN', 'NORWEGIAN', 'SAS',
    'WIDERØE', 'UBER', 'BOLT', 'VOI', 'TIER', 'RYDE', 'LIME', 'TAXI', 'NORGESTAXI', 'CIRCLE', 'ESSO', 'SHELL',
    'UNOX', 'YX', 'ST1', 'EASYPARK', 'APCOA', 'ONEPARK', 'AUTOPASS',
  ],
  hjem: [
    'IKEA', 'JYSK', 'CLAS', 'BILTEMA', 'JULA', 'MAXBO', 'MONTER', 'BYGGMAX', 'EUROPRIS', 'RUSTA', 'KREMMERHUSET',
    'KITCHN', 'TILBORDS', 'BOLIA', 'SKEIDAR', 'PLANTASJEN', 'JERNIA', 'MEGAFLIS', 'FARGERIKE',
  ],
  shopping: [
    'HM', 'ZARA', 'CUBUS', 'DRESSMANN', 'VOLT', 'BIKBOK', 'CARLINGS', 'KAPPAHL', 'LINDEX', 'UNIQLO', 'PRIMARK',
    'MANGO', 'NIKE', 'ADIDAS', 'XXL', 'INTERSPORT', 'ELKJØP', 'POWER', 'KOMPLETT', 'NETONNET', 'ZALANDO',
    'BOOZT', 'AMAZON', 'ALIEXPRESS', 'TEMU', 'SHEIN', 'NILLE', 'NORMAL', 'SØSTRENE', 'FLYING', 'KICKS',
    'SEPHORA', 'MUJI',
  ],
  fritid: [
    'VINMONOPOLET', 'NORLI', 'ADLIBRIS', 'SPOTIFY', 'NETFLIX', 'VIAPLAY', 'STEAM', 'PLAYSTATION', 'NINTENDO',
    'ODEON', 'TICKETMASTER', 'BILLETTSERVICE',
  ],
  helse: ['APOTEK', 'VITUSAPOTEK', 'BOOTS', 'SATS', 'EVO', 'ELIXIA', 'SPECSAVERS', 'SYNSAM', 'INTEROPTIK'],
};

/** Kjede → standardkategori. */
export const CHAIN_LIST: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(LIST).flatMap(([categoryId, chains]) => chains.map((chain) => [chain, categoryId])),
);

/**
 * Første ord som ikke sier hvilken kjede det er: betalingsformidlere, små ord, byer og vanlige ord
 * som mange ulike steder starter med, og stedet for kjøp uten navn («Ukjent sted»). Swift trenger
 * ikke lista: slike ord kommer aldri med i oppslaget.
 */
export const NOT_CHAINS: ReadonlySet<string> = new Set([
  'VIPPS', 'MOBILEPAY', 'SUMUP', 'ZETTLE', 'IZETTLE', 'PAYPAL', 'KLARNA', 'SQ', 'SQUARE', 'STRIPE',
  'THE', 'LE', 'LA', 'LES', 'EL', 'DER', 'DIE', 'DAS', 'DEN', 'DET', 'UKJENT',
  'OSLO', 'BERGEN', 'TRONDHEIM', 'STAVANGER', 'TROMSØ', 'KRISTIANSAND', 'DRAMMEN', 'FREDRIKSTAD', 'BODØ',
  'NORSK', 'NORSKE', 'NORGES', 'NORDISK', 'RESTAURANT', 'HOTEL', 'HOTELL', 'STORE', 'SHOP', 'CAFE', 'KAFE',
]);
