import {appConfig} from "../instances";
import {useLoadingNavigation} from "../customHooks/useLoadingNavigation";
import {useCommittedRef} from "../customHooks/useCommittedRef";
import {applyLanguageDirection} from "../localization/layoutDirection";
import FocusAwareStatusBar from "@components/FocusAwareStatusBar";
import { RootStackParamList } from "@navigation/types";
import { useFocusEffect } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { DateTime } from "luxon";
import React, {useEffect, useState} from 'react';
import { useAppDispatch, useAppSelector } from "../../App";
import LoadingScreenComponent from "../components/LoadingScreenComponent";
import useNetInfoHook from "../customHooks/useNetInfoHook";
import { dataRealmCommon } from "../database/dbquery/dataRealmCommon";
import { ActivitiesEntitySchema } from "../database/schema/ActivitiesSchema";
import { ArticleEntitySchema } from "../database/schema/ArticleSchema";
import { BasicPagesSchema } from "../database/schema/BasicPagesSchema";
import { ChildDevelopmentSchema } from "../database/schema/ChildDevelopmentSchema";
import { DailyHomeMessagesSchema } from "../database/schema/DailyHomeMessagesSchema";
import { FAQsSchema } from "../database/schema/FAQsSchema";
import { HealthCheckUpsSchema } from "../database/schema/HealthCheckUpsSchema";
import { MilestonesSchema } from "../database/schema/MilestonesSchema";
import { StandardDevHeightForAgeSchema } from "../database/schema/StandardDevHeightForAgeSchema";
import { StandardDevWeightForHeightSchema } from "../database/schema/StandardDevWeightForHeightSchema";
import { SurveysSchema } from "../database/schema/SurveysSchema";
import { TaxonomySchema } from "../database/schema/TaxonomySchema";
import { VaccinationSchema } from "../database/schema/VaccinationSchema";
import { VideoArticleEntitySchema } from "../database/schema/VideoArticleSchema";
import { setDownloadedBufferAgeBracket } from "../redux/reducers/childSlice";
import { fetchAPI } from "../redux/sagaMiddleware/sagaActions";
import { receiveAPIFailure } from "../redux/sagaMiddleware/sagaSlice";
import { apiJsonDataGet, getAge } from "../services/childCRUD";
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
  selectBufferAgeBracket,
  selectChildAge,
  selectChildList,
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
  const childAge = useAppSelector(selectChildAge);
  const childList = useAppSelector(selectChildList);
  const sponsors = useAppSelector(selectSponsors);
  const {
    apiJsonData = null,
    prevPage = null,
    downloadWeeklyData = null,
    downloadMonthlyData = null,
    forceupdatetime = null,
    isFirst = false,
  } = route.params || {};

  const [languageReady, setLanguageReady] = useState(!isFirst);
  const allCountries = useAppSelector(selectAllCountries);

  const languageCode = useAppSelector(selectLanguageCode);
  const activeChild = useAppSelector(selectActiveChild);
  const bufferAgeBracket = useAppSelector(selectBufferAgeBracket);
  const toggleSwitchVal = useAppSelector(selectLowBandwidth);
  const allDataDownloadFlag = useAppSelector(selectAllDataDownloadFlag);
  const netInfo = useNetInfoHook();
  const [netflag, setnetflag] = useState(false);
  const getAgeWithAgeBrackets = async (prevPage: any): Promise<any> => {
    const alldataarr: any[] = [],
      deltadataarr: any[] = [];
    if (allDataDownloadFlag == true && prevPage != "CountryLangChange") {
      bufferAgeBracket.map((x: any) => deltadataarr.push(x));
    } else {
      const Ages = await getAge(childList, childAge);
      const ageBrackets: any = [];
      childList.map((child: any) => {
        const childAgedays = DateTime.now()
          .diff(DateTime.fromISO(child.birthDate), "days")
          .toObject().days;
        if (childAgedays) {
          if (
            childAgedays >=
            child.taxonomyData.days_to - child.taxonomyData.buffers_days
          ) {
            const i = childAge.findIndex(
              (item: any) => item?.id === child?.taxonomyData?.id
            );
            if (i > -1 && i < childAge.length - 1) {
              const nextchildAgeData = childAge[i + 1];
              if (nextchildAgeData.age_bracket.length > 0) {
                nextchildAgeData.age_bracket.map((ages: any) => {
                  ageBrackets.push(ages);
                });
              }
            }
          }
        }
      });
      const newAges = [...new Set([...Ages, ...ageBrackets])];
      newAges.map((x) => {
        if (bufferAgeBracket.indexOf(x) == -1) {
          alldataarr.push(x);
        } else {
          deltadataarr.push(x);
        }
      });
    }
    return { alldataarr: alldataarr, deltadataarr: deltadataarr };
  };
  const callSagaApi = async (enableImageDownload: any): Promise<any> => {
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
          downloadWeeklyData,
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
          downloadWeeklyData,
          downloadMonthlyData,
          enableImageDownload
        )
      );
    } else if (
      prevPage == "CountryLangChange" ||
      prevPage == "DownloadUpdate" ||
      prevPage == "ForceUpdate" ||
      prevPage == "DownloadAllData"
    ) {
      //when downloading all data replace agebrackets
      await getAgeWithAgeBrackets(prevPage);

      // Replace the parameterless article entry with one explicit full request.
      const downloadRequests = [
        ...apiJsonData.filter((request: any) => request.apiEndpoint !== appConfig.apiConfig.articles),
        ...apiJsonDataGet("all"),
      ];
      if (prevRoute && prevRoute.name && prevRoute.name == "DetailsScreen") {
        console.log("do nothing");
      } else {
        //check download all flag on second downlaodd all click
        if (
          prevPage == "CountryLangChange" ||
          (prevPage == "DownloadAllData" && allDataDownloadFlag == false)
        ) {
          const schemaarray = [
            ArticleEntitySchema,
            VideoArticleEntitySchema,
            DailyHomeMessagesSchema,
            BasicPagesSchema,
            TaxonomySchema,
            MilestonesSchema,
            ChildDevelopmentSchema,
            VaccinationSchema,
            HealthCheckUpsSchema,
            SurveysSchema,
            ActivitiesEntitySchema,
            StandardDevHeightForAgeSchema,
            StandardDevWeightForHeightSchema,
            FAQsSchema,
          ];
          const resolvedPromises = schemaarray.map(async (schema) => {
            await dataRealmCommon.deleteOneByOne(schema);
          });
          await Promise.all(resolvedPromises);
        }
      }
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
          downloadWeeklyData,
          downloadMonthlyData,
          enableImageDownload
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
          downloadWeeklyData,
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
          downloadWeeklyData,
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
          downloadWeeklyData,
          downloadMonthlyData,
          enableImageDownload
        )
      );
    }
  };
  // Only focus and readiness transitions start a download, not progress renders.
  const startupInputs = useCommittedRef(() => ({callSagaApi, netflag, toggleSwitchVal}));
  useFocusEffect(
    React.useCallback(() => {
    const {callSagaApi: inputCallSagaApi, netflag: inputNetflag, toggleSwitchVal: inputToggleSwitchVal} = startupInputs.current();

      if (languageReady && netInfo.isConnected != null && inputNetflag == false) {
        let enableImageDownload = false;
        if (inputToggleSwitchVal == false && netInfo.isConnected == true) {
          enableImageDownload = true;
        } else {
          enableImageDownload = false;
        }
        console.log("keep awake activated");
        setnetflag(true);
        inputCallSagaApi(enableImageDownload);
      }
    }, [netInfo.isConnected, languageReady, startupInputs])
  );
  // Read the current navigation context when initial-language metadata changes.
  const initialLocaleInputs = useCommittedRef(() => ({dispatch, route}));
  useEffect(() => {
    const {dispatch: inputDispatch, route: inputRoute} = initialLocaleInputs.current();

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
          params: {...inputRoute.params, isFirst: false},
        })) return;
      }
      if (active) setLanguageReady(true);
    };
    selectInitialLanguage().catch(error => console.error('Unable to apply initial language', error));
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
