import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { appear, disappear, reflow } from '@/components/motion';
import { TimeField } from '@/components/TimeField';
import { Card, Row, SectionLabel, Segmented, SwitchRow } from '@/components/ui';
import { tr } from '@/i18n';
import { lastBackgroundRefill, onRefillChange } from '@/lib/backgroundRefill';
import { currentGoal, wantsFoodReminders } from '@/lib/food';
import { useFood } from '@/lib/foodStore';
import { mainCurrency } from '@/lib/money';
import { useMoney } from '@/lib/moneyStore';
import { permissionStatus, requestPermission, scheduleNotificationSync, sendTestNotification, type PermissionStatus } from '@/lib/notifications';
import { backgroundRefillText, wantsEvening } from '@/lib/reminders';
import { WRITE_REVIEW_URL } from '@/lib/review';
import { appVersion } from '@/lib/reviewPrompt';
import { useSett } from '@/lib/settStore';
import { useStore } from '@/lib/store';
import { useToday } from '@/lib/useToday';
import { useTheme } from '@/theme';

function usePermission() {
  const [status, setStatus] = useState<PermissionStatus | null>(null);
  useEffect(() => {
    const check = () => permissionStatus().then(setStatus);
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, []);
  return [status, () => permissionStatus().then(setStatus)] as const;
}

/** Når påminnelsene sist ble lagt inn i bakgrunnen. Leses på nytt når appen kommer tilbake. */
function useLastRefill() {
  const [at, setAt] = useState(lastBackgroundRefill);
  useEffect(() => {
    const read = () => setAt(lastBackgroundRefill());
    const sub = AppState.addEventListener('change', (s) => s === 'active' && read());
    // Slås varsler av på telefonen, glemmes tidspunktet først etter at appen har sjekket lov.
    const off = onRefillChange(read);
    return () => {
      sub.remove();
      off();
    };
  }, []);
  return at;
}

export default function SettingsScreen() {
  const t = useTheme();
  const settings = useStore((s) => s.settings);
  const habitCount = useStore((s) => s.habits.length);
  const update = useStore((s) => s.updateSettings);
  const currency = useMoney((s) => mainCurrency(s));
  const goal = useFood((s) => currentGoal(s));
  const showKcal = useFood((s) => s.showKcal);
  const setShowKcal = useFood((s) => s.setShowKcal);
  const foodEvening = useFood((s) => s.eveningEnabled);
  const foodEveningTime = useFood((s) => s.eveningTime);
  const setFoodEvening = useFood((s) => s.setEvening);
  const foodReminders = useFood((s) => wantsFoodReminders(s, settings));
  const settFound = useSett((s) => s.file !== null);
  const [permission, recheck] = usePermission();
  const lastRefill = useLastRefill();
  const today = useToday();
  const refillText = settings.remindersEnabled ? backgroundRefillText(lastRefill, today) : null;
  // Banneret vises bare når et varsel er slått på, men ikke kan komme.
  const wantsNotifications =
    settings.morningEnabled || settings.remindersEnabled || settings.modules.money || wantsEvening(settings) || foodReminders;

  const enable = async (patch: Parameters<typeof update>[0]) => {
    update(patch);
    if (Object.values(patch).includes(true)) {
      await requestPermission();
      recheck();
    }
  };

  const enableFoodEvening = async (on: boolean) => {
    setFoodEvening({ eveningEnabled: on });
    if (on) {
      await requestPermission();
      recheck();
    }
  };

  const test = async () => {
    const ok = await sendTestNotification();
    if (ok) Alert.alert(tr.settings.testSent, tr.settings.testSentBody);
    else recheck();
  };

  // Har iOS ikke spurt ennå (for eksempel etter «Ikke nå» i oppstarten), spør vi her. Har brukeren
  // sagt nei, finnes bryteren bare i Innstillinger på telefonen.
  const fixPermission = async () => {
    if (permission === 'ask') {
      if (await requestPermission()) scheduleNotificationSync(0);
      recheck();
    } else Linking.openSettings();
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
        {tr.settings.title}
      </Text>

      {(permission === 'ask' || permission === 'denied') && wantsNotifications ? (
        <Pressable onPress={fixPermission} accessibilityRole="button" style={[styles.warning, { backgroundColor: t.card }]}>
          <Icon name="bell.slash" size={18} color={t.sub} />
          <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: t.text }}>
            {permission === 'ask' ? tr.settings.notificationsAsk : tr.settings.notificationsOff}
          </Text>
        </Pressable>
      ) : null}

      <Animated.View layout={reflow} style={styles.section}>
        <SectionLabel>{tr.settings.morning}</SectionLabel>
        <Card style={{ overflow: 'hidden' }}>
          <SwitchRow first label={tr.settings.morningNotification} value={settings.morningEnabled} onChange={(v) => enable({ morningEnabled: v })} />
          {settings.morningEnabled ? (
            <Animated.View entering={appear} exiting={disappear}>
              <Row>
                <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{tr.settings.time}</Text>
                <TimeField value={settings.morningTime} min="04:00" max="12:00" label={tr.settings.time} onChange={(v) => update({ morningTime: v })} />
              </Row>
              <Text style={[styles.help, { color: t.sub, borderTopColor: t.separator }]}>{tr.settings.morningHelp}</Text>
            </Animated.View>
          ) : null}
        </Card>
      </Animated.View>

      <Animated.View layout={reflow} style={styles.section}>
        <SectionLabel>{tr.settings.habits}</SectionLabel>
        <Card style={{ overflow: 'hidden' }}>
          {/* Alle vanene, og rekkefølgen på I dag. */}
          <Pressable onPress={() => router.push('/habits')} accessibilityRole="button" accessibilityLabel={`${tr.habits.pageTitle}: ${habitCount}`}>
            <Row first>
              <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{tr.habits.pageTitle}</Text>
              <Text style={{ fontSize: 16, color: t.sub }}>{habitCount}</Text>
              <Icon name="chevron.right" size={14} color={t.sub} />
            </Row>
          </Pressable>
          <SwitchRow label={tr.settings.reminders} value={settings.remindersEnabled} onChange={(v) => enable({ remindersEnabled: v })} />
          <View style={[styles.block, { borderTopColor: t.separator }]}>
            <Text style={{ fontSize: 16, color: t.text }}>{tr.settings.weekStart}</Text>
            <Segmented
              label={tr.settings.weekStart}
              value={settings.weekStart ?? 'phone'}
              onChange={(v) => update({ weekStart: v === 'phone' ? null : v })}
              options={[
                { value: 'phone', label: tr.settings.phone },
                { value: 'mon', label: tr.settings.monday },
                { value: 'sun', label: tr.settings.sunday },
              ]}
            />
          </View>
        </Card>
        <Text style={[styles.footnote, { color: t.sub }]}>{tr.settings.remindersHelp}</Text>
        {refillText ? <Text style={[styles.footnote, { color: t.sub }]}>{refillText}</Text> : null}
      </Animated.View>

      <Animated.View layout={reflow} style={styles.section}>
        <SectionLabel>{tr.settings.modules}</SectionLabel>
        <Card style={{ overflow: 'hidden' }}>
          <SwitchRow first label={tr.settings.moneyModule} value={settings.modules.money} onChange={(money) => update({ modules: { ...settings.modules, money } })} />
          {/* Faste utgifter ligger i Penger, så bryteren er bare her når Penger er på. */}
          {settings.modules.money ? (
            <SwitchRow
              label={tr.settings.recurringModule}
              value={settings.modules.recurring}
              onChange={(recurring) => update({ modules: { ...settings.modules, recurring } })}
            />
          ) : null}
          <SwitchRow label={tr.settings.journalModule} value={settings.modules.journal} onChange={(journal) => update({ modules: { ...settings.modules, journal } })} />
          <SwitchRow label={tr.settings.foodModule} value={!!settings.modules.food} onChange={(food) => update({ modules: { ...settings.modules, food } })} />
          {/* Bare når Sett har skrevet fila si (eller modulen allerede er på). */}
          {settFound || settings.modules.sett ? (
            <SwitchRow label={tr.settings.settModule} value={!!settings.modules.sett} onChange={(sett) => update({ modules: { ...settings.modules, sett } })} />
          ) : null}
        </Card>
        <Text style={[styles.footnote, { color: t.sub }]}>{tr.settings.modulesHelp}</Text>
        {settFound || settings.modules.sett ? <Text style={[styles.footnote, { color: t.sub }]}>{tr.settings.settModuleHelp}</Text> : null}
      </Animated.View>

      {settings.modules.journal ? (
        <Animated.View layout={reflow} style={styles.section}>
          <SectionLabel>{tr.settings.journal}</SectionLabel>
          <Card style={{ overflow: 'hidden' }}>
            <SwitchRow first label={tr.settings.eveningNotification} value={settings.eveningEnabled} onChange={(v) => enable({ eveningEnabled: v })} />
            {settings.eveningEnabled ? (
              <Animated.View entering={appear} exiting={disappear}>
                <Row>
                  <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{tr.settings.time}</Text>
                  <TimeField value={settings.eveningTime} min="17:00" max="23:45" label={tr.settings.time} onChange={(v) => update({ eveningTime: v })} />
                </Row>
                <Text style={[styles.help, { color: t.sub, borderTopColor: t.separator }]}>{tr.settings.eveningHelp}</Text>
              </Animated.View>
            ) : null}
          </Card>
        </Animated.View>
      ) : null}

      {settings.modules.food ? (
        <Animated.View layout={reflow} style={styles.section}>
          <SectionLabel>{tr.settings.food}</SectionLabel>
          <Card style={{ overflow: 'hidden' }}>
            <Pressable onPress={() => router.push('/food-goal')} accessibilityRole="button">
              <Row first>
                <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{tr.settings.proteinGoal}</Text>
                <Text style={{ fontSize: 16, color: t.sub }}>{goal ? tr.settings.goalValue(goal) : tr.settings.notSet}</Text>
                <Icon name="chevron.right" size={14} color={t.sub} />
              </Row>
            </Pressable>
            <SwitchRow label={tr.settings.showKcal} value={showKcal} onChange={setShowKcal} />
            <Pressable onPress={() => router.push('/meals')} accessibilityRole="button">
              <Row>
                <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{tr.settings.meals}</Text>
                <Icon name="chevron.right" size={14} color={t.sub} />
              </Row>
            </Pressable>
            <Pressable onPress={() => router.push('/foods')} accessibilityRole="button">
              <Row>
                <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{tr.food.foodsAndDishes}</Text>
                <Icon name="chevron.right" size={14} color={t.sub} />
              </Row>
            </Pressable>
          </Card>
          <Card style={{ overflow: 'hidden' }}>
            <SwitchRow first label={tr.settings.foodEvening} value={foodEvening} onChange={enableFoodEvening} />
            {foodEvening ? (
              <Animated.View entering={appear} exiting={disappear}>
                <Row>
                  <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{tr.settings.time}</Text>
                  <TimeField value={foodEveningTime} min="12:00" max="23:45" label={tr.settings.time} onChange={(v) => setFoodEvening({ eveningTime: v })} />
                </Row>
              </Animated.View>
            ) : null}
            <Text style={[styles.help, { color: t.sub, borderTopColor: t.separator }]}>{tr.settings.foodEveningHelp}</Text>
          </Card>
          <Text style={[styles.footnote, { color: t.sub }]}>{tr.food.source}</Text>
        </Animated.View>
      ) : null}

      {settings.modules.money ? (
        <Animated.View layout={reflow} style={styles.section}>
          <SectionLabel>{tr.settings.money}</SectionLabel>
          <Card style={{ overflow: 'hidden' }}>
            <Pressable onPress={() => router.push('/categories')} accessibilityRole="button">
              <Row first>
                <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{tr.settings.categories}</Text>
                <Icon name="chevron.right" size={14} color={t.sub} />
              </Row>
            </Pressable>
            <Pressable onPress={() => router.push('/currency')} accessibilityRole="button" accessibilityLabel={`${tr.settings.currency}: ${currency}`}>
              <Row>
                <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{tr.settings.currency}</Text>
                <Text style={{ fontSize: 16, color: t.sub }}>{currency}</Text>
                <Icon name="chevron.right" size={14} color={t.sub} />
              </Row>
            </Pressable>
            <Pressable onPress={() => router.push('/money-setup')} accessibilityRole="button">
              <Row>
                <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{tr.settings.applePay}</Text>
                <Icon name="chevron.right" size={14} color={t.sub} />
              </Row>
            </Pressable>
          </Card>
        </Animated.View>
      ) : null}

      <Animated.View layout={reflow} style={styles.section}>
        <SectionLabel>{tr.backup.title}</SectionLabel>
        <Card style={{ overflow: 'hidden' }}>
          <Pressable onPress={() => router.push('/data')} accessibilityRole="button">
            <Row first>
              <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{tr.backup.settingsRow}</Text>
              <Icon name="chevron.right" size={14} color={t.sub} />
            </Row>
          </Pressable>
        </Card>
      </Animated.View>

      <Animated.View layout={reflow} style={styles.section}>
        <Card style={{ overflow: 'hidden' }}>
          <Pressable onPress={test} accessibilityRole="button">
            <Row first>
              <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{tr.settings.sendTest}</Text>
              <Icon name="chevron.right" size={14} color={t.sub} />
            </Row>
          </Pressable>
          {/* Åpner skrivefeltet for en vurdering i App Store direkte. */}
          <Pressable onPress={() => Linking.openURL(WRITE_REVIEW_URL).catch(() => {})} accessibilityRole="link">
            <Row>
              <Text style={{ flex: 1, fontSize: 16, color: t.text }}>{tr.settings.rateApp}</Text>
              <Icon name="arrow.up.right" size={14} color={t.sub} />
            </Row>
          </Pressable>
        </Card>
      </Animated.View>

      <Text style={[styles.version, { color: t.sub }]}>{tr.settings.version(appVersion())}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 8, paddingBottom: 40 },
  title: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.5, paddingHorizontal: 20, paddingBottom: 6 },
  warning: { marginHorizontal: 16, marginTop: 12, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  section: { paddingHorizontal: 16, paddingTop: 20, gap: 8 },
  help: { fontSize: 14, lineHeight: 20, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, borderTopWidth: StyleSheet.hairlineWidth },
  footnote: { fontSize: 13, lineHeight: 18, paddingHorizontal: 4 },
  block: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, gap: 10, borderTopWidth: StyleSheet.hairlineWidth },
  version: { textAlign: 'center', fontSize: 13, marginTop: 28 },
});
