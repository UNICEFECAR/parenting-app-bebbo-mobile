
import React, { useEffect, useState } from "react";
import {
  Alert,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { appTheme } from "@styles/theme";
import useNetInfoHook from "../../customHooks/useNetInfoHook";
import { getCachedCountryAppUpdate, saveCachedCountryAppUpdate } from "../../services/countryAppUpdateStorage";
import commonApiService from "../../services/commonApiService";
import { appConfig } from "../../instances";
import {getCountryAppStoreUrl} from '../../services/countryAppStoreUrl';

const {colors, fonts} = appTheme;

type CountryAppBannerProps = {
  countryId?: number | string;
};

const CountryAppBanner = ({
  countryId,
}: CountryAppBannerProps) => {
  const netInfo = useNetInfoHook();
  const {height} = useWindowDimensions();
  const [appUpdate, setAppUpdate] = useState<any>(null);
  const [infoVisible, setInfoVisible] = useState(false);
  const { t } = useTranslation();

  useEffect(() => {
    let active = true;

    const loadAppUpdate = async () => {
      if (countryId == null || countryId === "") {
        if (active) {
          setAppUpdate(null);
        }
        return;
      }

      // Load cached data first, including when offline.
      const cached = await getCachedCountryAppUpdate(countryId);

      if (active) {
        setAppUpdate(cached);
      }

      // Refresh the cache only when connected.
      if (netInfo.isConnected !== true) {
        return;
      }

      try {
        const response = await commonApiService(
          appConfig.apiConfig.checkUpdate,
          "get",
          {},
          Number(countryId)
        );

        // commonApiService returns { data, status } even on failure.
        const data = response?.data;

        if (
          response?.status >= 200 &&
          response?.status < 300 &&
          data?.app_update &&
          data.app_update.flag != null
        ) {
          const latestUpdate = data.app_update;

          await saveCachedCountryAppUpdate(
            countryId,
            latestUpdate
          );

          if (active) {
            setAppUpdate(latestUpdate);
          }
        }
      } catch (error) {
        console.log(
          "Unable to refresh country app update:",
          error
        );
        // Keep showing cached data if the request fails.
      }
    };

    loadAppUpdate();

    return () => {
      active = false;
    };
  }, [countryId, netInfo.isConnected]);

  const storeUrl = getCountryAppStoreUrl(appUpdate, Platform.OS);

  const handleUseApp = async () => {
    if (!storeUrl) {
      Alert.alert(
        t("newAppStoreUnavailableTitle"),
        t("newAppStoreUnavailableMessage")
      );
      return;
    }

    try {
      await Linking.openURL(storeUrl);
    } catch {
      Alert.alert(
        t("newAppStoreErrorTitle"),
        t("newAppStoreErrorMessage")
      );
    }
  };

  if (Number(appUpdate?.flag) !== 1) {
    return null;
  }

  return (
    <>
      <View style={styles.container}>
        <View style={styles.bannerHeader}>
          <View style={styles.bannerTextContainer}>
            <Text style={styles.title}>
              {t("newAppBannerTitle")}
            </Text>

            <Text style={styles.message}>
              {t("newAppBannerMessage")}
            </Text>
          </View>

          <TouchableOpacity testID="country-app-info"
            onPress={() => setInfoVisible(true)}
            style={styles.infoButton}
            accessibilityRole="button"
            accessibilityLabel={t("newAppInfoAccessibility")}
            hitSlop={8}
          >
            <Text style={styles.infoIcon}>i</Text>
          </TouchableOpacity>
        </View>

        {storeUrl ? (
          <TouchableOpacity testID="country-app-open"
            onPress={handleUseApp}
            disabled={netInfo.isConnected !== true}
            activeOpacity={0.8}
            accessibilityRole="button"
            style={[
              styles.button,
              netInfo.isConnected !== true &&
                styles.buttonOffline,
            ]}
          >
            <Text
              style={[
                styles.buttonText,
                netInfo.isConnected !== true &&
                  styles.buttonTextOffline,
              ]}
            >
              {t("newAppBannerLinkBtn")}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <Modal
        visible={infoVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setInfoVisible(false)}
      >
        <SafeAreaView style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text accessibilityRole="header" style={styles.modalTitle}>
                {t("newAppInfoTitle")}
              </Text>

              <TouchableOpacity testID="country-app-info-close"
                onPress={() => setInfoVisible(false)}
                accessibilityRole="button"
                accessibilityLabel={t("close")}
                hitSlop={10}
                style={styles.closeButton}
              >
                <Text style={styles.closeText}>×</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              style={[styles.modalScroll, {maxHeight: height * 0.35}]}
              bounces={false}
              showsVerticalScrollIndicator={true}
            >
              {/* All migration instructions come from one string. */}
              <Text style={styles.instructions}>
                {t("newAppMigrationInstructions")}
              </Text>
            </ScrollView>

            <TouchableOpacity testID="country-app-info-done"
              onPress={() => setInfoVisible(false)}
              style={styles.doneButton}
              activeOpacity={0.8}
            >
              <Text style={styles.doneButtonText}>
                {t("close")}
              </Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#E8F2FF",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#C5DAF5",
  },
  bannerHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  bannerTextContainer: {
    flex: 1,
  },
  title: {
    fontFamily: fonts.ROBOTO_BOLD,
    fontSize: 16,
    lineHeight: 24,
    color: "#183B63",
    textAlign: "auto",
    marginBottom: 4,
  },
  message: {
    fontFamily: fonts.ROBOTO_REGULAR,
    fontSize: 14,
    lineHeight: 22,
    color: "#183B63",
    textAlign: "auto",
  },
  infoButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#245A91",
    alignItems: "center",
    justifyContent: "center",
  },
  infoIcon: {
    color: "#245A91",
    fontFamily: fonts.ROBOTO_BOLD,
    fontSize: 19,
  },
  button: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    minHeight: 50,
    backgroundColor: "#245A91",
    borderColor: "#245A91",
    borderWidth: 2,
    paddingHorizontal: 16,
    paddingVertical: 5,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: {
    color: "#FFFFFF",
    fontFamily: fonts.ROBOTO_BOLD,
    fontSize: 16,
    lineHeight: 24,
    textAlign: "center",
    ...(Platform.OS === "android" ? {
      includeFontPadding: false,
      textAlignVertical: "center" as const,
    } : {}),
    flexShrink: 1,
  },
  buttonOffline: {
    backgroundColor: "#D3D3D3",
    borderColor: "#D3D3D3",
    opacity: 0.5,
  },
  buttonTextOffline: {
    color: "#777777",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "#0009",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalCard: {
    width: "100%",
    maxWidth: 480,
    maxHeight: "80%",
    flexShrink: 1,
    backgroundColor: colors.SECONDARY_TEXTCOLOR,
    borderRadius: 16,
    padding: 24,
  },
  modalHeader: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  modalTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.ROBOTO_BOLD,
    fontSize: 24,
    lineHeight: 32,
    color: colors.PRIMARY_COLOR,
    textAlign: "auto",
  },
  closeButton: {
    width: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: {
    fontSize: 28,
    color: colors.PRIMARY_COLOR,
  },
  modalScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  instructions: {
    fontFamily: fonts.ROBOTO_REGULAR,
    fontSize: 16,
    lineHeight: 24,
    color: colors.PRIMARY_RE_TEXTCOLOR,
    textAlign: "auto",
    paddingBottom: 12,
  },
  doneButton: {
    flexShrink: 0,
    backgroundColor: colors.SECONDARY_COLOR,
    borderColor: colors.SECONDARY_COLOR,
    borderWidth: 2,
    borderRadius: 4,
    minHeight: 52,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 24,
  },
  doneButtonText: {
    color: colors.PRIMARY_TEXTCOLOR,
    fontFamily: fonts.ROBOTO_BOLD,
    fontSize: 16,
    lineHeight: 24,
    textAlign: "center",
  },
});

export default CountryAppBanner;
