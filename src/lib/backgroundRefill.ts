import * as BackgroundTask from 'expo-background-task';
import Storage from 'expo-sqlite/kv-store';
import * as TaskManager from 'expo-task-manager';

import { useFood } from './foodStore';
import { useMoney } from './moneyStore';
import { hasPermission, syncNotificationsNow } from './notifications';
import { syncSett } from './settStore';
import { getData, useStore } from './store';
import { syncWidgets } from './widgetSync';

/**
 * Påminnelsene legges inn noen dager fram, fordi iOS bare holder 64 varsler (`reminders.ts`). Denne
 * oppgaven legger dem inn på nytt mens appen er lukket, så de fortsetter selv om Vane ikke åpnes
 * (#14). iOS bestemmer selv når den kjører, oftest om natten mens telefonen lader, og kan la være.
 *
 * Oppgaven må defineres før appen starter, også når iOS starter appen bare for å kjøre den. Derfor
 * importeres denne fila fra `index.ts`, ikke fra en skjerm.
 */
export const REFILL_TASK = 'vane-refill-reminders';

/** Når oppgaven sist la inn påminnelsene (ISO-tekst). Ikke en del av dataene eller sikkerhetskopien. */
export const LAST_REFILL_KEY = 'vane-background-refill';

/** iOS ser på dette som tidligst neste gang, ikke som et løfte. */
const INTERVAL_MINUTES = 12 * 60;

/** Så lenge oppgaven venter på at dataene er lest inn, før den gir opp. */
const HYDRATE_TIMEOUT_MS = 5000;

const listeners = new Set<() => void>();

/** Sier fra når tidspunktet er skrevet eller glemt, så Innstillinger kan vise det nye. */
export function onRefillChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function changed() {
  listeners.forEach((fn) => fn());
}

type Persisted = { persist: { hasHydrated(): boolean; onFinishHydration(fn: () => void): () => void } };

function hydrated(store: Persisted): Promise<boolean> {
  if (store.persist.hasHydrated()) return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      unsubscribe();
      resolve(false);
    }, HYDRATE_TIMEOUT_MS);
    const unsubscribe = store.persist.onFinishHydration(() => {
      clearTimeout(timer);
      unsubscribe();
      resolve(true);
    });
  });
}

/**
 * Det oppgaven gjør: venter på at dataene er lest inn, leser øktene fra Sett (en vane Sett har huket
 * av, skal ikke få påminnelse), leser trykkene i widgetene og gir dem en ny dag (#34: et forslag lagt
 * inn i protein-widgeten skal ikke gi matvarsel), og legger inn varslene på nytt. Gjør ingenting hvis dataene ikke ble
 * lest (da ser appen ny ut, og varslene ville blitt slettet), oppstarten ikke er fullført eller
 * appen ikke har lov til å sende varsler.
 */
export async function refillInBackground(now: () => Date = () => new Date()): Promise<boolean> {
  const ready = await Promise.all([hydrated(useStore), hydrated(useMoney), hydrated(useFood)]);
  if (ready.includes(false)) return false;
  if (!getData().settings.onboarded || !(await hasPermission())) return false;
  try {
    syncSett();
  } catch {
    // Uten øktene fra Sett blir påminnelsene likevel lagt inn.
  }
  try {
    await syncWidgets();
  } catch {
    // Widgetene får dagen neste gang appen åpnes.
  }
  await syncNotificationsNow();
  Storage.setItemSync(LAST_REFILL_KEY, now().toISOString());
  changed();
  return true;
}

TaskManager.defineTask(REFILL_TASK, async () => {
  try {
    await refillInBackground();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/**
 * Melder oppgaven på når appen har lov til å sende varsler, og av ellers, så iOS ikke vekker appen
 * for ingenting. Uten lov glemmes også tidspunktet, så Innstillinger ikke viser et gammelt.
 * Kalles ved oppstart og når appen kommer tilbake (lov kan endres i Innstillinger på telefonen).
 */
export async function syncBackgroundRefill(permitted: boolean): Promise<void> {
  try {
    if (permitted) {
      await BackgroundTask.registerTaskAsync(REFILL_TASK, { minimumInterval: INTERVAL_MINUTES });
    } else {
      Storage.removeItemSync(LAST_REFILL_KEY);
      changed();
      await BackgroundTask.unregisterTaskAsync(REFILL_TASK);
    }
  } catch {
    // Simulatoren har ingen bakgrunnsoppgaver: der fylles påminnelsene på når appen åpnes, som før.
    // Eldre bygg uten modulen ville feilet allerede ved import. De får ikke denne koden fordi
    // `runtimeVersion` (fingerprint) endres med native pakker. Behold den policyen.
  }
}

/** Når oppgaven sist la inn påminnelsene, eller null. */
export function lastBackgroundRefill(): string | null {
  try {
    return Storage.getItemSync(LAST_REFILL_KEY);
  } catch {
    return null;
  }
}
