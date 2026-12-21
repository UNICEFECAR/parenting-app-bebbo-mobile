import {clearBackupPreviews} from '../services/backupPreview';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {AppState, Modal, View, Text, TextInput, Pressable, ScrollView, KeyboardAvoidingView, Keyboard, Platform, StyleSheet, ActivityIndicator} from 'react-native';
import type {TextInputInstance} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {appTheme} from '@styles/theme';
import {useTranslation} from 'react-i18next';
import PassphraseVisibilityIcon from './shared/PassphraseVisibilityIcon';
import {BackupPasswordMode, BackupPasswordResult, installBackupPasswordHandler, subscribeBackupBusy} from '../services/backupPassword';
import {validBackupPassword, validBackupUnlockPassword} from '../services/protectedBackupCipher';
const {colors, fonts} = appTheme;
const cancelled: BackupPasswordResult = {protection: 'cancel'};

export default function BackupPasswordPrompt() {
  const {t} = useTranslation();
  const [busy, setBusy] = useState(false);
  useEffect(() => subscribeBackupBusy(setBusy), []);
  const [mode, setMode] = useState<BackupPasswordMode | null>(null);
  const [protection, setProtection] = useState<'passphrase' | 'none'>('passphrase');
  const [password, setPassword] = useState(''), [repeat, setRepeat] = useState('');
  const repeatInput = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState<'password' | 'repeat' | null>(null);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [repeatVisible, setRepeatVisible] = useState(false);
  const resetFields = useCallback(() => {
    setPassword(''); setRepeat(''); setFocused(null);
    setPasswordTouched(false); setPasswordVisible(false); setRepeatVisible(false);
  }, []);
  const dismissed = useRef<(() => void) | null>(null);
  const resolver = useRef<((value: BackupPasswordResult) => void) | null>(null);
  const finish = useCallback((value: BackupPasswordResult) => {
    const resolve = resolver.current; if (!resolve) return; resolver.current = null;
    Keyboard.dismiss();
    resetFields(); setMode(null);
    if (Platform.OS === 'ios') dismissed.current = () => resolve?.(value);
    else resolve?.(value);
  }, [resetFields]);
  useEffect(() => {
    const uninstall = installBackupPasswordHandler(next => new Promise(resolve => {
      resolver.current?.(cancelled); resolver.current = resolve;
      resetFields(); setProtection('passphrase'); setMode(next);
    }));
    const state = AppState.addEventListener('change', value => {
      if (value !== 'active') finish(cancelled);
      // iOS also becomes inactive for system permission dialogs. That is not
      // the user leaving the app and must not invalidate an import preview.
      if (value === 'background') clearBackupPreviews();
    });
    return () => {uninstall(); state.remove(); resolver.current?.(cancelled); resolver.current = null; dismissed.current?.(); dismissed.current = null;};
  }, [finish, resetFields]);
  const label = (key: string) => String(t(key));
  const ready = mode === 'create'
    ? protection === 'none' || (validBackupPassword(password) && password === repeat)
    : validBackupUnlockPassword(password);
  const passwordTooShort = mode === 'create' && passwordTouched && password.length > 0 && !validBackupPassword(password);
  const passwordsDiffer = mode === 'create' && repeat.length > 0 && password !== repeat;
  const submit = () => {
    if (!ready) return;
    finish(mode === 'create' && protection === 'none' ? {protection: 'none'} : {protection: 'passphrase', passphrase: password});
  };
  const chooseProtection = (next: 'passphrase' | 'none') => {
    if (next === protection) return;
    Keyboard.dismiss(); resetFields(); setProtection(next);
  };

  return <>
    {busy && <View style={styles.busyOverlay} accessibilityViewIsModal>
      <ActivityIndicator size="large" color={colors.PRIMARY_COLOR} />
    </View>}
    <Modal visible={mode !== null} transparent animationType="none"
      onDismiss={() => {const done=dismissed.current;dismissed.current=null;done?.();}}
      onRequestClose={() => finish(cancelled)}>
      {/* The modal can remain full-height on Android with edge-to-edge enabled.
          Keep its scroll viewport above the keyboard on both platforms. */}
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <SafeAreaView style={styles.safeArea}>
          <ScrollView style={styles.viewport} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <View style={styles.card} accessibilityViewIsModal>
              <Text allowFontScaling accessibilityRole="header" style={styles.heading}>
                {label(mode === 'create' ? 'exportText' : 'importText')}
              </Text>
              {mode === 'create' && <View style={styles.choices}>
                {(['passphrase', 'none'] as const).map(choice => <Pressable key={choice}
                  testID={`backup-protection-${choice}`} accessibilityRole="radio"
                  accessibilityState={{checked: protection === choice}}
                  style={[styles.choice, protection === choice && styles.selectedChoice]}
                  onPress={() => chooseProtection(choice)}>
                  <View style={[styles.radio, protection === choice && styles.selectedRadio]}>
                    {protection === choice && <View style={styles.radioDot} />}
                  </View>
                  <Text allowFontScaling style={styles.choiceText}>
                    {label(choice === 'passphrase' ? 'backupProtectWithPassphrase' : 'backupWithoutPassphrase')}
                  </Text>
                </Pressable>)}
              </View>}
              <Text allowFontScaling style={[styles.copy, mode === 'create' && protection === 'none' && styles.notice]}>
                {label(mode === 'create' ? protection === 'none' ? 'backupUnprotectedWarning' : 'backupPassphraseHelp' : 'backupUnlockPassphraseHelp')}
              </Text>
              {(mode === 'unlock' || protection === 'passphrase') && <>
              <View style={styles.field}>
                <Text allowFontScaling style={styles.label}>{label('backupPassphrase')}</Text>
                <View style={[styles.inputContainer, focused === 'password' && styles.focusedInput, passwordTooShort && styles.invalidInput]}>
                <TextInput allowFontScaling testID="backup-passphrase-entry"
                  style={styles.input}
                  accessibilityLabel={label('backupPassphrase')} accessibilityHint={passwordTooShort ? label('backupPassphraseTooShort') : undefined}
                  secureTextEntry={!passwordVisible} autoCapitalize="none" autoCorrect={false} autoComplete="off" textContentType="none"
                  selectionColor={colors.PRIMARY_COLOR} underlineColorAndroid="transparent" maxLength={1024}
                  returnKeyType={mode === 'create' ? 'next' : 'done'} submitBehavior={mode === 'create' ? 'submit' : 'blurAndSubmit'}
                  onFocus={() => setFocused('password')}
                  onBlur={() => {setFocused(null);setPasswordTouched(true);}}
                  onSubmitEditing={() => {if (mode === 'create') repeatInput.current?.focus(); else submit();}}
                  value={password} onChangeText={setPassword} />
                  <Pressable testID="backup-passphrase-visibility" accessibilityRole="button"
                    accessibilityLabel={`${label(passwordVisible ? 'backupHidePassphrase' : 'backupShowPassphrase')}: ${label('backupPassphrase')}`}
                    style={styles.visibilityButton} onPress={() => setPasswordVisible(value => !value)}>
                    <PassphraseVisibilityIcon visible={passwordVisible} color={colors.PRIMARY_COLOR} />
                  </Pressable>
                </View>
                {passwordTooShort && <Text allowFontScaling accessibilityLiveRegion="polite" style={styles.error}>
                  {label('backupPassphraseTooShort')}
                </Text>}
              </View>
              {mode === 'create' && <View style={styles.field}>
                <Text allowFontScaling style={styles.label}>{label('backupRepeatPassphrase')}</Text>
                <View style={[styles.inputContainer, focused === 'repeat' && styles.focusedInput, passwordsDiffer && styles.invalidInput]}>
                <TextInput ref={repeatInput} allowFontScaling testID="backup-passphrase-repeat"
                  style={styles.input}
                  accessibilityLabel={label('backupRepeatPassphrase')} accessibilityHint={passwordsDiffer ? label('backupPassphraseMismatch') : undefined}
                  secureTextEntry={!repeatVisible} autoCapitalize="none" autoCorrect={false} autoComplete="off" textContentType="none"
                  selectionColor={colors.PRIMARY_COLOR} underlineColorAndroid="transparent" maxLength={1024}
                  returnKeyType="done" onSubmitEditing={submit}
                  onFocus={() => setFocused('repeat')}
                  onBlur={() => setFocused(null)}
                  value={repeat} onChangeText={setRepeat} />
                  <Pressable testID="backup-repeat-visibility" accessibilityRole="button"
                    accessibilityLabel={`${label(repeatVisible ? 'backupHidePassphrase' : 'backupShowPassphrase')}: ${label('backupRepeatPassphrase')}`}
                    style={styles.visibilityButton} onPress={() => setRepeatVisible(value => !value)}>
                    <PassphraseVisibilityIcon visible={repeatVisible} color={colors.PRIMARY_COLOR} />
                  </Pressable>
                </View>
                {passwordsDiffer && <Text allowFontScaling accessibilityLiveRegion="polite" style={styles.error}>
                  {label('backupPassphraseMismatch')}
                </Text>}
              </View>}
              </>}
              <View style={styles.actions}>
                <Pressable testID="backup-passphrase-continue" accessibilityRole="button"
                  accessibilityState={{disabled: !ready}} disabled={!ready}
                  style={({pressed}) => [styles.button, styles.primaryButton, (!ready || pressed) && styles.dimmed]}
                  onPress={submit}>
                  <Text allowFontScaling style={styles.buttonText}>{label(mode === 'create' && protection === 'none' ? 'backupWithoutPassphrase' : 'continueInModal')}</Text>
                </Pressable>
                <Pressable testID="backup-passphrase-cancel" accessibilityRole="button" style={({pressed}) => [styles.button, styles.secondaryButton, pressed && styles.dimmed]}
                  onPress={() => finish(cancelled)}>
                  <Text allowFontScaling style={[styles.buttonText, styles.secondaryText]}>{label('retryCancelPopUpBtn')}</Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  overlay: {flex: 1, backgroundColor: '#0009'},
  safeArea: {flex: 1},
  viewport: {flex: 1},
  scroll: {flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24},
  card: {width: '100%', maxWidth: 480, backgroundColor: colors.SECONDARY_TEXTCOLOR, padding: 24, borderRadius: 16},
  heading: {fontFamily: fonts.ROBOTO_BOLD, color: colors.PRIMARY_COLOR, fontSize: 24, lineHeight: 32, marginBottom: 12, textAlign: 'auto'},
  copy: {fontFamily: fonts.ROBOTO_REGULAR, color: colors.PRIMARY_RE_TEXTCOLOR, fontSize: 16, lineHeight: 24, textAlign: 'auto'},
  choices: {gap: 10, marginBottom: 20},
  choice: {minHeight: 52, borderWidth: 1, borderColor: colors.TERMS_TEXTCOLOR, borderRadius: 4, padding: 12, flexDirection: 'row', alignItems: 'center'},
  selectedChoice: {borderColor: colors.PRIMARY_COLOR, backgroundColor: colors.PRIMARY_REDESIGN_COLOR},
  choiceText: {flex: 1, fontFamily: fonts.ROBOTO_BOLD, fontSize: 16, lineHeight: 24, color: colors.PRIMARY_RE_TEXTCOLOR, textAlign: 'auto'},
  radio: {width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.TERMS_TEXTCOLOR, marginEnd: 12, alignItems: 'center', justifyContent: 'center'},
  selectedRadio: {borderColor: colors.PRIMARY_COLOR},
  radioDot: {width: 10, height: 10, borderRadius: 5, backgroundColor: colors.PRIMARY_COLOR},
  notice: {padding: 12, borderRadius: 8, backgroundColor: colors.PRIMARY_TINTCOLOR},
  field: {marginTop: 20},
  label: {fontFamily: fonts.ROBOTO_BOLD, color: colors.PRIMARY_RE_TEXTCOLOR, fontSize: 14, lineHeight: 22, marginBottom: 8, textAlign: 'auto'},
  inputContainer: {flexDirection: 'row', alignItems: 'center', backgroundColor: colors.PRIMARY_REDESIGN_COLOR, borderWidth: 2, borderColor: colors.TERMS_TEXTCOLOR, borderRadius: 4},
  input: {flex: 1, minWidth: 0, fontFamily: fonts.ROBOTO_REGULAR, color: colors.PRIMARY_TEXTCOLOR, minHeight: 52, paddingHorizontal: 12, paddingVertical: 12, fontSize: 16, textAlign: 'auto'},
  visibilityButton: {width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center'},
  focusedInput: {borderColor: colors.PRIMARY_COLOR},
  invalidInput: {borderColor: '#A12622'},
  error: {fontFamily: fonts.ROBOTO_REGULAR, color: '#A12622', fontSize: 14, lineHeight: 22, marginTop: 6, textAlign: 'auto'},
  actions: {marginTop: 24, gap: 12},
  button: {minHeight: 52, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 4, borderWidth: 2, alignItems: 'center', justifyContent: 'center'},
  primaryButton: {backgroundColor: colors.SECONDARY_COLOR, borderColor: colors.SECONDARY_COLOR},
  secondaryButton: {backgroundColor: colors.SECONDARY_TEXTCOLOR, borderColor: colors.PRIMARY_COLOR},
  buttonText: {fontFamily: fonts.ROBOTO_BOLD, color: colors.PRIMARY_TEXTCOLOR, fontSize: 16, lineHeight: 24, textAlign: 'center'},
  secondaryText: {color: colors.PRIMARY_COLOR},
  dimmed: {opacity: 0.5},
  busyOverlay: {position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: '#fff9', zIndex: 99999, alignItems: 'center', justifyContent: 'center'},
});
