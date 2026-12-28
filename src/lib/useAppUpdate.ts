import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { updatePhase, type AppUpdate } from './appUpdate';

/**
 * Oppdateringen som kjører, og om det finnes en nyere. Appen henter selv den nyeste når den starter
 * (`checkAutomatically`), men tar den ikke i bruk før neste start. Her kan man gjøre det med en gang.
 * Den starter aldri på nytt av seg selv: man kan ha begynt å skrive noe mens den hentes.
 * Null under utvikling, der oppdateringer ikke finnes.
 */
export function useAppUpdate(): AppUpdate | null {
  const { currentlyRunning, isUpdatePending, isChecking, isDownloading } = Updates.useUpdates();
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<'none' | 'failed' | null>(null);

  // Et gammelt «Ingen ny oppdatering» skal ikke bli stående når man kommer tilbake.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setResult(null));
    return () => sub.remove();
  }, []);

  if (__DEV__ || !Updates.isEnabled) return null;

  const phase = updatePhase({ pending: isUpdatePending, busy: working || isChecking || isDownloading, result });

  const press = async () => {
    if (phase === 'busy') return;
    setWorking(true);
    setResult(null);
    try {
      if (phase === 'ready') {
        await Updates.reloadAsync();
      } else {
        const found = await Updates.checkForUpdateAsync();
        // Når den er hentet, blir `isUpdatePending` sann, og knappen blir «Ta i bruk».
        if (found.isAvailable || found.isRollBackToEmbedded) await Updates.fetchUpdateAsync();
        else setResult('none');
      }
    } catch {
      setResult('failed');
    }
    setWorking(false);
  };

  return { createdAt: currentlyRunning.createdAt ?? null, embedded: currentlyRunning.isEmbeddedLaunch, phase, press };
}
