import React, {useEffect, useRef} from 'react';
import {Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useTranslation} from 'react-i18next';
import {appTheme} from '@styles/theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  onContinue: () => void;
  onDownload?: () => void;
};
const {colors, fonts} = appTheme;

export default function CountryAppAlert({visible, onClose, onContinue, onDownload}: Props) {
  const {t} = useTranslation();
  const pending = useRef<(() => void) | undefined>(undefined);
  const closing = useRef(false);
  useEffect(() => {if (visible) closing.current = false;}, [visible]);
  const flushAction = () => {const action = pending.current; pending.current = undefined; action?.();};
  const dismiss = (action?: () => void) => {
    if (!visible || closing.current) return;
    closing.current = true;
    pending.current = action;
    onClose();
    // iOS must finish dismissing this modal before presenting a store-error alert.
    if (Platform.OS !== 'ios') flushAction();
  };
  return <Modal visible={visible} transparent animationType="none"
    onRequestClose={() => { /* Match the existing non-cancelable native alert. */ }}
    onDismiss={flushAction}>
    <View style={styles.overlay}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.card} accessibilityViewIsModal>
            <Text accessibilityRole="header" style={styles.heading}>{t('newAppAlertTitle')}</Text>
            <Text style={styles.copy}>{t('newAppAlertMessage')}</Text>
            <View style={styles.actions}>
              {onDownload ? <Pressable testID="country-app-alert-download" accessibilityRole="button"
                onPress={() => dismiss(onDownload)} style={({pressed}) => [styles.button, styles.primaryButton, pressed && styles.pressed]}>
                <Text style={styles.buttonText}>{t('newAppAlertDownloadBtn')}</Text>
              </Pressable> : null}
              <Pressable testID="country-app-alert-continue" accessibilityRole="button"
                onPress={() => dismiss(onContinue)} style={({pressed}) => [styles.button, styles.secondaryButton, pressed && styles.pressed]}>
                <Text style={[styles.buttonText, styles.secondaryText]}>{t('newAppAlertContinueBtn')}</Text>
              </Pressable>
              <Pressable testID="country-app-alert-back" accessibilityRole="button"
                onPress={() => dismiss()} style={({pressed}) => [styles.button, styles.backButton, pressed && styles.pressed]}>
                <Text style={[styles.buttonText, styles.secondaryText]}>{t('newAppAlertEditBtn')}</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: {flex: 1, backgroundColor: '#0009'},
  safeArea: {flex: 1},
  scroll: {flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24},
  card: {width: '100%', maxWidth: 480, backgroundColor: colors.SECONDARY_TEXTCOLOR, padding: 24, borderRadius: 16},
  heading: {fontFamily: fonts.ROBOTO_BOLD, color: colors.PRIMARY_COLOR, fontSize: 24, lineHeight: 32, marginBottom: 12, textAlign: 'auto'},
  copy: {fontFamily: fonts.ROBOTO_REGULAR, color: colors.PRIMARY_RE_TEXTCOLOR, fontSize: 16, lineHeight: 24, textAlign: 'auto'},
  actions: {marginTop: 24, gap: 12},
  button: {minHeight: 52, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 4, borderWidth: 2, alignItems: 'center', justifyContent: 'center'},
  primaryButton: {backgroundColor: colors.SECONDARY_COLOR, borderColor: colors.SECONDARY_COLOR},
  secondaryButton: {backgroundColor: colors.SECONDARY_TEXTCOLOR, borderColor: colors.PRIMARY_COLOR},
  backButton: {backgroundColor: colors.SECONDARY_TEXTCOLOR, borderWidth: 1, borderColor: '#D3D3D3'},
  buttonText: {fontFamily: fonts.ROBOTO_BOLD, color: colors.PRIMARY_TEXTCOLOR, fontSize: 16, lineHeight: 24, textAlign: 'center'},
  secondaryText: {color: colors.PRIMARY_COLOR},
  pressed: {opacity: 0.7},
});
