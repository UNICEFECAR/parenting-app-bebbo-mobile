import {useCommittedRef} from "../../customHooks/useCommittedRef";
// import { localization } from '@dynamicImportsClass/dynamicImports';
import CountryItem from "@components/CountryItem";
import FocusAwareStatusBar from "@components/FocusAwareStatusBar";
import OnboardingContainer from "@components/shared/OnboardingContainer";
import OnboardingStyle from "@components/shared/OnboardingStyle";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import { SelectionView } from "@styles/style";
import React, { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, FlatList, Linking, Platform, Pressable, StyleProp, ViewStyle } from "react-native";
import { ThemeContext } from "styled-components/native";
import { useAppDispatch, useAppSelector } from "../../../App";
import { dataRealmCommon } from "../../database/dbquery/dataRealmCommon";
import { receiveAPIFailure } from "../../redux/sagaMiddleware/sagaSlice";
import * as RNLocalize from "react-native-localize";
import {
  ButtonLinkRow,
  ButtonPrimary,
  ButtonUpperCaseText,
} from "@components/shared/ButtonGlobal";
import { selectAllCountries } from "../../services/selectors";
import commonApiService from "../../services/commonApiService";
import { appConfig } from "../../instances";
import useNetInfoHook from "../../customHooks/useNetInfoHook";
import { saveCachedCountryAppUpdate } from "../../services/countryAppUpdateStorage";
const CountrySelection = (props: any): any => {
  const { t } = useTranslation();
  const themeContext = useContext(ThemeContext);
  const headerColor = themeContext?.colors.PRIMARY_REDESIGN_COLOR;
  const dispatch = useAppDispatch();
  const [country, setCountry] = useState<any>();
  const [language, setSelectedLanguage] = useState<any>(null);
  const [luxonLanLocale, setLuxonLanLocale] = useState<any>();
  const [deviceLanCode, setDeviceLangCode] = useState<any>();
  const isVisible = useIsFocused();
  const navigation = useNavigation<any>();
  const countryId = useAppSelector(
    (state: any) => state.selectedCountry.countryId
  );
  
  const allCountries = useAppSelector(selectAllCountries);

  const userIsOnboarded = useAppSelector(
    (state: any) => state.utilsData.userIsOnboarded
  );
  const netInfo = useNetInfoHook();
  useEffect(() => {

    if (props.route?.params?.country == country) {
      if (props.route?.params?.language != undefined) {
        setSelectedLanguage(props.route?.params?.language);
      }
    } else {
      setSelectedLanguage(null);
    }
  }, [props.route.params, country]);

  // Keep current inputs for this focus/selection command without resetting drafts on metadata writes.
  const countryChoiceInputs = useCommittedRef(() => ({allCountries, countryId, dispatch, userIsOnboarded}));
  useEffect(() => {
    const {allCountries: inputAllCountries, countryId: inputCountryId, dispatch: inputDispatch, userIsOnboarded: inputUserIsOnboarded} = countryChoiceInputs.current();

    const getSelectedLanguage = (): any => {
      const selectedLanguage = RNLocalize.getLocales(); // Get the locales
      return selectedLanguage[0]?.languageCode || "en"; // Extract the language code
    };
    const getSelectedCountry = (): any => {
      const selectedLanguage = RNLocalize.getLocales(); // Get the locales
      return selectedLanguage[0]?.languageTag || "en-Us"; // Extract the language code
    };

    const getCountryByCountryCode = (countryCode: any): any => {
      for (const country of inputAllCountries) {
        for (const language of (Array.isArray(country?.languages) ? country.languages : [])) {
          const [_languageCodeFromLuxon, countryCodeFromLuxon] =
            String(language?.luxonLocale ?? "").split("-");
          if (countryCodeFromLuxon === countryCode) {
            return country;
          }
        }
      }
      return null;
    };
    const selectedLanguage = getSelectedLanguage();
    const selectedDefaultCountry = getSelectedCountry();
    setLuxonLanLocale(selectedDefaultCountry);
    setDeviceLangCode(selectedLanguage);

    if (isVisible) {
      let newCountryId: any;
      if (inputUserIsOnboarded == true) {
        if (
          props.route.params.country &&
          props.route.params.country != null &&
          props.route.params.country != undefined
        ) {
          newCountryId = props.route.params.country.CountryID;
          setCountry(props.route.params.country);
        } else {
          newCountryId = inputCountryId;
        }
      } else {
        if (props.route.params == undefined) {
          newCountryId = inputCountryId;
        } else {
          //  setCountry(props.route.params.country)
          newCountryId = props.route.params.country.CountryID;
          console.log("wewewe country is", newCountryId);
          if (props.route.params.language != undefined) {
          } else {
          }
        }
      }
      console.log("newCountryId country is", newCountryId);
      const selectedCountry = inputAllCountries.find(
        (country: any) => country.CountryID == newCountryId
      );
      const foundCountry = getCountryByCountryCode(RNLocalize.getCountry());
      if (foundCountry != undefined && foundCountry != null) {
        if (props.route.params == undefined) {
          setCountry(foundCountry);
        } else {
          setCountry(selectedCountry);
        }
      } else {
        console.log("Selected country is", selectedCountry);
        setCountry(selectedCountry);
      }

      const fetchData = async (): Promise<any> => {
        if (inputUserIsOnboarded == false) {
          // A lost onboarding flag must never delete caregiver-created profiles.
          // isMigrated identifies imported records, not disposable setup data.
          const data = await dataRealmCommon.deleteAllAtOnce();
          console.log(data, "..newdata..");
          // dispatch(setSponsorStore({ country_national_partner: null, country_sponsor_logo: null }));
          const payload = { errorArr: [], fromPage: "OnLoad" };
          inputDispatch(receiveAPIFailure(payload));
        }
      };
      fetchData();
    }
  }, [isVisible, props.route.params, countryChoiceInputs]);
  const renderItem = ({ item }: any): any => (
    <CountryItem item={item} currentItem={country} setCountry={setCountry} />
  );
  const continueToLanguageSelection = () => {
    props.navigation.navigate("LanguageSelection", {
      country: country,
      language: language,
      luxonlocale:
        luxonLanLocale != undefined ? luxonLanLocale : null,
      deviceLanCode:
        deviceLanCode != undefined ? deviceLanCode : null,
    });
  };
  const handleDownloadApp = async (appUpdate: any) => {
    const storeUrl =
      Platform.OS === "android"
        ? appUpdate?.google_play_url
        : Platform.OS === "ios"
          ? appUpdate?.app_store_url
          : null;
  
    if (
      typeof storeUrl !== "string" ||
      !/^https?:\/\//i.test(storeUrl)
    ) {
      Alert.alert(
        t("newAppStoreUnavailableTitle"),
        t("newAppStoreUnavailableMessage")
      );
      return;
    }
  
    try {
      await Linking.openURL(storeUrl);
    } catch  {
      Alert.alert(
        t("newAppStoreErrorTitle"),
        t("newAppStoreErrorMessage")
      );
    }
  };
  
const handleContinueCountry = async () => {
  if (!country) return;

  // Offline: allow the user to continue.
  if (netInfo.isConnected !== true) {
    continueToLanguageSelection();
    return;
  }

  try {
    const response = await commonApiService(
      appConfig.apiConfig.checkUpdate,
      "get",
      {},
      Number(country.CountryID)
    );

    const data = response?.data;

    console.log(country, "data2--", data);

    // Only use a successful API response.
    if (
      response?.status >= 200 &&
      response?.status < 300 &&
      data?.app_update &&
      data.app_update.flag != null
    ) {
      const appUpdate = data.app_update;

      await saveCachedCountryAppUpdate(
        country.CountryID,
        appUpdate
      );

      if (Number(appUpdate.flag) === 1) {
        Alert.alert(
          t("newAppAlertTitle"),
          t("newAppAlertMessage"),
          [
            {
              text: t("newAppAlertEditBtn"),
              style: "cancel",
            },
            {
              text: t("newAppAlertContinueBtn"),
              onPress: continueToLanguageSelection,
            },
            {
              text: t("newAppAlertDownloadBtn"),
              onPress: () => {
                handleDownloadApp(appUpdate);
              },
            },
          ],
          { cancelable: false }
        );

        return;
      }
    }

    continueToLanguageSelection();
  } catch (error) {
    console.log("Unable to check country app update:", error);

    // Allow onboarding to continue if the request fails.
    continueToLanguageSelection();
  }
};

  const renderHeader = () => {
    return (
      <ButtonLinkRow>
        <ButtonPrimary testID="country-continue"
          onPress={handleContinueCountry}
        >
          <ButtonUpperCaseText numberOfLines={2}>
            {t("continueCountryLang")}
          </ButtonUpperCaseText>
        </ButtonPrimary>
      </ButtonLinkRow>
    );
  };
  const contentContainer: StyleProp<ViewStyle> = {
    flexGrow: 0,
  };
  return (
    <>
      <>
        <FocusAwareStatusBar animated={true} backgroundColor={headerColor} />

        <OnboardingContainer>
          <Pressable testID="country-back"
            onPress={(_e: any): any => {
              console.log("Back icon click");
              navigation.goBack();
            }}
          >
            <OnboardingStyle
              title={t("selectYourCountry").toString()}
              iconname="ic_back"
            />
          </Pressable>

          <SelectionView>
            {userIsOnboarded == true ? (
              <FlatList
                data={allCountries}
                extraData={allCountries}
                renderItem={renderItem}
                initialNumToRender={20}
                windowSize={20}
                keyExtractor={(item): any => item.CountryID}
                contentContainerStyle={contentContainer}
                ListFooterComponent={allCountries.length <= 12 ? renderHeader : undefined}
              />
            ) : (
              <FlatList
                data={[...allCountries].reverse()}
                extraData={allCountries}
                contentContainerStyle={{ flexDirection: "column-reverse" }}
                renderItem={renderItem}
                initialNumToRender={20}
                windowSize={20}
                keyExtractor={(item): any => item.CountryID}
                ListHeaderComponent={allCountries.length <= 12 ? renderHeader : undefined}
              />
            )}
          </SelectionView>
          {allCountries.length > 12 && renderHeader()}
        </OnboardingContainer>
      </>
    </>
  );
};

export default CountrySelection;
