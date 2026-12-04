import ProfileEditIcon from "@components/shared/ProfileEditIcon";
import {useCommittedRef} from "../../customHooks/useCommittedRef";
import {applyLanguageDirection} from "../../localization/layoutDirection";
import FocusAwareStatusBar from "@components/FocusAwareStatusBar";
import {
  ButtonPrimary,
  ButtonTextLg,
  ButtonUpperCaseText,
  ButtonWithBorder,
} from "@components/shared/ButtonGlobal";
import { Flex1 } from "@components/shared/FlexBoxStyle";
import Icon, {
  OuterIconLeft,
  OuterIconRow,
} from "@components/shared/Icon";
import OnboardingContainer, {
  LocalizationCol,
  LocalizationWithoutBorderCol,
  LocalizationContainer,
  LocalizationContentHead,
  LocalizationContentResult,
  LocalizationRow,
  OnboardingConfirmationHead,
  OnboardingShiftHead,
} from "@components/shared/OnboardingContainer";
import { RootStackParamList } from "@navigation/types";
import {
  CommonActions,
  StackActions,
  useFocusEffect,
  useIsFocused,
  useNavigation,
} from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import {
  Heading2Centerw,
  Heading3,
  Heading3Centerr,
  Heading3Regular,
  Heading4Centerr,
  ShiftFromTop25,
} from "@styles/typography";
import React, { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {BackHandler, Text, StyleSheet, Alert, ScrollView, useWindowDimensions} from 'react-native';
import { SafeAreaView } from "react-native-safe-area-context";
import { ThemeContext } from "styled-components/native";
import { useAppDispatch, useAppSelector } from "../../../App";
import { appConfig, localization } from "../../instances";
import {
  onLocalizationSelect,
  setSponsorStore,
} from "../../redux/reducers/localizationSlice";
import { setInfoModalOpened } from "../../redux/reducers/utilsSlice";
import * as RNLocalize from "react-native-localize";
import { secondaryBtnColor, secondaryColor } from "@styles/style";
import moment from "moment";
import "moment/min/locales";
import "moment/locale/bn-bd";
import "moment/locale/bn";
import "moment/locale/sq";
import "moment/locale/sr";
import "moment/locale/tr";
import { getLanguageCode } from "../../services/Utils";
import { OfflineBar } from "@components/shared/HomeScreenStyle";
import useNetInfoHook from "../../customHooks/useNetInfoHook";
import { setUserProperties } from "../../services/firebaseAnalytics";
import { selectAllCountries } from "../../services/selectors";
import CountryAppBanner from "@components/shared/CountryAppBanner";
 // import for bangla language
 // import for bangla language

type CountryLanguageConfirmationNavigationProp = StackNavigationProp<
  RootStackParamList,
  "Terms"
>;
type Props = {
  navigation: CountryLanguageConfirmationNavigationProp;
  route: any;
};
const styles = StyleSheet.create({
  page: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 25,
    paddingVertical: 24,
  },
  naturalBlock: { flex: 0, flexGrow: 0, flexShrink: 0, flexBasis: "auto" },
  header: { marginTop: 0 },
  countryRow: { minHeight: 0 },
  // styled-components expands the shared flex values into flexGrow/flexBasis.
  // Override those explicitly so Country and Language each get half the card.
  balancedCountryCell: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    marginTop: 0,
    paddingTop: 4,
    paddingBottom: 4,
  },
  countryCell: { minHeight: 64, paddingTop: 16, paddingBottom: 16, marginTop: 0 },
  welcomeText: {
    fontSize: 20,
    fontFamily: "roboto-bold",
    color: "#2D2926",
    marginBottom: 22,
  },
});
const CountryLanguageConfirmation = ({ route }: Props): any => {

  const language = route?.params?.language ?? null;
  const dispatch = useAppDispatch();
  const netInfo = useNetInfoHook();
  const {height, fontScale} = useWindowDimensions();
  const needsScroll = height / fontScale < 660;
  const Content = needsScroll ? ScrollView : OnboardingContainer;
  const [countryData, setCountryData] = useState<any>();
  const [sponsorsData, setSponsorsData] = useState<any>();
  const [newLanguage, setNewLanguage] = useState<any>();
  const [luxonLanLocale, setLuxonLanLocale] = useState<any>();
  const [deviceLanCode, setDeviceLangCode] = useState<any>();
  const isVisible = useIsFocused();
  const navigation = useNavigation<any>();
  const userIsOnboarded = useAppSelector(
    (state: any) => state.utilsData.userIsOnboarded
  );
  const languageCode = useAppSelector(
    (state: any) => state.selectedCountry.languageCode
  );
  const countryId = useAppSelector(
    (state: any) => state.selectedCountry.countryId
  );
  useAppSelector((state:any)=>state.selectedCountry.countrySelectedId);


  const locale = useAppSelector((state: any) => state.selectedCountry.locale);
  const selectedLocale = useAppSelector(
    (state: any) => state.selectedCountry.selectedLocale
  );
  const incrementalSyncDT = useAppSelector(
    (state: any) => state.utilsData.incrementalSyncDT
  );
  const apiJsonData = [
    {
      apiEndpoint: appConfig.apiConfig.taxonomies,
      method: "get",
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.basicPages,
      method: "get",
      postdata: {},
      saveinDB: true,
    },
  ];
  useAppSelector((state:any)=>state.selectedCountry.sponsors);


  const allCountries = useAppSelector(selectAllCountries);

  const { t, i18n } = useTranslation();

  useFocusEffect(
    React.useCallback(() => {
      setTimeout(() => {
        navigation.dispatch((state: any) => {
          // Remove the home route from the stack
          const routes = state.routes.filter(
            (r: any) => r.name !== "LoadingScreen"
          );

          return CommonActions.reset({
            ...state,
            routes,
            index: routes.length - 1,
          });
        });
      }, 500);
    }, [navigation])
  );
  const getDeviceLocaleTag = (): string => {
    return RNLocalize.getLocales()?.[0]?.languageTag || "en-US";
  };

  const getDeviceLanguageCode = (): string => {
    return RNLocalize.getLocales()?.[0]?.languageCode || "en";
  };

  const getFirstAvailableSelection = () => {
    const firstCountry = allCountries?.[0] || null;
    const firstLanguage = firstCountry?.languages?.[0] || null;

    return {
      country: firstCountry,
      language: firstLanguage,
    };
  };

  const getCountryByDeviceCountryCode = (deviceCountryCode: string) => {
    if (!allCountries?.length) return null;

    const normalizedCode = deviceCountryCode?.toLowerCase();

    return (
      allCountries.find((countryItem: any) =>
        countryItem?.languages?.some((lang: any) => {
          const luxonLocale = lang?.luxonLocale?.toLowerCase() || "";
          const languageCodeVal = lang?.languageCode?.toLowerCase() || "";

          return (
            luxonLocale.endsWith(`-${normalizedCode}`) ||
            languageCodeVal.startsWith(`${normalizedCode}-`) ||
            luxonLocale.split("-")[1]?.toLowerCase() === normalizedCode
          );
        })
      ) || null
    );
  };

  const getMatchingLanguageFromCountry = (countryObj: any) => {
    if (!countryObj?.languages?.length) return null;

    const deviceLocaleTag = getDeviceLocaleTag();
    const deviceLanguageCode = getDeviceLanguageCode();

    const exactLocaleMatch = countryObj.languages.find(
      (lang: any) => lang?.luxonLocale === deviceLocaleTag
    );
    if (exactLocaleMatch) return exactLocaleMatch;

    const sameLanguageMatch = countryObj.languages.find((lang: any) => {
      const luxonLang = lang?.luxonLocale?.split("-")[0]?.toLowerCase();
      return luxonLang === deviceLanguageCode?.toLowerCase();
    });
    if (sameLanguageMatch) return sameLanguageMatch;

    return countryObj.languages[0] || null;
  };

  const getSavedSelection = () => {
    if (!allCountries?.length) return null;
    if (!countryId) return null;

    const savedCountry = allCountries.find(
      (countryItem: any) =>
        String(countryItem?.CountryID ?? countryItem?.countryId) === String(countryId)
    );

    if (!savedCountry) return null;

    const savedLanguage =
      savedCountry.languages?.find(
        (lang: any) =>
          lang?.locale === selectedLocale ||
          lang?.locale === locale ||
          lang?.languageCode === languageCode
      ) || savedCountry.languages?.[0];

    if (!savedLanguage) return null;

    return {
      country: savedCountry,
      language: savedLanguage,
    };
  };

  const getInitialSelection = () => {
    // 1. previously selected
    const savedSelection = getSavedSelection();
    if (savedSelection) {
      return savedSelection;
    }

    // 2. route params if available
    if (route?.params?.country && route?.params?.language) {
      return {
        country: route.params.country,
        language: route.params.language,
      };
    }

    // 3. device-based detection
    const detectedCountry =
      allCountries?.length === 1
        ? allCountries[0]
        : getCountryByDeviceCountryCode(RNLocalize.getCountry());

    if (detectedCountry) {
      return {
        country: detectedCountry,
        language: getMatchingLanguageFromCountry(detectedCountry),
      };
    }

    // 4. fallback first item
    return getFirstAvailableSelection();
  };

  // Keep the selection helper current without resetting choices on every render.
  const confirmationInputs = useCommittedRef(() => ({getInitialSelection}));
  useEffect(() => {
    const {getInitialSelection: inputGetInitialSelection} = confirmationInputs.current();

    if (!isVisible) return;
    if (!allCountries?.length) return;

    const selectedLanguageTag = getDeviceLocaleTag();
    const selectedLanguageCode = getDeviceLanguageCode();

    setLuxonLanLocale(selectedLanguageTag);
    setDeviceLangCode(selectedLanguageCode);

    const initialSelection = inputGetInitialSelection();

    setCountryData(initialSelection.country);
    setNewLanguage(initialSelection.language);
    setSponsorsData(initialSelection.country);
  }, [
    isVisible,
    allCountries,
    countryId,
    selectedLocale,
    locale,
    languageCode,
    route?.params, confirmationInputs]);

  useFocusEffect(
    React.useCallback(() => {
      const backAction = (): any => {
        i18n.changeLanguage(locale);
        navigation.goBack();
        return true;
      };
      const backHandler = BackHandler.addEventListener(
        "hardwareBackPress",
        backAction
      );
      navigation.addListener("gestureEnd", backAction);

      return (): any => {
        // dispatch(onLocalizationSelect(route.params));
        navigation.removeListener("gestureEnd", backAction);
        backHandler.remove();
      };
    }, [i18n, locale, navigation])
  );

  const rtlConditions = async (language: any): Promise<any> => {
    try {
      console.log(language, "[language]");
      await i18n.changeLanguage(language?.locale || "en");
      console.log(getLanguageCode(newLanguage?.languageCode));
      const sLng = getLanguageCode(newLanguage?.languageCode);
      moment.locale(sLng);
      if (
        userIsOnboarded === true &&
        language.locale === locale &&
        (countryData?.CountryID ?? countryData?.countryId) === countryId
      ) {
        if (await applyLanguageDirection(language, { screen: "HomeDrawerNavigator" }))
          return;
        navigation.reset({
          index: 0,
          routes: [
            {
              name: "HomeDrawerNavigator",
            },
          ],
        });
      } else {
        if (route?.params && Object.keys(route.params).length !== 0) {
          dispatch(onLocalizationSelect(route.params));
          dispatch(setInfoModalOpened({ key: "dailyMessageNotification", value: "" }));
          try {
            await setUserProperties({
              country: route.params?.country?.name,
              language: newLanguage?.displayName,
            });
          } catch (error) {
            console.error("Error setting user properties:", error);
          }
        } else {
          console.log("countyData is", countryData);
          console.log("newLanguage is", newLanguage);

          const filteredLan = countryData?.languages?.filter(
            (lang: any) => lang?.locale == newLanguage?.locale
          );
          console.log("filteredLan is", filteredLan);
          dispatch(
            onLocalizationSelect({
              country: countryData,
              language: newLanguage,
              languages: filteredLan,
              countryId: countryData?.CountryID ?? countryData?.countryId,
            })
          );
          // dispatch(onLocalizationSelect(countryData));
          dispatch(setInfoModalOpened({ key: "dailyMessageNotification", value: "" }));
          try {
            await setUserProperties({
              country: countryData?.name,
              language: newLanguage?.displayName,
            });
          } catch (error) {
            console.error("Error setting user properties:", error);
          }
        }

        // if (userIsOnboarded == true) {
        //   dispatch(setSponsorStore({ country_national_partner: null, country_sponsor_logo: null }));
        // }

        dispatch(setSponsorStore(sponsorsData || allCountries[0]));
        const params = {
          apiJsonData:
            userIsOnboarded == true
              ? appConfig.allApisObject(false, incrementalSyncDT)
              : apiJsonData,
          prevPage:
            userIsOnboarded == true ? "CountryLangChange" : "CountryLanguageSelection",
        };
        if (await applyLanguageDirection(language, { screen: "LoadingScreen", params }))
          return;
        navigation.navigate("LoadingScreen", params);
      }
    } catch (error) {
      console.error("Unable to apply selected language", error);
      Alert.alert("", t("generalError"));
    }
  };
  const saveSelection = (): void => {
    i18n
      .changeLanguage(newLanguage?.locale || "en")
      .then(() => {
        if (countryData?.CountryID == appConfig.restOfTheWorldCountryId) {
          const rotwLanguagelocaleen =
            localization[localization?.length - 1].languages[0]?.locale;
          const rotwLanguagelocaleru =
            localization[localization?.length - 1].languages[1]?.locale;
          console.log(localization, "rest of the world title", countryData);
          console.log(
            "rotwLanguagelocaleru of the world title",
            rotwLanguagelocaleru
          );
          if (
            newLanguage?.locale == rotwLanguagelocaleen ||
            newLanguage?.locale == rotwLanguagelocaleru
          ) {
            // The hook's t may still be bound to the previous locale in this callback.
            const alertT = i18n.getFixedT(newLanguage?.locale || "en");
            Alert.alert(
              alertT("restOfTheWorldAlertTitle"),
              alertT("restOfTheWorldAlertText"),
              [
                {
                  text: alertT("restOfTheWorldOkTitle"),
                  onPress: async (): Promise<void> => {
                    await rtlConditions(newLanguage);
                  },
                },
              ]
            );
          } else {
            rtlConditions(newLanguage);
          }
        } else {
          rtlConditions(newLanguage);
        }
      })
      .catch((err) => console.log(err));
  };

  const themeContext = useContext(ThemeContext);
  const headerColor = themeContext?.colors.PRIMARY_REDESIGN_COLOR;
  const popAndPush = (navigation: any, routeName: any, params: any) => {
    navigation.dispatch(StackActions.pop(1)); // Pop the current screen
    navigation.dispatch(StackActions.push(routeName, params)); // Push the new screen
  };

  const onEditLang = () => {
    if (
      allCountries?.length == 1 &&
      allCountries?.[0]?.languages?.length === 1
    ) {
      saveSelection();
    } else if (allCountries?.length == 1) {
      navigation.navigate("LanguageSelection", {
        country: countryData,
        language: newLanguage,
        isFromCountry: true,
        isDirect: true,
      });
    } else {
      navigation.navigate("CountrySelection", {
        country: countryData,
        language: newLanguage,
      });
    }
  };

  return (
    <>
      <>
        <FocusAwareStatusBar
          animated={true}
          backgroundColor={headerColor}
          key={newLanguage}
        />
        {netInfo && netInfo.isConnected == false ? (
          <OfflineBar>
            <Heading3Centerr>{t("noInternet")}</Heading3Centerr>
          </OfflineBar>
        ) : null}
        <SafeAreaView style={[styles.page, { backgroundColor: headerColor }]} edges={["top", "bottom"]}>
          <Content {...(needsScroll ? {style:styles.page, contentContainerStyle:styles.content, bounces:false} : {})}>
            <OnboardingConfirmationHead style={needsScroll ? [styles.naturalBlock, styles.header] : undefined}>
              <Text style={styles.welcomeText}>{t("welcomeText")}</Text>
              <Icon name="ic_country" size={100} color={secondaryColor} />
              <OnboardingShiftHead>
                <Heading2Centerw>{t("countryLangSelection")}</Heading2Centerw>
              </OnboardingShiftHead>
              <Heading4Centerr>{t("checkonce")}</Heading4Centerr>
            </OnboardingConfirmationHead>
            <CountryAppBanner countryId={countryData?.CountryID ?? countryData?.countryId} />
            <LocalizationContainer style={needsScroll ? styles.naturalBlock : undefined}>
              <LocalizationRow style={needsScroll ? [styles.naturalBlock, styles.countryRow] : undefined}>
                <LocalizationCol testID="localization-country-edit"
                  style={needsScroll ? [styles.naturalBlock, styles.countryCell] : styles.balancedCountryCell}
                  disabled={allCountries.length === 0}
                  onPress={(): any =>
                    navigation.navigate("CountrySelection", {
                      country: countryData,
                      language: newLanguage,
                    })
                  }
                >
                  <LocalizationContentHead>
                    <Heading3Regular>{t("country")}</Heading3Regular>
                  </LocalizationContentHead>
                  <LocalizationContentResult>
                    <Heading3>{countryData?.name}</Heading3>
                  </LocalizationContentResult>
                </LocalizationCol>

                <LocalizationWithoutBorderCol testID="localization-language-edit"
                  style={needsScroll ? [styles.naturalBlock, styles.countryCell] : styles.balancedCountryCell}
                  disabled={allCountries.length === 0}
                  onPress={() =>
                    popAndPush(navigation, "LanguageSelection", {
                      country: countryData,
                      language: newLanguage,
                      luxonLocale: luxonLanLocale ?? null,
                      deviceLanCode: deviceLanCode ?? null,
                      isFromCountry: true,
                      isDirect: true,
                    })
                  }
                >
                  <LocalizationContentHead>
                    <Heading3Regular>{t("language")}</Heading3Regular>
                  </LocalizationContentHead>
                  <LocalizationContentResult>
                    <Heading3>
                      {Array.isArray(route?.params?.language)
                        ? language?.[0]?.displayName
                        : newLanguage?.displayName}
                    </Heading3>
                  </LocalizationContentResult>
                </LocalizationWithoutBorderCol>

              </LocalizationRow>
              <ShiftFromTop25>
                <ButtonWithBorder testID="localization-edit"
                  disabled={allCountries.length === 0}
                  onPress={onEditLang}
                >
                  <OuterIconRow>
                    <OuterIconLeft>
                      <ProfileEditIcon size={16} color={secondaryBtnColor} />
                    </OuterIconLeft>
                    <ButtonTextLg>{t("editCountryLang")}</ButtonTextLg>
                  </OuterIconRow>
                </ButtonWithBorder>
              </ShiftFromTop25>

              <Flex1 style={needsScroll ? styles.naturalBlock : undefined}>
                <ButtonPrimary testID="localization-confirm"
                  disabled={allCountries.length === 0}
                  onPress={(): any => saveSelection()}
                >
                  <ButtonUpperCaseText numberOfLines={2}>
                    {t("continueCountryLang")}
                  </ButtonUpperCaseText>
                </ButtonPrimary>
              </Flex1>
            </LocalizationContainer>
          </Content>
        </SafeAreaView>
      </>
    </>
  );
};

export default CountryLanguageConfirmation;
