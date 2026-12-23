import fallbackEnglish from "../instances/bebbo/assets/locale/en";
import {appConfig} from "../instances";
import {useLoadingNavigation} from "../customHooks/useLoadingNavigation";
import {useCommittedRef} from "../customHooks/useCommittedRef";
import {applyLanguageDirection} from "../localization/layoutDirection";
import FocusAwareStatusBar from "@components/FocusAwareStatusBar";
import { RootStackParamList } from "@navigation/types";
import { useFocusEffect } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import {Alert} from "react-native";
import React, {useEffect, useState} from 'react';
import { useAppDispatch, useAppSelector } from "../../App";
import LoadingScreenComponent from "../components/LoadingScreenComponent";
import useNetInfoHook from "../customHooks/useNetInfoHook";
import { setDownloadedBufferAgeBracket } from "../redux/reducers/childSlice";
import { fetchAPI } from "../redux/sagaMiddleware/sagaActions";
import { receiveAPIFailure } from "../redux/sagaMiddleware/sagaSlice";
import { apiJsonDataGet } from "../services/childCRUD";
import KeepAwake from "@sayem314/react-native-keep-awake";
import i18next from "i18next";
import {
  onLocalizationSelect,
  setSponsorStore,
} from "../redux/reducers/localizationSlice";
import moment from "moment";
import { getLanguageCode } from "../services/Utils";
import {
  selectActiveChild,
  selectAllCountries,
  selectAllDataDownloadFlag,
  selectLanguageCode,
  selectLowBandwidth,
  selectSponsors,
} from "../services/selectors";
import { loadingHeaderColor } from "@styles/style";
type ChildSetupNavigationProp = StackNavigationProp<
  RootStackParamList,
  "ChildSetup"
>;
type Props = {
  route: any;
  navigation: ChildSetupNavigationProp;
};

