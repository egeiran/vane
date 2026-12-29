import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { clearOldCopy } from './beforeImport';
import { syncBackgroundRefill } from './backgroundRefill';
import {
  configureNotifications,
  handleNotificationResponse,
  hasPermission,
  scheduleNotificationSync,
  syncNotificationsNow,
} from './notifications';
import { useFood } from './foodStore';
import { useMoney } from './moneyStore';
import { dismissResolvedNotifications, syncPurchaseNative, usePurchaseIntents } from './purchases';
import { cancelReviewCheck, noteActivity, scheduleReviewCheck } from './reviewPrompt';
import { applySettNow, syncSett } from './settStore';
import { useStore } from './store';
import { listenToWidgetTaps, scheduleSyncWidgets, syncWidgets } from './widgetSync';

/**
 * Alt som skjer i bakgrunnen mens appen kjører: varsler, svar på varsler, kjøp fra Snarveier og
 * synk med widgetene.
 */
export function useAppEffects() {
  usePurchaseIntents();

  useEffect(() => {
    // Øktene fra Sett: leses før widgetene synkes, så en vane Sett huket av, er med der også. (I
    // nettleseren fra `localStorage`, til skjermbilder, se `settFile.web.ts`.)
    syncSett();
    clearOldCopy(new Date());
    if (Platform.OS === 'web') return;

    configureNotifications();
    syncPurchaseNative();
    const responseSub = Notifications.addNotificationResponseReceivedListener(handleNotificationResponse);
    const last = Notifications.getLastNotificationResponse();
    if (last) {
      // Åpnet fra et varsel: brukeren er midt i noe, så vi spør ikke om en vurdering nå.
      noteActivity();
      handleNotificationResponse(last);
      Notifications.clearLastNotificationResponse();
    }

    // Appen spør ikke om lov til varsler her. Det gjør oppstarten, etter en forklaring, eller
    // Innstillinger når et varsel slås på.
    syncWidgets().finally(() => {
      syncNotificationsNow().catch(() => {});
    });
    // Påminnelsene fylles på i bakgrunnen når appen ikke åpnes (#14).
    hasPermission().then(syncBackgroundRefill, () => {});
    scheduleReviewCheck();

    const unsubscribe = useStore.subscribe((state, prev) => {
      if (state.journal !== prev.journal || state.weekGoals !== prev.weekGoals) noteActivity();
      // En vane ble koblet til Sett, eller modulen slått på: bruk øktene med en gang.
      if (state.habits !== prev.habits || state.settings.modules.sett !== prev.settings.modules.sett) applySettNow();
      if (
        state.habits === prev.habits &&
        state.logs === prev.logs &&
        state.goals === prev.goals &&
        state.goalsSkipped === prev.goalsSkipped &&
        state.settings === prev.settings
      )
        return;
      noteActivity();
      scheduleSyncWidgets();
      scheduleNotificationSync();
      // Penger slått av eller på: Swift skal vite om det skal sendes kjøpsvarsler.
      if (state.settings.modules !== prev.settings.modules) syncPurchaseNative();
    });

    const unsubscribeMoney = useMoney.subscribe((state, prev) => {
      // Swift trenger kategoriene, stedene og hovedvalutaen for å lage kjøpsvarselet.
      if (state.categories !== prev.categories || state.merchants !== prev.merchants || state.currency !== prev.currency) {
        syncPurchaseNative();
      }
      if (state.purchases !== prev.purchases) {
        // Knappene i varselet (de mest brukte kategoriene) og kjedene regnes ut fra kjøpene.
        // Ingenting sendes når det ikke er endret.
        syncPurchaseNative();
        noteActivity();
        dismissResolvedNotifications(prev, state);
        scheduleSyncWidgets();
      }
      // Varslene dagen før faste utgifter.
      if (state.recurring !== prev.recurring) scheduleNotificationSync();
    });

    const unsubscribeFood = useFood.subscribe((state, prev) => {
      if (state.entries !== prev.entries) noteActivity();
      // Protein-widgeten: summen, målet og forslagene (som kommer fra matvarene og rettene).
      if (
        state.entries !== prev.entries ||
        state.goals !== prev.goals ||
        state.meals !== prev.meals ||
        state.foods !== prev.foods ||
        state.dishes !== prev.dishes
      ) {
        scheduleSyncWidgets();
      }
      // Kveldssjekken og måltidsvarslene regnes ut fra det som er logget.
      if (
        state.entries !== prev.entries ||
        state.goals !== prev.goals ||
        state.meals !== prev.meals ||
        state.eveningEnabled !== prev.eveningEnabled ||
        state.eveningTime !== prev.eveningTime
      ) {
        scheduleNotificationSync();
      }
    });

    let appState = AppState.currentState;
    const appStateSub = AppState.addEventListener('change', (status) => {
      const fromBackground = appState === 'background';
      appState = status;
      if (status === 'active') {
        syncSett();
        // De 90 dagene bak knappene i kjøpsvarselet flytter seg med datoen.
        syncPurchaseNative();
        syncWidgets().finally(() => scheduleNotificationSync(0));
        // Lov til varsler kan være endret i Innstillinger på telefonen.
        hasPermission().then(syncBackgroundRefill, () => {});
        // Bare når appen åpnes igjen, ikke etter en systemdialog eller Kontrollsenter.
        if (fromBackground) scheduleReviewCheck();
      } else if (status === 'background') {
        cancelReviewCheck();
        // Send siste endring før appen legges bort, så widgeten viser det du nettopp gjorde.
        syncWidgets();
      }
    });

    const stopWidgetTaps = listenToWidgetTaps();

    return () => {
      responseSub.remove();
      unsubscribe();
      unsubscribeMoney();
      unsubscribeFood();
      appStateSub.remove();
      stopWidgetTaps();
    };
  }, []);
}
