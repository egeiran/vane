# Retning for Vane

Avgjort 1. november 2026. Arbeidet ligger som issues under [veikartet](#rekkefølge). Endrer vi en avgjørelse, oppdaterer vi dette dokumentet.

## Hva Vane er

En rolig app for folk som vil ha mer oversikt i livet sitt og bli bedre på vanene sine. **Vanene er kjernen.** Resten er moduler man velger selv.

Målet er ekstra inntekt: noen tusen kroner i måneden, med en app vi er stolte av.

## Prinsipper som ikke endres

- **Ingen streaks, poeng eller feiring.** Ingen rekker, merker eller konfetti, heller ikke for å selge mer.
- **Ingen budsjett og ingen rødfarge.** Penger viser hva som har skjedd, ikke hva du burde ha gjort.
- **Ingen konto og ingen server.** (Kan bli vurdert på nytt for Vane på nett, se «Plattform».) Alt ligger på telefonen og i brukerens egen iCloud. Vi kan ikke se dataene. Det er også et salgsargument: App Store-siden skal kunne si «Data Not Collected».

## Åpningen

Avgjort 24. desember 2026. Logoen er et lite rutenett av dager. Når appen starter på nytt, legger rutene seg på linje som en uke og løfter seg opp i ukestripa på I dag, og ruta som treffer dagen i dag, blir den mørke sirkelen. Det varer under ett sekund, og skjermen er klar under den hele tida. Fra widgetene, et varsel, i oppstarten eller med «Reduser bevegelse» på går man rett inn. Sett har sin egen åpning.

## Toppen på I dag og Mat

Avgjort 24. desember 2026, etter tre utkast. Når man ruller ned, glir overskriften ut sammen med innholdet, og bare uka blir stående, så man fortsatt kan bytte dag. Streken under uka vises først når noe ligger under den. Er dagen for kort til å rulle så langt, står overskriften. Valgt bort: en overskrift som bare krymper (for lite plass å vinne), og én linje uten uka (man må rulle opp for å bytte dag).

## Produktet

| Del | Hva | Pris |
| --- | --- | --- |
| Vaner | Daglige og ukentlige vaner, dagens mål, oversikt, påminnelser, widgets | Gratis opptil 3 vaner, ubegrenset med Vane+ |
| Penger | Kjøp lagt inn for hånd, kategorier, månedssum, søk, import fra nettbanken (CSV) | Gratis (bankimporten avgjøres i #12, anbefalt gratis) |
| Penger: Apple Pay | Automatiseringen i Snarveier med varsel, kategoriforslag og kategoriknapper i varselet | Vane+ |
| Dagbok og humør | En setning og et humør per dag, vist i Oversikt | Gratis |
| Apple Helse | Skritt, søvn, trening og lignende huker av vaner automatisk | Vane+ |
| Faste utgifter | Abonnementer og faste trekk, hva som går ut hver måned | Vane+ |
| Mat | Protein (med mål) og kalorier per dag: raskt tall, egne matvarer, retter, Matvaretabellen, «Som i går» med ett trykk og en protein-widget | Avgjøres når Vane+ kommer (anbefalt gratis) |
| KI på telefonen | Kategori for nye steder, rolig ukesoppsummering | Vane+ |
| iCloud og eksport | Synk, sikkerhetskopi, eksport og import | Gratis (det handler om tillit) |

Brukeren velger moduler i oppstarten («Hva vil du ha oversikt over?») og kan endre det i Innstillinger. Er Penger slått av, er fanen borte.

Standardkategoriene i Penger er Dagligvarer, Spise ute, Transport, Hjem, Shopping, Fritid, Helse og Annet. Helse kom 26. november 2026 (#33), for apotek, lege, tannlege og trening. De som hadde appen fra før, får den som skjult kategori de kan slå på.

Et nytt sted får forslag fra samme kjede (første ord i navnet), ellers fra en startliste med kjente kjeder (`src/lib/chains.ts`). Uten forslag er de tre kategoriene man har brukt mest de siste 90 dagene knapper rett i varselet. Begge kom med bygget i desember 2026 (#33).

## Det man har gjort tidligere

Appen skal ikke være tom de første dagene (#36, avgjort 26. november 2026). Delen om vaner er laget 28. desember 2026. Kontoutskriften i oppstarten venter på bankimporten (#33):
- Når en vane lages, i oppstarten eller i «Ny vane», kan man merke dagene man har gjort den tidligere, i en kalender som blar så langt bakover man vil. Vanen regnes fra den første merkede dagen, og dager uten merke etter det telles som ikke gjort. Tellevaner telles opp med ett trykk om gangen.
- Etterpå kan i dag og i går endres som før, og eldre dager med «Rett». Kalenderen er bare for når vanen lages.
- I oppstarten kan Penger fylles med en kontoutskrift fra nettbanken (CSV). Steget «Hvordan vil du få inn kjøpene?» viser Apple Pay, nettbanken og for hånd.

## Planlegging og retting

Avgjort og laget 28. desember 2026.

- **Fram i tid (#40):** små mål for en dag, opptil et år fram, og mål for uka uten fast dag. De hukes av når dagen eller uka kommer. Målene for uka står i samme kort som dagens mål, telles for seg og vises på dagen de ble gjort. De er ikke i widgetene ennå. Vaner kan ikke hukes av på forhånd, så en dag fram i tid viser dem i én kort linje under målene. Det skal være små mål, ikke en gjøremålsliste med forfalte oppgaver.
- **Det man ikke rakk:** Vane spør dagen etter, eller første dag i den nye uka, om målet skal tas med videre. Da flyttes det. Ingenting flyttes av seg selv, og spørsmålet er borte dagen etter.
- **Bakover (#41):** en eldre dag er låst til man trykker «Rett». En sandfarget linje øverst sier hvilken dag man retter, og dagen låses når man trykker «Ferdig» eller går til en annen dag. Da kan vaner, dagbok og mat endres, og mål kan hukes av og slettes, men ikke legges til. En vane vises bare fra dagen den ble laget. Tar man bort en hake Sett har satt, setter ikke Sett den på igjen. Widgetene og varslene kan fortsatt bare endre i dag og i går.

## Koblinger

Avgjort 28. desember 2026. Alt samles i #43, og tas én del om gangen.

- **Google Kalender** leses gjennom iOS når kontoen er lagt til på iPhonen, så Vane trenger ingen egen innlogging. Vane viser avtalene når man planlegger, lar brukeren velge kalendere, og kan lage en avtale av et mål.
- **Apple Påminnelser**, **Snarveier og NFC**, **planlagte økter fra Sett**, **Siri** og **Apple Helse**.
- Ikke Notion, Todoist eller åpen bank.

## Vane+

Kommer sist i rekkefølgen (avgjort 28. desember 2026).

- **Priser i Norge:** 39 kr i måneden, 249 kr i året eller 499 kr for livstid. Apple regner om til andre land.
- **14 dager gratis** på abonnementet (introduksjonstilbud i App Store).
- **Familiedeling** er på.
- **Ingenting låses når Vane+ går ut.** Alle vaner kan fortsatt hukes av, men man kan ikke legge til nye over 3. Kjøp fra Apple Pay kommer fortsatt inn under *Venter*, men uten varsel og forslag. Data blir aldri tatt fra noen.
- Vane+ vises der funksjonen er, rolig og uten sprett-opp-skjermer. Avhuking blir aldri avbrutt av salg.
- Kjøp og status håndteres med StoreKit 2 på telefonen, uten egen server og uten tredjepart.

## Data

- Lokalt i SQLite, som i dag.
- Synken holdes adskilt fra iCloud, så lageret kan byttes med en annen sky senere (#11, #42).
- **iCloud (CloudKit, privat database)** for synk og sikkerhetskopi. Ingen innlogging, fordi Apple-ID-en brukes.
- Eksport og import av fil (JSON for alt, CSV for kjøp).
- Ingen deling med andre foreløpig. Vane er personlig.

## Marked og språk

- **Norsk og engelsk fra start.**
- For hele verden: valuta, ukestart, datoformat og 12/24-timersklokke følger telefonen og kan endres.
- Vane er i App Store (versjon 1.0.1 per 28. desember 2026). Fra 26. november 2026 betyr «lansering» at markedsføringen starter, rundt nyttår, fordi vaneapper får flest nedlastinger tidlig i januar. Når den faktisk starter, er åpent (se «Åpne spørsmål»).
- Versjon 1.0.2 har vært i TestFlight siden 11. desember 2026, men ligger ikke i App Store per 28. desember. Den har ny native kode, så nye oppdateringer når ikke dem som har 1.0.1.

## Plattform

- iPhone.
- Apple Watch er ønsket, men venter til vi kan teste på en klokke.
- **Mac og nett (#42):** ønsket, med alt fra telefonen og mer etter hvert (avgjort 28. desember 2026). Første vei er en nettside med Apple-ID mot brukerens egen iCloud. Den prøves i det små først. Virker det dårlig, eller skal Vane utover iPhone, velger vi en valgfri sky der dataene krypteres på enheten, så vi ikke kan lese dem. Appen skal fortsatt virke uten konto.
- Ikke Android eller iPad nå.

## KI

Bare Apples språkmodell på telefonen. Ingenting sendes ut. Krever en iPhone med Apple Intelligence, og ligger i Vane+.

## Åpne spørsmål

- **Hva som krever Vane+ av det nye.** Vane på nett og koblingene avgjøres i #12.
- **Når markedsføringen starter.** Den var planlagt rundt nyttår, sammen med Vane+. Nå kommer Vane+ sist.
- **Mat og Vane+.** Om Mat er gratis, eller om for eksempel søk i Matvaretabellen og «Som i går» krever Vane+, avgjøres i #12. Anbefalingen er at Mat er gratis, også «Som i går» og protein-widgeten.
- **Vane+ i Penger (#33).** Alt bygges uten grense til #12 er ferdig. Anbefalingen er at knappene og forslagene i kjøpsvarselet krever Vane+, fordi de hører til Apple Pay-automatiseringen, mens bankimporten er gratis, fordi den fyller appen fra første dag.
- **Strekkode i Mat.** Kommer senere, hvis Open Food Facts har nok norske proteinprodukter. Det sjekkes først med 20 vanlige varer. Open Food Facts er gratis og uten nøkkel, men kvaliteten varierer, og strekkoden sendes ut, så personvernmerket må sjekkes. Oppslag skjer bare når man skanner, svaret blir en egen matvare som kan endres, og kilden vises. Kassalapp er norsk, men krever en nøkkel som ikke kan ligge trygt i appen. Strekkode krever kamera og nytt bygg.
- **Matvaretabellen i en betalt app.** Mattilsynet ber om at tabellen oppgis som kilde, og sier at dataene kan lagres lokalt. Det står ingen egen lisens for API-et. Før Vane+ kommer, bør vi spørre matvaretabellen@mattilsynet.no om bruk i en app man betaler for.
- **Kategori i App Store:** Helse og trening i dag. Produktivitet er alternativet.

## Rekkefølge

Veikartet er [issue #4](https://github.com/egeiran/vane/issues/4), med en sjekkliste over alle issuene i den rekkefølgen de bør gjøres. 28. desember 2026 ble issuene ryddet: #13 ligger i #12, #16 i #17, og #18 og #20 i #43. #22 og #23 er parkert.

1. **Grunnmur:** test på ekte iPhone, språk (norsk og engelsk), valuta og ukestart, moduler.
2. **Neste**, i denne rekkefølgen (avgjort 28. desember 2026): få ut 1.0.2 og prøve påminnelsene i bakgrunnen (#14), planlegging (#40) og «Rett» (#41), iCloud (#11), Vane på nett (#42), koblinger (#43), resten av Penger, Mat og «Legg inn tidligere» (#33, #34, #36), og til slutt App Store-siden (#17) og Vane+ (#12). Planleggingen kommer før iCloud, så formatet for mål er bestemt før det synkes.
3. **Senere:** KI på telefonen (#22), Apple Watch (#23) og strekkode i Mat.

Dagbok og humør (#19) ble gjort tidligere, i samme runde som oppstarten. Kveldsvarselet er av som standard, og kommer hver kveld når det er på, som morgenvarselet.

Faste utgifter (#21) ble også gjort tidligere, 9. november 2026. De er en egen linje i Penger. Fra 23. november 2026 kan de tas med i månedens sum med en bryter (av som standard): trekkene som har gått ut, blir en egen rad i månedskortet, og et trekk som alt er logget som kjøp fra samme sted samme måned, telles ikke to ganger. Modulen ligger under Penger og er av til man slår den på. Varselet dagen før kommer kl. 09 og er av som standard. Den er gratis til Vane+ finnes, og #12 legger den bak Vane+ som i tabellen over.
Mat (#28) ble lagt til 13. november 2026, som en egen modul med fane. Den er laget for å få i seg nok protein, og følger de samme prinsippene som resten av appen:
- Protein har et fast mål i gram. Kalorier har ingen mål, bare en sum som kan skjules.
- Ingen snitt, ingen streaks og ingen rødfarge.
- Som for vanene kan i dag og i går endres, og eldre dager med «Rett».
- Varslene er av som standard.
- Det man spiser ofte, logges uten å åpne loggearket (#34, 28. desember 2026): «Som i går» på tomme måltider, hold inne + på I dag, og knappene «Som i går» og «Om 1 time» på måltidsvarselet. «Som i går» ser bare på dagen før, og legger aldri til i et måltid som har noe fra før.
- En protein-widget kommer med bygget i desember 2026 (#34). Den følger måltidet og logger med ett trykk. Snarveier og Apple Helse kommer senere. Avgjort 10. desember 2026: widgeten har én tilstand og ingen oppføring for i morgen, fordi iOS tegner en oppføring bare én gang og et trykk bare lagres i den som vises. Måltidet bytter derfor når iOS tegner den på nytt, litt etter måltidsskiftet. Dagsskiftet tar widgeten selv, uten å miste trykk fra dagen før.

UX-runden (#31) ble gjort 22.–23. november 2026, etter en gjennomgang med klikkbare forslag: sveip mellom dager og måneder, Uke/Måned/År i Oversikt, native headere og ark, hold-inne-menyer og sveip på rader, dra for å flytte, iOS sine tidsvelgere, rolige overganger, og en tydeligere Mat-side. Appen var da allerede i App Store, så skjermbildene der (#17) bør tas på nytt etter den.

Siden appen er i App Store, når «Send oppdatering» alle brukerne. En branch testes derfor med et bygg i TestFlight, og oppdateringen sendes fra `main`. Data som ligger på brukernes telefoner, må alltid kunne lastes etter en oppdatering.

Aksentfarge (9. desember 2026): tekst man trykker på (tekstknapper, «Legg til», headerknapper, fanelinja og velgerne) har en egen farge, salvie (`theme.accent`), så den skiller seg fra overskriftene. Navigasjonsrader med pil beholder vanlig tekstfarge, som i iOS Innstillinger.

**Sett** (avgjort 9. desember 2026): treningsloggen blir en egen søsken-app i et eget repo (`egeiran/sett`), ikke en modul i Vane. Den har sine egne faner (Logg, Rutiner, Statistikk, Profil), Live Activity og widgets, og testes i TestFlight før den eventuelt kommer i App Store. Den følger de samme prinsippene (ingen streaks eller feiring, data bare på telefonen). Senere kobles appene sammen gjennom Vane sin App Group (`group.no.egeiran.vane`): Sett skriver en liten fil med økter og kroppsvekt, og Vane kan huke av en vane når en økt (eller en valgt rutine) er gjort, vise økta på I dag og i Oversikt, og bruke vekten i proteinhjelperen. Vane trenger ikke nytt bygg for det.

**Sett-koblingen i Vane** (laget 9. desember 2026, venter på gjennomgang): modulen heter «Trening fra Sett» (`sett`) og er av til man slår den på. Raden i Innstillinger vises bare når Sett har skrevet fila si. En ja/nei-vane kan hukes av av Sett, for alle økter eller bare valgte rutiner. **Unntak fra «bare i dag og i går»:** Sett kan huke av eldre dager (en økt lagt inn i etterkant), innenfor de 400 dagene fila har og aldri før vanen fantes. Vane husker hvilke haker Sett satte (`settMarks`), så bare de tas bort hvis økta slettes, og en hake man selv tok bort, settes ikke på igjen. I dag viser et Trening-kort (dagens økter og en økt som pågår), og proteinhjelperen fylles med den nyeste kroppsvekten. Oversikt har et Trening-kort med dagene du trente (fylt eller tomt, uten mål).
