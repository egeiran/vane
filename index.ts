// Inngangen til appen. Expo Router starter appen, og bakgrunnsoppgaven som fyller på påminnelsene
// defineres med en gang etterpå, før iOS kan be om å kjøre den. Det må skje her og ikke i en skjerm,
// fordi iOS kan starte appen bare for å kjøre oppgaven (se `src/lib/backgroundRefill.ts`).
import 'expo-router/entry';

import './src/lib/backgroundRefill';
