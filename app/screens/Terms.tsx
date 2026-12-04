import FocusAwareStatusBar from "@components/FocusAwareStatusBar";
import OverlayLoadingComponent from "@components/OverlayLoadingComponent";
import {
  ButtonPrimary,
  ButtonTermsRow,
  ButtonUpperCaseText,
} from "@components/shared/ButtonGlobal";
import Checkbox, {
  CheckboxActive,
  CheckboxItem,
  FormOuterTermsCheckbox,
} from "@components/shared/CheckboxStyle";
import { LabelTextTerms } from "@components/shared/ChildSetupStyle";
import Icon from "@components/shared/Icon";
import { RootStackParamList } from "@navigation/types";
import { CommonActions, useFocusEffect } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import React, { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet, View } from "react-native";
import { ThemeContext } from "styled-components/native";
import { useAppDispatch, useAppSelector } from "../../App";
import { appConfig } from "../instances";
import { setAcceptTerms, setAppVersion, setTaxonomyIds } from "../redux/reducers/utilsSlice";
import {
  Heading2Centerw,
  ShiftFromTop15,
  SideSpacing5,
} from "@styles/typography";
import { bgcolorWhite2, secondaryBtnColor } from "@styles/style";
import VectorImage from "react-native-vector-image";
import {activityLogo, adviceLogo, toolsLogo} from '../instances';
import FeatureTCView from "@components/shared/FeaturesTCView";
import { TERMS_ACCEPTED } from "@assets/data/firebaseEvents";
import { logEvent } from "../services/EventSyncService";
import useNetInfoHook from "../customHooks/useNetInfoHook";
import ReactNativeVersionInfo from "react-native-version-info";
import { selectAllCountries, selectAllTaxonomyData } from "../services/selectors";
import { setUserProperties } from "../services/firebaseAnalytics";
const flavor = process.env.FLAVOR || "bebbo";
const BebboLogoShapeNew = require(`../instances/${flavor}/assets/images/logo/bebbo_logo_shape1.svg`);
const BebboLogoShapeMB = require(`../instances/${flavor}/assets/images/logo/bebbo_logo_shape.svg`);

type TermsNavigationProp = StackNavigationProp<
  RootStackParamList,
  "ChildSetup"
>;

