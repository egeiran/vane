# Testing i en runde

## Sjekkene

Det samme som CI (`.github/workflows/ci.yml`):

```bash
npm run lint
npm run typecheck
npm test -- --ci
```

Kjør alle tre før hver merge inn i integrasjonsbranchen. Testene ligger i
`src/lib/__tests__` og dekker den rene logikken. Det finnes ingen
komponenttester. Legg ikke inn et nytt testrammeverk uten å spørre.

## Appen i nettleseren

Vane er ikke en web-app, men den kan kjøres i nettleseren for skjermbilder:
widgetene er tomme funksjoner på web (`src/lib/widgetSync.web.ts`), og dataene
ligger i `localStorage` (`src/lib/kvStorage.web.ts`).

```bash
CI=1 BROWSER=none npx expo start --web --port 8091 --clear    # i bakgrunnen
node "$SKILL/scripts/skjermbilde.cjs" --sjekk
```

- Med `CI=1` ser ikke Metro endringer i filer i det hele tatt, heller ikke i
  filer som fantes. Start serveren på nytt med `--clear` før hver runde med
  etter-bilder (`pkill -f "[e]xpo start --web --port 8091"`). Typed routes
  (`.expo/types/router.d.ts`) lages også på nytt da, så en ny skjerm typesjekker.
- Kjør serveren i bakgrunnen med lang `timeout`, ellers stoppes den midt i runden.
  Skal den startes på nytt mange ganger, er det enklest å starte den løsrevet i samme
  kommando som omstarten, så skallet ikke venter:

  ```bash
  pkill -f "[e]xpo start --web --port 8091"; sleep 2
  (CI=1 BROWSER=none nohup npx expo start --web --port 8091 --clear > <scratchpad>/expo.log 2>&1 &)
  for i in $(seq 1 40); do node "$SKILL/scripts/skjermbilde.cjs" --sjekk | grep -q "svarer på" && break; sleep 3; done
  ```
- En ny rute i en `Stack.Protected` krever omstart før `tsc` kjenner den
  (typed routes).
- Krasjer appen på web etter en endring, er det nesten alltid en native modul
  som importeres på toppen av en fil. Gi den en `.web.ts`-variant, eller importer
  den der den brukes. Det er en del av issuet, ikke en egen oppgave.
- Nettleseren er ikke iOS. Fanelinja (`NativeTabs`) legger seg oppå tittelen,
  merket på Penger-fanen vises også når det er 0, og ikonene (SF Symbols) vises
  ikke. Skjemaet for kjøp ruller sidelengs fordi feltet får fokus. Bildene viser
  tekst, tall og hva som vises, ikke utseendet på iPhone.