const LoadingScreen = ({ route, navigation: screenNavigation }: Props): any => {
  const navigation = useLoadingNavigation(screenNavigation);
  const dispatch = useAppDispatch();
  const sponsors = useAppSelector(selectSponsors);
  const {
    apiJsonData = null,
    prevPage = null,
    downloadMonthlyData = null,
    forceupdatetime = null,
    isFirst = false,
  } = route?.params || {};

  const [languageReady, setLanguageReady] = useState(!isFirst);
  const allCountries = useAppSelector(selectAllCountries);

  const languageCode = useAppSelector(selectLanguageCode);
  const activeChild = useAppSelector(selectActiveChild);
  const userIsOnboarded = useAppSelector(
    (state: any) => state.utilsData?.userIsOnboarded === true,
  );
  const toggleSwitchVal = useAppSelector(selectLowBandwidth);
  const allDataDownloadFlag = useAppSelector(selectAllDataDownloadFlag);
  const netInfo = useNetInfoHook();
  const [netflag, setnetflag] = useState(false);
  const startupFailureOpen = React.useRef(false);
  const recoverStartupFailure = (): void => {
    if (startupFailureOpen.current) return;
    startupFailureOpen.current = true;
    setnetflag(false);
    // Country changes return to selection; showing the previous cache under a
    // newly selected country is not a safe fallback. No content is changed here.
    const destination = prevPage === "CountryLangChange" || !userIsOnboarded
      ? (prevPage === "ChildSetup" || prevPage === "AddEditChild" ? "ChildSetup" : "Localization")
      : "HomeDrawerNavigator";
    Alert.alert(i18next.t("generalErrorTitle"), i18next.t("generalError"), [
      {text: i18next.t("cancelPopUpBtn"), onPress: () => navigation.reset({
        index: 0, routes: [{name: destination}],
      })},
    ], {cancelable: false});
  };
  const callSagaApi = async (enableImageDownload: any): Promise<any> => {
    // Import constructs its own all-age article request. Every other flow must
    // supply a complete request list; never turn bad input into a partial sync.
    if (prevPage !== "ImportScreen" && (
      !Array.isArray(apiJsonData) || apiJsonData.length === 0 ||
      !apiJsonData.every((request: any) => request &&
        typeof request.apiEndpoint === "string" && Object.values(appConfig.apiConfig).includes(request.apiEndpoint) &&
        typeof request.method === "string" && request.method.toLowerCase() === "get" &&
        (request.postdata == null || (typeof request.postdata === "object" && !Array.isArray(request.postdata))) &&
        (request.saveinDB === undefined || typeof request.saveinDB === "boolean"))
    )) {
      throw new Error("Invalid content download requests");
    }
    const routes = navigation.getState().routes;
    console.log(routes, "Routes is");
    console.log(
      routes.length,
      "in callSagaApi navigation history--",
      navigation.getState().routes
    );
    const prevRoute = routes.length > 2 ? routes[routes.length - 2] : null;
    if (prevPage == "ChildSetup" || prevPage == "AddEditChild") {
      dispatch(
        fetchAPI(
          apiJsonData,
          prevPage,
          dispatch,
          navigation,
          languageCode,
          activeChild,
          apiJsonData,
          netInfo.isConnected,
          forceupdatetime,
          downloadMonthlyData,
          enableImageDownload
        )
      );
    } else if (prevPage == "Home") {
      //append agebrackets to existing on error obj
      dispatch(
        fetchAPI(
          apiJsonData,
          prevPage,
          dispatch,
          navigation,
          languageCode,
          activeChild,
          apiJsonData,
          netInfo.isConnected,
          forceupdatetime,
          downloadMonthlyData,
          enableImageDownload
        )
      );
    } else if (
      prevPage == "CountryLangChange" ||
      prevPage == "AppVersionUpdate" ||
      prevPage == "DownloadUpdate" ||
      prevPage == "ForceUpdate" ||
      prevPage == "DownloadAllData"
    ) {
      // Replace the parameterless article entry with one explicit full request.
      const downloadRequests = [
        ...apiJsonData.filter((request: any) => request.apiEndpoint !== appConfig.apiConfig.articles),
        ...apiJsonDataGet("all"),
      ];
      // Keep the current catalogue until every replacement response is ready.
      const replaceContent = !(prevRoute?.name === "DetailsScreen") && (
        prevPage === "CountryLangChange" ||
        prevPage === "AppVersionUpdate" ||
        (prevPage === "DownloadAllData" && allDataDownloadFlag === false)
      );
      if (prevPage === "CountryLangChange") {
        dispatch(receiveAPIFailure({ errorArr: [], fromPage: "OnLoad" }));
      }
      dispatch(
        fetchAPI(
          downloadRequests,
          prevPage,
          dispatch,
          navigation,
          languageCode,
          activeChild,
          downloadRequests,
          netInfo.isConnected,
          forceupdatetime,
          downloadMonthlyData,
          enableImageDownload,
          replaceContent
        )
      );
    } else if (prevPage == "PeriodicSync") {
      const downloadRequests = [
        ...apiJsonData.filter((request: any) => request.apiEndpoint !== appConfig.apiConfig.articles),
        ...apiJsonDataGet("all"),
      ];
      dispatch(
        fetchAPI(
          downloadRequests,
          prevPage,
          dispatch,
          navigation,
          languageCode,
          activeChild,
          downloadRequests,
          netInfo.isConnected,
          forceupdatetime,
          downloadMonthlyData,
          enableImageDownload
        )
      );
    } else if (prevPage == "ImportScreen") {
      //when importing data replace agebrackets
      // const Ages = await getAge(childList, childAge);
      // let apiJsonDataarticle;
      // if (Ages?.length > 0) {
      //   apiJsonDataarticle = apiJsonDataGet("all")
      // }
      // else {
      //   apiJsonDataarticle = apiJsonDataGet("all")
      // }
      const apiJsonDataarticle = apiJsonDataGet("all");
      // Keep cached articles available if the post-import refresh fails.
      dispatch(setDownloadedBufferAgeBracket([]));
      dispatch(
        fetchAPI(
          apiJsonDataarticle,
          prevPage,
          dispatch,
          navigation,
          languageCode,
          activeChild,
          apiJsonDataarticle,
          netInfo.isConnected,
          forceupdatetime,
          downloadMonthlyData,
          enableImageDownload
        )
      );
    } else {
      dispatch(
        fetchAPI(
          apiJsonData,
          prevPage,
          dispatch,
          navigation,
          languageCode,
          activeChild,
          apiJsonData,
          netInfo.isConnected,
          forceupdatetime,
          downloadMonthlyData,
          enableImageDownload
        )
      );
    }
  };
  // Only focus and readiness transitions start a download, not progress renders.
  const startupInputs = useCommittedRef(() => ({callSagaApi, netflag, toggleSwitchVal, recoverStartupFailure}));
  useFocusEffect(
    React.useCallback(() => {
    const {callSagaApi: inputCallSagaApi, netflag: inputNetflag, toggleSwitchVal: inputToggleSwitchVal, recoverStartupFailure: inputRecoverStartupFailure} = startupInputs.current();

      if (languageReady && netInfo.isConnected != null && inputNetflag == false && !startupFailureOpen.current) {
        let enableImageDownload = false;
        if (inputToggleSwitchVal == false && netInfo.isConnected == true) {
          enableImageDownload = true;
        } else {
          enableImageDownload = false;
        }
        console.log("keep awake activated");
        setnetflag(true);
        inputCallSagaApi(enableImageDownload).catch(() => {
          console.error("Unable to start content download");
          inputRecoverStartupFailure();
        });
      }
    }, [netInfo.isConnected, languageReady, startupInputs])
  );
  // Read the current navigation context when initial-language metadata changes.
  const initialLocaleInputs = useCommittedRef(() => ({dispatch, route, navigation}));
  useEffect(() => {
    const {dispatch: inputDispatch, route: inputRoute, navigation: inputNavigation} = initialLocaleInputs.current();

    let active = true;
    const selectInitialLanguage = async (): Promise<void> => {
      if (isFirst && allCountries?.length === 1 && allCountries[0]?.languages?.length === 1) {
        const language = allCountries[0].languages[0];
        await i18next.changeLanguage(language.locale);
        moment.locale(getLanguageCode(language.languageCode));
        inputDispatch(setSponsorStore(allCountries[0]));
        inputDispatch(onLocalizationSelect({languages: allCountries[0].languages, countryId: allCountries[0].CountryID}));
        if (await applyLanguageDirection(language, {
          screen: "LoadingScreen",
          params: {...inputRoute?.params, isFirst: false},
        })) return;
      }
      if (active) setLanguageReady(true);
    };
    const initialize = (): void => {
      if (!active) return;
      selectInitialLanguage().catch(async () => {
        if (!active) return;
        console.error('Unable to apply initial language; using ROTW English');
        try {
          // A startup fallback must change the selection and direction together.
          // Return to selection, rather than downloading this edition's content
          // using a language that it might not ship.
          const language = {locale: "en", languageCode: "en", luxonLocale: "en-US", pluralShow: false};
          i18next.addResourceBundle("en", "translation", fallbackEnglish.translation, true, true);
          await i18next.changeLanguage("en");
          moment.locale("en");
          inputDispatch(onLocalizationSelect({country: {countryId: 126}, language}));
          inputDispatch(setSponsorStore([]));
          if (await applyLanguageDirection(language, {screen: "Localization"})) return;
          if (active) inputNavigation.reset({index: 0, routes: [{name: "Localization"}]});
        } catch {
          // Persistent storage/native-direction failures still need a retry;
          // never claim LTR was applied when the OS rejected it.
          if (!active) return;
          Alert.alert("Error", "Unable to start. Please try again.", [
            {text: "Retry", onPress: initialize},
          ], {cancelable: false});
        }
      });
    };
    initialize();
    return () => { active = false; };
  }, [isFirst, allCountries, initialLocaleInputs]);

  return (
    <>
      <FocusAwareStatusBar animated={true} backgroundColor={loadingHeaderColor} />
      <KeepAwake />
      <LoadingScreenComponent
        sponsors={sponsors}
        prevPage={prevPage}
      ></LoadingScreenComponent>
    </>
  );
};

export default LoadingScreen;
