import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tr } from '@/i18n';
import { runningText, updateAction } from '@/lib/appUpdate';
import type { DateKey } from '@/lib/dates';
import { appVersion } from '@/lib/reviewPrompt';
import { useAppUpdate } from '@/lib/useAppUpdate';
import { useTheme } from '@/theme';

/** Nederst i Innstillinger: versjonen, hvilken oppdatering som kjører, og en knapp for den nyeste. */
export function VersionInfo({ today }: { today: DateKey }) {
  const t = useTheme();
  const app = useAppUpdate();
  const running = app && runningText(app.createdAt, app.embedded, today);
  return (
    <View style={styles.root}>
      <Text style={[styles.text, { color: t.sub }]}>{tr.settings.version(appVersion())}</Text>
      {running ? <Text style={[styles.text, { color: t.sub }]}>{running}</Text> : null}
      {app ? (
        <Pressable
          onPress={app.press}
          disabled={app.phase === 'busy'}
          accessibilityRole="button"
          accessibilityState={{ disabled: app.phase === 'busy', busy: app.phase === 'busy' }}
          accessibilityHint={app.phase === 'ready' ? tr.settings.applyUpdateHint : undefined}
          style={({ pressed }) => [styles.button, { opacity: pressed ? 0.5 : 1 }]}>
          <Text style={[styles.action, { color: app.phase === 'busy' ? t.sub : t.accent }]}>{updateAction(app.phase)}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', marginTop: 28, paddingHorizontal: 16, gap: 2 },
  text: { textAlign: 'center', fontSize: 13, lineHeight: 18 },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  action: { textAlign: 'center', fontSize: 15, fontWeight: '600' },
});