- Siden UX-runden (#31) har appen komponenter som bare finnes på iPhone, med en enkel
  `.web.tsx` ved siden av: `ScreenHeader` (knappene i `Stack.Toolbar` gjør ingenting på web,
  så de vises som tekst), `RowMenu` (ingen hold-inne-meny), `TimeField`/`DateField` (− og +
  i stedet for iOS-velgeren) og `HeaderSearch`. Ark åpner i full skjerm. Bildene viser altså
  ikke iOS-utseendet på disse.
- Gester kan testes med musa i Playwright: `mouse.wheel(dx, 0)` over `DayPager` (rulling med
  snap), og `mouse.down`/`move`/`up` for Gesture Handler (sveip på rader, `SwipePager`, dra i
  håndtaket i `SortableList`). `Alert` finnes ikke på web; `useDiscardGuard` og
  `confirmDestructive` bruker `window.confirm`, som Playwright fanger med `page.on('dialog')`.
- Les resultatet fra `localStorage` med `page.evaluate` i stedet for å lete etter tekst:
  `DayPager` har nabodagene i DOM-en, så samme tekst finnes flere ganger.
- expo-localization på web gir ingen valuta, og leser ikke ukestart og 12/24
  timer. Skriptet fyller inn ukestart og klokke fra nettleserens språk. Vil du
  vise en annen valuta, setter du den med `--lagre`.

## Skjermbilder

```bash
SP=<scratchpad>/shots
node "$SKILL/scripts/skjermbilde.cjs" --ut $SP --navn 006-before / /overview /money /settings
node "$SKILL/scripts/skjermbilde.cjs" --ut $SP --navn 006-before-en --sprak en-US / /settings
```

- Testdataene i `scripts/testdata.cjs` er de samme hver gang: fire vaner, 90 dager
  med logger, to mål i dag, kjøp i NOK og EUR, ett som venter og ett som ikke
  telles. «I dag» er onsdag 4. november 2026 kl. 12.
- `--sprak en-US` setter nettleserens språk, som `expo-localization` leser på web.
  `--sone`, `--mork` og `--tom` (ny bruker) finnes også.
- `--lagre '{"vane-data.settings":{"weekStart":"sun"}}'` slår sammen felt inn i
  testdataene, for å vise en innstilling uten å klikke.
- Ta etter-bildene med nøyaktig de samme valgene som før-bildene. Skriptet
  feiler hvis appen kaster en feil på siden.
- Bevis at noe er uendret med en pikselsammenligning (PIL finnes i containeren):

  ```bash
  python3 -c "from PIL import Image, ImageChops as C; a=Image.open('before-nb-today.png').convert('RGB'); b=Image.open('after-nb-today.png').convert('RGB'); print(C.difference(a,b).getbbox() or 'identisk')"
  ```
- Trenger du et før-bilde du glemte, lager du en worktree av
  integrasjonsbranchen (`git worktree add --detach <sti> <branch>`, med
  `node_modules` som symlink) og kjører Expo web derfra på port 8092
  (`--url http://localhost:8092`).
- Trenger du klikk, skriver du et eget Playwright-skript i scratchpaden med
  samme oppsett (se `skjermbilde.cjs`). Det som virket i runde 2:
  - en gjennomgang steg for steg (oppstarten) med et bilde per steg, og til slutt
    `localStorage` lest med `page.evaluate`, så resultatet er tall og ikke bare bilder,
  - en rute åpnet direkte (`page.goto('/goals')`) er det samme som en lenke fra en
    widget ved kald oppstart. Tell om fanene finnes i siden for å se hva som ligger under,
  - eksport med `acceptDownloads: true` og `page.waitForEvent('download')`, og import
    med `page.waitForEvent('filechooser')` og `setFiles`. Det krever en `.web.ts` for
    filene (`src/lib/backupFiles.web.ts`),
  - bruk `exact: true` i `getByRole`: «God» treffer også «Veldig god».
- Moduler og data som ikke er i testdataene, legges inn med `--lagre`, for eksempel
  dagboken: `--lagre '{"vane-data.settings":{"modules":{"journal":true}},"vane-data.journal":{"2026-11-04":{"mood":4,"text":"Fin tur."}}}'`.
- Det som bare finnes på telefonen, leser web-versjonen fra `localStorage` under samme
  nøkkel: `sett.json` (`settFile.web.ts`) og tidspunktet for bakgrunnsoppgaven
  (`backgroundRefill.web.ts`). Nøkler uten punktum lagres som de er:
  `--lagre '{"vane-background-refill":"2026-11-04T03:12:00.000Z"}'`.
- Varsler har aldri lov i nettleseren, så banneret om varsler står øverst i
  Innstillinger i alle bilder. Si det i bildeteksten.
- Ruter: `/` (I dag), `/overview`, `/money`, `/settings`, `/purchases`,
  `/categories`, `/goals`, `/habit-form`, `/purchase-form`, `/money-setup`,
  `/habit/<id>` (testdataene har `h-tur`, `h-vann`, `h-les`, `h-trene`).

## Prebuild: se det native prosjektet uten Xcode

Endringer i `app.json`, `plugins/` eller native pakker kan sjekkes ved å generere
iOS-prosjektet i en kopi. Lag aldri `ios/` i repoet.

```bash
P=<scratchpad>/prebuild && rm -rf $P && mkdir -p $P
git archive HEAD | tar -x -C $P            # siste commit
# arbeidstreet med endringer som ikke er committet:
# tar --exclude=./node_modules --exclude=./.git -cf - . | tar -x -C $P
ln -s "$PWD/node_modules" $P/node_modules
(cd $P && npx expo prebuild --platform ios --no-install)
```

Har runden nye pakker, eller endrer `package-lock.json` en delt pakke, lager du
prebuild av `origin/main` på samme måte og sammenligner. Bare tilfeldige ID-er
skal skille i `project.pbxproj`:

```bash
diff $P0/ios/Vane/Info.plist $P/ios/Vane/Info.plist
diff $P0/ios/Vane/Vane.entitlements $P/ios/Vane/Vane.entitlements
diff <(grep -o 'name = [A-Za-z]*;' $P0/ios/Vane.xcodeproj/project.pbxproj | sort -u) \
     <(grep -o 'name = [A-Za-z]*;' $P/ios/Vane.xcodeproj/project.pbxproj | sort -u)
```

Se så etter det endringen skal gi: `ios/Vane/Info.plist`, språkfilene i
`ios/Vane/Supporting/<språk>.lproj/`, `AppDelegate.swift`, og at filene er med i
begge målene i `ios/Vane.xcodeproj/project.pbxproj` (appen og
`ExpoWidgetsTarget`). Finn Resources-fasen til hvert mål (`PBXNativeTarget` →
`buildPhases`) og se at filen står der. Et mål som bare får `en.lproj`, viser
engelsk for alle språk, fordi widget-målet har `en` som utviklingsspråk.

## Jest

- Testene går på norsk med en norsk telefon (`jest.setup.ts`). Tester av engelsk
  eller en annen region bytter med `setLang` og `setDeviceRegion`, og setter
  tilbake i `afterEach`.
- Node-typene er ikke med i tsconfig. Trenger en test å lese filer (som
  Swift-filene), deklarerer du `require` og `__dirname` i testfila, som i
  `src/lib/__tests__/i18n.test.ts`.
- Beløp bruker hardt mellomrom (`\u00a0`). Skriv det i forventet verdi.

Vil du vite at JavaScript-bundelen for iOS bygger:

```bash
npx expo export --platform ios --output-dir <scratchpad>/export
```

Kjør den i checkouten med ekte `node_modules`, ikke i en kopi med `node_modules` som
symlink. I runde tre bygget kopien uten feil, men uten skjermene: 1464 moduler mot 2120,
uten `src/app` og `react-native-reanimated`. Se at tallet i «iOS Bundled … (N modules)»
er på høyde med forrige gang.

## Widgeter

Widgetene finnes ikke i nettleseren, men layouten kan kjøres i Jest. Babel gjør
funksjonen med `'widget'` om til tekst, og runtimen i `expo-widgets` kjører teksten
med komponentene og modifikatorene som globale navn. `src/lib/__tests__/proteinWidgetLayout.test.tsx`
gjør det samme: den tegner layouten for gitte props og klokkeslett, finner tekstene,
knappene og lenkene, og trykker på en knapp slik runtimen gjør. Bruk den som mal for
en ny widget eller en endring i layouten.

Hva runtimen gjør, står i kilden: `node_modules/expo-widgets/ios/Widgets/AppIntent.swift`
(trykk) og `node_modules/expo-widgets/bundle/index.ts` (tegning). Det som er lett å
bomme på:

- iOS tegner en oppføring i tidslinjen bare én gang. Det som avhenger av klokka,
  endres først når widgeten tegnes på nytt.
- Et trykk regnes ut på nytt med klokka da trykket skjer, ikke da widgeten ble tegnet.
  Alt trykket avhenger av (dagen, måltidet), må stå i knappens `target`. Da finner et
  trykk på en knapp tegnet med en annen dag ingen knapp, og ingenting skjer.
- `environment.date` er datoen til oppføringen (siste synk), ikke når widgeten ble tegnet.
- Svaret fra et trykk lagres bare i oppføringen som vises. Med flere oppføringer faller
  det tilbake ved neste.
- Ingenting i propsene kan være `null` eller `undefined` (widget-lagringen tar det ikke).

**Bilder av en widget**, når den ikke kan vises i nettleseren: skriv trærne fra
layouten til JSON i en midlertidig test i en kopi (`git archive` + `node_modules` som
symlink, så tsc og lint i repoet ikke ser fila). Bruk samme oppsett som testen over,
og lagre `{ id, title, family, scheme, tree }`, der `tree` er `layout(props, { colorScheme,
widgetFamily })` uten funksjoner. Gjør trærne om til HTML med `scripts/widgettre.cjs`
(`--figur` gir ett bilde per scenario, lys over mørk), og ta bildet av `#board` med
Playwright. Sammenlign med skissene, og si i guiden at skrift og avstander er
tilnærmet.

## Feil satt inn med vilje

Før reviewen: bytt ut hver vakt endringen legger til (en sjekk, en `try`, et felt), én
om gangen, og kjør de berørte testene. Feiler ingen test, tester ikke testene vakta.
Et lite skript med `(fil, fra, til, navn)` som setter fila tilbake i `finally`, holder.
Kjør det på nytt etter rettelsene fra reviewen, med de nye vaktene lagt til, og skriv
antallet i guiden («15 feil satt inn med vilje, alle fanget»).

## Swift

Swift i `app-intents/` blir først kompilert i EAS-bygget. I en skyøkt finnes
ingen kompilator. Derfor:

- hold Swift-endringene små og i egne commits,
- les koden rundt nøye, og følg mønsteret som er der,
- skriv testtilfellene fra JS-testene som kommentar i `PurchaseText.swift`, så
  speilet kan sjekkes for hånd,
- sett «Bygg til iPhone fra branchen» øverst i «Før merge».

På en Mac kan du bygge selv med `npx expo run:ios`.

## Det som bare kan testes på telefon

Skriv det i guiden og PR-en under «Må testes på telefon», med hva som er riktig
resultat. Typisk:

- widgetene på hjem- og låseskjermen, og trykk i dem,
- varsler med knapper, og svar uten å åpne appen,
- Snarveier: «Registrer kjøp» og Apple Pay-automatiseringen,
- språk og region på telefonen (Innstillinger → Generelt → Språk og region,
  eller Innstillinger → Vane → Språk),
- delingsark, filvelger, dialoger fra iOS.

Bygget gjør brukeren selv, fra branchen, med «Bygg til iPhone» i GitHub Actions. Det går
bare til TestFlight. «Send oppdatering» fra en branch går til alle i App Store, så det
brukes ikke til testing.