type Props = {
  navigation: TermsNavigationProp;
};
const item = {
  image: flavor == "merhabaBebek" ? BebboLogoShapeMB : BebboLogoShapeNew,
  advice: adviceLogo,
  tools: toolsLogo,
  activity: activityLogo,
};
const styles = StyleSheet.create({
  checkboxStyle: {
    fontWeight: "bold",
    textDecorationLine: "underline",
    textDecorationStyle: "solid",
  },

  containerView: {
    backgroundColor: bgcolorWhite2,
    justifyContent: "center",
    alignItems: "center",
    alignSelf: "stretch",
    width: "100%",
    paddingHorizontal: 15,
    paddingVertical: 25,
    flexGrow: 1,
  },
  containerView2: {
    marginVertical: 25,
    alignSelf: "stretch",
  },
  privacyText: {
    color: secondaryBtnColor,
    fontWeight: "700",
  },
  scrollViewStyle: {
    padding: 0,
  },
  vectorImageView: {
    marginTop: 20,
  },
  contentDataView: {
    justifyContent: "center",
    alignContent: "center",
    alignItems: "center",
    backgroundColor: "red",
    flex: 1,
  },
});
const Terms = ({ navigation }: Props): any => {
  const themeContext = useContext(ThemeContext);
  const headerColor = themeContext?.colors.PRIMARY_REDESIGN_COLOR;
  const [toggleCheckBox, setToggleCheckBox] = useState(false);
  const isButtonDisabled = toggleCheckBox == false;
  const [loading, setLoading] = useState(true);
  const { t } = useTranslation();
  const netInfo = useNetInfoHook();

  const goToPrivacyPolicy = (): any => {
    navigation.navigate("PrivacyPolicy");
  };
  const goToTerms = (): any => {
    navigation.navigate("TermsPage");
  };

  const dispatch = useAppDispatch();

  const languageCode = useAppSelector(
    (state: any) => state.selectedCountry.languageCode
  );
  const allCountries = useAppSelector(selectAllCountries);
  const countryId = useAppSelector(
      (state: any) => state.selectedCountry.countrySelectedId
    );
    const country = allCountries.find((c: any) => c.CountryID === countryId);
    const language = country?.languages.find((l: any) => l.languageCode === languageCode);
  
  const taxonomyAllData = useAppSelector(selectAllTaxonomyData);
  useFocusEffect(
    React.useCallback(() => {
      setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Locale changes deliberately clear loading while this screen remains focused.
    }, [languageCode])
  );
  useEffect(() => {
    if (taxonomyAllData?.relationship_to_parent) {
      dispatch(setTaxonomyIds(taxonomyAllData));
    }
  }, [dispatch, taxonomyAllData]);

  console.log(flavor);
  useFocusEffect(
    React.useCallback(() => {
      const timer = setTimeout(() => {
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
      return () => clearTimeout(timer);
    }, [navigation])
  );
  const acceptTermsFlag = useAppSelector(
    (state: any) => state.utilsData.acceptTerms
  );
  const apiJsonData = [
    {
      apiEndpoint: appConfig.apiConfig.taxonomies,
      method: "get",
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.videoArticles,
      method: "get",
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.dailyMessages,
      method: "get",
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.activities,
      method: "get",
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.surveys,
      method: "get",
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.milestones,
      method: "get",
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.childDevelopmentData,
      method: "get",
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.vaccinations,
      method: "get",
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.healthCheckupData,
      method: "get",
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.standardDeviation,
      method: "get",
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.faqs,
      method: "get",
      postdata: {},
      saveinDB: true,
    },
    {
      apiEndpoint: appConfig.apiConfig.articles,
      method: "get",
      postdata: {},
      saveinDB: true,
    },
    // survey,child dev,vaccine,healthcheckup,growth,activities,
    // pinned for all 4 tools
  ];
  const acceptTerms = async (): Promise<any> => {
    if (acceptTermsFlag == false) {
      dispatch(setAcceptTerms(true));
      const eventData = { name: TERMS_ACCEPTED };
      logEvent(eventData, netInfo.isConnected);
    }
    try {
      await setUserProperties({
        country: country.name,
        language: language.displayName,
      });
    } catch (error) {
      console.error('Error setting user properties:', error);
    }
    dispatch(setAppVersion(ReactNativeVersionInfo.appVersion));
    navigation.navigate("LoadingScreen", {
      apiJsonData: apiJsonData,
      prevPage: "Terms",
    });
  };

  return (
    <View style={{flex: 1}}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        alwaysBounceHorizontal={false}
        style={{flex: 1, backgroundColor: bgcolorWhite2}}
        contentContainerStyle={{flexGrow: 1, width: "100%"}}
      >
        <View style={styles.containerView}>
          <FocusAwareStatusBar animated={true} backgroundColor={headerColor} />
          <View style={{ marginTop: 30 }}>
            <View style={styles.vectorImageView}>
              {item.image && <VectorImage source={item.image} />}
            </View>
          </View>
          <ShiftFromTop15>
            <Heading2Centerw>{t("walkthroughTextssubtitle0")}</Heading2Centerw>
          </ShiftFromTop15>
          <View style={styles.containerView2}>
            <FeatureTCView
              title={t("walkthroughTextstitle3").toString()}
              subTitle={t("walkthroughTextssubtitle3").toString()}
              iconname={item.advice}
            />
            <FeatureTCView
              title={t("walkthroughTextstitle2").toString()}
              subTitle={t("walkthroughTextssubtitle2").toString()}
              iconname={item.tools}
            />
            <FeatureTCView
              title={t("walkthroughTextstitle1").toString()}
              subTitle={t("walkthroughTextssubtitle1").toString()}
              iconname={item.activity}
            />
          </View>
          <View style={{width: "100%"}}>
            <SideSpacing5>
              <ButtonTermsRow>
                <FormOuterTermsCheckbox testID="terms-consent"
                  onPress={(): any => {
                    setToggleCheckBox(!toggleCheckBox);
                  }}
                >
                  <CheckboxItem>
                    <View>
                      {toggleCheckBox ? (
                        <CheckboxActive>
                          <Icon name="ic_tick" size={12} color="#fff" />
                        </CheckboxActive>
                      ) : (
                        <Checkbox></Checkbox>
                      )}
                    </View>
                  </CheckboxItem>
                  <View style={{flex: 1}}>
                    <LabelTextTerms>
                      {t("tNccheckbox2")}{" "}
                      <LabelTextTerms testID="terms-privacy-link"
                        onPress={goToPrivacyPolicy}
                        style={styles.privacyText}
                      >
                        {t("tNcprivacyPolicyTitle")}{" "}
                      </LabelTextTerms>
                      {t("childInfoAndText")}{" "}
                      <LabelTextTerms testID="terms-terms-link"
                        onPress={goToTerms}
                        style={styles.privacyText}
                      >
                        {t("tNcheader")}
                      </LabelTextTerms>
                      .
                    </LabelTextTerms>
                  </View>
                </FormOuterTermsCheckbox>
                <ButtonPrimary testID="terms-accept"
                  disabled={isButtonDisabled}
                  onPress={() => {
                    acceptTerms();
                  }}
                >
                  <ButtonUpperCaseText numberOfLines={2}>
                    {t("continueCountryLang")}
                  </ButtonUpperCaseText>
                </ButtonPrimary>
              </ButtonTermsRow>
            </SideSpacing5>
          </View>
        </View>
      </ScrollView>
      <OverlayLoadingComponent loading={loading} />
    </View>
  );
};

export default Terms;
