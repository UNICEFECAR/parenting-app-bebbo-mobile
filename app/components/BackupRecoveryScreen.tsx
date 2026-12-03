import React, {useRef, useState} from 'react';
import {ActivityIndicator, Pressable, ScrollView, StatusBar, StyleSheet, Text, View} from 'react-native';
import {SafeAreaProvider, SafeAreaView, initialWindowMetrics} from 'react-native-safe-area-context';
import {useTranslation} from 'react-i18next';
import {appTheme} from '@styles/theme';
import {recoverPendingBackup} from '../services/backupRecovery';

const {colors, fonts} = appTheme;

export default function BackupRecoveryScreen({onComplete}: {onComplete: () => void}) {
  const {t} = useTranslation();
  const [action, setAction] = useState<'retry' | 'rollback' | null>(null);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);
  const busy = action !== null;
  const run = async (rollback: boolean) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setFailed(false);
    setAction(rollback ? 'rollback' : 'retry');
    try {
      await recoverPendingBackup(rollback);
      onComplete();
    } catch {
      inFlight.current = false;
      setAction(null);
      setFailed(true);
    }
  };

  // Recovery replaces the normal app tree, including its theme and safe-area providers.
  return <SafeAreaProvider initialMetrics={initialWindowMetrics} style={styles.screen}>
    <StatusBar barStyle="dark-content" />
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <View style={styles.badge} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text allowFontScaling={false} style={styles.badgeText}>!</Text>
          </View>
          <Text allowFontScaling accessibilityRole="header" style={styles.heading}>
            {String(t('backupRecoveryTitle', {defaultValue: t('generalErrorTitle')}))}
          </Text>
          <Text allowFontScaling style={styles.copy}>{String(t('backupRecoveryDescription'))}</Text>
          {failed && <Text allowFontScaling accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
            {String(t('generalError'))}
          </Text>}
          <View style={styles.actions}>
            <Pressable
              testID="backup-recovery-retry"
              accessibilityRole="button"
              accessibilityState={{disabled: busy, busy: action === 'retry'}}
              disabled={busy}
              style={({pressed}) => [styles.button, styles.primaryButton, (pressed || busy) && styles.dimmed]}
              onPress={() => {void run(false);}}>
              {action === 'retry' && <ActivityIndicator color={colors.PRIMARY_TEXTCOLOR} style={styles.spinner} />}
              <Text allowFontScaling style={styles.buttonText}>{String(t('retryRetryBtn'))}</Text>
            </Pressable>
            <Pressable
              testID="backup-recovery-rollback"
              accessibilityRole="button"
              accessibilityState={{disabled: busy, busy: action === 'rollback'}}
              disabled={busy}
              style={({pressed}) => [styles.button, styles.secondaryButton, (pressed || busy) && styles.dimmed]}
              onPress={() => {void run(true);}}>
              {action === 'rollback' && <ActivityIndicator color={colors.PRIMARY_COLOR} style={styles.spinner} />}
              <Text allowFontScaling style={[styles.buttonText, styles.secondaryText]}>{String(t('backupKeepPrevious'))}</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  </SafeAreaProvider>;
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.PRIMARY_REDESIGN_COLOR},
  content: {flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 40},
  card: {width: '100%', maxWidth: 480, backgroundColor: colors.SECONDARY_TEXTCOLOR, borderRadius: 16, padding: 24},
  badge: {alignSelf: 'center', width: 72, height: 72, borderRadius: 36, backgroundColor: colors.PRIMARY_TINTCOLOR, alignItems: 'center', justifyContent: 'center', marginBottom: 24},
  badgeText: {fontFamily: fonts.ROBOTO_BOLD, fontSize: 36, color: colors.PRIMARY_COLOR},
  heading: {fontFamily: fonts.ROBOTO_BOLD, fontSize: 26, lineHeight: 34, color: colors.PRIMARY_COLOR, textAlign: 'center', marginBottom: 16},
  copy: {fontFamily: fonts.ROBOTO_REGULAR, fontSize: 16, lineHeight: 26, color: colors.PRIMARY_RE_TEXTCOLOR, textAlign: 'center'},
  error: {fontFamily: fonts.ROBOTO_REGULAR, fontSize: 16, lineHeight: 24, color: colors.PRIMARY_RE_TEXTCOLOR, textAlign: 'center', backgroundColor: colors.LIGHTSHADE_COLOR, borderRadius: 8, padding: 12, marginTop: 20},
  actions: {marginTop: 28, gap: 12},
  button: {minHeight: 52, borderRadius: 4, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'center', alignItems: 'center'},
  primaryButton: {backgroundColor: colors.SECONDARY_COLOR, borderWidth: 2, borderColor: colors.SECONDARY_COLOR},
  secondaryButton: {backgroundColor: colors.SECONDARY_TEXTCOLOR, borderWidth: 2, borderColor: colors.PRIMARY_COLOR},
  buttonText: {flexShrink: 1, fontFamily: fonts.ROBOTO_BOLD, fontSize: 16, lineHeight: 24, color: colors.PRIMARY_TEXTCOLOR, textAlign: 'center'},
  secondaryText: {color: colors.PRIMARY_COLOR},
  spinner: {marginEnd: 10},
  dimmed: {opacity: 0.6},
});
