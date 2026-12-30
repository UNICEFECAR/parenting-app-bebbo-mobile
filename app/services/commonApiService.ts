import {CommonActions} from "@react-navigation/native";
import { returnToScreen } from "../navigation/returnToScreen";
import getAllDataToStore, {
  getAllDataOnRetryToStore,
} from "@assets/translations/appOfflineData/getDataToStore";
import AsyncStorage from "@react-native-async-storage/async-storage";
import i18n from "i18next";
import { DateTime } from "luxon";
import { Alert } from "react-native";
import FastImage from "@d11/react-native-fast-image";
import { store } from "../../App";
import { appConfig } from "../instances";
import { dataRealmCommon } from "../database/dbquery/dataRealmCommon";
import { userRealmCommon } from "../database/dbquery/userRealmCommon";
import {
  ActivitiesEntity,
  ActivitiesEntitySchema,
} from "../database/schema/ActivitiesSchema";
import {
  ArticleEntity,
  ArticleEntitySchema,
} from "../database/schema/ArticleSchema";
import {
  BasicPagesEntity,
  BasicPagesSchema,
} from "../database/schema/BasicPagesSchema";
import {
  ChildEntity,
  ChildEntitySchema,
} from "../database/schema/ChildDataSchema";
import {
  VideoArticleEntity,
  VideoArticleEntitySchema,
} from "../database/schema/VideoArticleSchema";
import { CommonApiInterface } from "../interface/interface";
import {
  setDailyArticleGamesCategory,
  setShowedDailyDataCategory,
} from "../redux/reducers/articlesSlice";
import {
  setchatBotData,
  setDownloadedBufferAgeBracket,
} from "../redux/reducers/childSlice";
import { setCountriesStore } from "../redux/reducers/localizationSlice";
import {
  setAllLocalNotificationGenerateType,
  resetAutomaticNotificationHistory,
} from "../redux/reducers/notificationSlice";
import {
  setIncrementalSyncDT,
  setInfoModalOpened,
  setSyncDate,
  setuserIsFirstTime,
} from "../redux/reducers/utilsSlice";
import axiosService from "./axiosService";
import LocalNotifications from "./LocalNotifications";
import { getAllChildren, getAllConfigData, setActiveChild } from "./childCRUD";
import { apiUrlDevelop } from "react-native-dotenv";

export const client =
  "https://raw.githubusercontent.com/UNICEFECAR/parent-buddy-mobile/master/src/translations/";

const commonApiService: CommonApiInterface = async (
  apiEndpoint: string,
  methodname: any,
  postdata: object,
  countryIdOverride?: number
) => {
  const storedata = store.getState();

  const selectedCountry = storedata.selectedCountry?.countrySelectedId || storedata.selectedCountry?.countryId || "";
  const selectedLang = storedata.selectedCountry.languageCode;
  const newurl = appConfig.finalUrl(apiEndpoint, selectedCountry, selectedLang, countryIdOverride);
  const responseData: any = {};
  responseData.apiEndpoint = apiEndpoint;
  console.log(newurl, "[API]", responseData);
  return await axiosService({
    method: methodname,
    url: newurl,
    params: postdata,
  })
    .then((response: any) => {
      responseData.data = response.data;
      responseData.status = response.status;
      return responseData;
    })
    .catch((err: any) => {
      responseData.data = err?.message;
      responseData.status = err?.response?.status;
      return responseData;
    });
};
export const updateIncrementalSyncDT = async (
  response: any,
  dispatch: any,
  _navigation: any,
  _languageCode: string,
  prevPage: string
): Promise<any> => {
  const articleresp = response.find(
    (y: any) => y.apiEndpoint == appConfig.apiConfig.articles
  );
  const videoarticleresp = response.find(
    (y: any) => y.apiEndpoint == appConfig.apiConfig.videoArticles
  );
  const activitiesresp = response.find(
    (y: any) => y.apiEndpoint == appConfig.apiConfig.activities
  );
  // const faqpinnedresp = response.find((y:any)=>y.apiEndpoint == appConfig.faqPinnedContent);
  const faqsresp = response.find(
    (y: any) => y.apiEndpoint == appConfig.apiConfig.faqs
  );
  // const faqupdatedpinnedresp = response.find((y:any)=>y.apiEndpoint == appConfig.faqUpdatedPinnedContent);
  const archiveresp = response.find(
    (y: any) => y.apiEndpoint == appConfig.apiConfig.archive
  );
  if (typeof articleresp?.data?.datetime === "string" && articleresp.data.datetime !== "") {
    if (prevPage != "AddEditChild") {
      dispatch(
        setIncrementalSyncDT({
          key: "articlesDatetime",
          value: articleresp.data.datetime,
        })
      );
    }
  }
  if (typeof videoarticleresp?.data?.datetime === "string" && videoarticleresp.data.datetime !== "") {
    dispatch(
      setIncrementalSyncDT({
        key: "videoArticlesDatetime",
        value: videoarticleresp.data.datetime,
      })
    );
  }
  if (typeof activitiesresp?.data?.datetime === "string" && activitiesresp.data.datetime !== "") {
    dispatch(
      setIncrementalSyncDT({
        key: "activitiesDatetime",
        value: activitiesresp.data.datetime,
      })
    );
  }
  // if(faqpinnedresp && faqpinnedresp != null && faqpinnedresp.data) {
  //   dispatch(setIncrementalSyncDT({key: 'faqPinnedContentDatetime', value: faqpinnedresp.data.datetime}));
  // }
  if (typeof faqsresp?.data?.datetime === "string" && faqsresp.data.datetime !== "") {
    dispatch(
      setIncrementalSyncDT({
        key: "faqsDatetime",
        value: faqsresp.data.datetime,
      })
    );
  }
  // if(faqupdatedpinnedresp && faqupdatedpinnedresp != null && faqupdatedpinnedresp.data) {
  //   dispatch(setIncrementalSyncDT({key: 'faqUpdatedPinnedContentDatetime', value: faqupdatedpinnedresp.data.datetime}));
  // }
  if (typeof archiveresp?.data?.datetime === "string" && archiveresp.data.datetime !== "") {
    dispatch(
      setIncrementalSyncDT({
        key: "archiveDatetime",
        value: archiveresp.data.datetime,
      })
    );
  }
};
export const onAddEditChildSuccess = async (
  response: any,
  dispatch: any,
  navigation: any,
  languageCode: string,
  prevPage: string,
  activeChild: any,
  oldErrorObj: any
): Promise<any> => {
  const artresp = response.find(
    (x: any) => x.apiEndpoint == "articles" && x.status == 200
  );

  if (artresp && artresp != null) {
    const artobj = oldErrorObj.find((x: any) => x.apiEndpoint == "articles");
    if (artobj && artobj != null) {
      const storedata = store.getState();
      const bufferAgeBracket =
        storedata.childData.childDataSet.bufferAgeBracket;
      const childagearray =
        storedata.utilsData.taxonomy.allTaxonomyData != ""
          ? JSON.parse(storedata.utilsData.taxonomy.allTaxonomyData).child_age
          : [];
      const agesarr =
        artobj.postdata.childAge == "all"
          ? childagearray.map((x: any) => x.id)
          : artobj.postdata.childAge.split(",").map(Number);
      const mergedarray = [...new Set([...agesarr, ...bufferAgeBracket])];
      dispatch(setDownloadedBufferAgeBracket(mergedarray));
    }
  }

  returnToScreen(navigation, "ChildProfileScreen");
};
export const onSponsorApiSuccess = async (
  response: any,
  dispatch: any,
  navigation: any,
  languageCode: string,
  prevPage: string
): Promise<any> => {
  const allDatatoStore = await getAllDataToStore(
    languageCode,
    dispatch,
    prevPage
  );
  console.log("allDatatoStore ", prevPage, "--", allDatatoStore);
  // Finish editing before showing Terms, so every Back path returns to the
  // confirmation screen instead of reopening drafts with old route params.
  navigation.dispatch((state: any) => {
    const localization = state.routes.find((route: any) => route.name === "Localization");
    const routes = [
      ...(localization ? [{
        ...localization,
        state: {index: 0, routes: [{name: "CountryLanguageConfirmation"}]},
      }] : []),
      {name: "Terms"},
    ];
    return CommonActions.reset({index: routes.length - 1, routes});
  });
};
export const onCountryApiSuccess = async (
  response: any,
  dispatch: any,
  navigation: any,
  languageCode: string,
  prevPage: string
): Promise<any> => {
  const countriesResponse = response?.find(
    (item: any) => item?.apiEndpoint == appConfig.apiConfig.countryGroups
  );
  if (countriesResponse?.status == 200 && countriesResponse.data?.status == 200) {
    dispatch(setuserIsFirstTime(true));
    dispatch(setCountriesStore(countriesResponse.data.data));
  }
  // Read the persisted response or fall back to the bundled country catalogue,
  // including when every request failed or the retry batch omitted countries.
  await getAllDataToStore(languageCode, dispatch, prevPage);
};
export const onOnLoadApiSuccess = async (
  _response: any,
  dispatch: any,
  navigation: any,
  languageCode: string,
  prevPage: string
): Promise<any> => {
  const allDatatoStore = await getAllDataToStore(
    languageCode,
    dispatch,
    prevPage
  );
  console.log("allDatatoStore ", prevPage, "--", allDatatoStore);
  const allJsonData = await userRealmCommon.getData<ChildEntity>(
    ChildEntitySchema
  );
  if (allJsonData?.length > 0) {
    navigation.replace("ChildSetupList");
  } else {
    navigation.replace("ChildSetup");
  }
};
export const onChildSetupApiSuccess = async (
  response: any,
  dispatch: any,
  navigation: any,
  languageCode: string,
  prevPage: string,
  activeChild: any,
  oldErrorObj: any
): Promise<any> => {
  const artresp = response.find(
    (x: any) => x.apiEndpoint == "articles" && x.status == 200
  );
  if (artresp && artresp != null) {
    const artobj = oldErrorObj.find((x: any) => x.apiEndpoint == "articles");

    if (artobj && artobj != null) {
      const storedata = store.getState();
      const childagearray =
        storedata.utilsData.taxonomy.allTaxonomyData != ""
          ? JSON.parse(storedata.utilsData.taxonomy.allTaxonomyData).child_age
          : [];
      const artarray =
        artobj.postdata.childAge == "all"
          ? childagearray.map((x: any) => x.id)
          : artobj.postdata.childAge.split(",").map(Number);
      dispatch(setDownloadedBufferAgeBracket(artarray));
    }
  }
  //setDownloadedBufferAgeBracket save data from apiJsonData
  const allDatatoStore = await getAllDataToStore(
    languageCode,
    dispatch,
    prevPage,
    activeChild
  );
  console.log("allDatatoStore ", prevPage, "--", allDatatoStore);
  navigation.reset({
    index: 0,
    routes: [
      {
        name: "HomeDrawerNavigator",
      },
    ],
  });
};
export const downloadArticleImages = async (): Promise<any> => {
  // return new Promise(async (resolve, reject) => {
  const databaseData = await dataRealmCommon.getData<ArticleEntity>(
    ArticleEntitySchema
  );
  const databaseDataact = await dataRealmCommon.getData<ActivitiesEntity>(
    ActivitiesEntitySchema
  );
  const databaseDatabasicpg = await dataRealmCommon.getData<BasicPagesEntity>(
    BasicPagesSchema
  );
  const databaseDatavideoart =
    await dataRealmCommon.getData<VideoArticleEntity>(VideoArticleEntitySchema);
  const imageArray: any[] = [];
  databaseData.map((x: any) => {
    if (x.embedded_images && x.embedded_images.length > 0) {
      x.embedded_images.map((y: any) => {
        if (/^https?:\/\//i.test(y)) {
          imageArray.push({ uri: y });
        } else {
          const baseUrl = apiUrlDevelop.replace(/\/api$/, "");
          if (y.startsWith("/")) {
            imageArray.push({ uri: baseUrl + y});
          } else {
            imageArray.push({ uri: baseUrl + "/" + y});
          }
        }
      });
    }
    if (
      x["cover_image"] != "" &&
      x["cover_image"] != null &&
      x["cover_image"] != undefined &&
      x["cover_image"].url != "" &&
      x["cover_image"].url != null &&
      x["cover_image"].url != undefined &&
      (x["cover_image"].url.split("https://")[1] ||
        x["cover_image"].url.split("http://")[1])
    ) {
      imageArray.push({ uri: x.cover_image.url });
    }
  });
  databaseDataact.map((x: any) => {
    if (x.embedded_images && x.embedded_images.length > 0) {
      x.embedded_images.map((y: any) => {
        if (/^https?:\/\//i.test(y)) {
          imageArray.push({ uri: y });
        } else {
          const baseUrl = apiUrlDevelop.replace(/\/api$/, "");
          if (y.startsWith("/")) {
            imageArray.push({ uri: baseUrl + y});
          } else {
            imageArray.push({ uri: baseUrl + "/" + y});
          }
        }
      });
    }
    if (
      x["cover_image"] != "" &&
      x["cover_image"] != null &&
      x["cover_image"] != undefined &&
      x["cover_image"].url != "" &&
      x["cover_image"].url != null &&
      x["cover_image"].url != undefined &&
      (x["cover_image"].url.split("https://")[1] ||
        x["cover_image"].url.split("http://")[1])
    ) {
      imageArray.push({ uri: x.cover_image.url });
    }
  });
  databaseDatabasicpg.map((x: any) => {
    if (x.embedded_images && x.embedded_images.length > 0) {
      x.embedded_images.map((y: any) => {
        if (/^https?:\/\//i.test(y)) {
          imageArray.push({ uri: y });
        } else {
          const baseUrl = apiUrlDevelop.replace(/\/api$/, "");
          if (y.startsWith("/")) {
            imageArray.push({ uri: baseUrl + y});
          } else {
            imageArray.push({ uri: baseUrl + "/" + y});
          }
        }
      });
    }
    if (
      x["cover_image"] != "" &&
      x["cover_image"] != null &&
      x["cover_image"] != undefined &&
      x["cover_image"].url != "" &&
      x["cover_image"].url != null &&
      x["cover_image"].url != undefined &&
      (x["cover_image"].url.split("https://")[1] ||
        x["cover_image"].url.split("http://")[1])
    ) {
      imageArray.push({ uri: x.cover_image.url });
    }
  });
  databaseDatavideoart.map((x: any) => {
    if (x.embedded_images && x.embedded_images.length > 0) {
      x.embedded_images.map((y: any) => {
        if (/^https?:\/\//i.test(y)) {
          imageArray.push({ uri: y });
        } else {
          const baseUrl = apiUrlDevelop.replace(/\/api$/, "");
          if (y.startsWith("/")) {
            imageArray.push({ uri: baseUrl + y});
          } else {
            imageArray.push({ uri: baseUrl + "/" + y});
          }
        }
      });
    }
    if (
      x["cover_image"] != "" &&
      x["cover_image"] != null &&
      x["cover_image"] != undefined &&
      x["cover_image"].url != "" &&
      x["cover_image"].url != null &&
      x["cover_image"].url != undefined &&
      (x["cover_image"].url.split("https://")[1] ||
        x["cover_image"].url.split("http://")[1])
    ) {
      imageArray.push({ uri: x.cover_image.url });
    }
  });

  FastImage.preload(imageArray);
  // });
};
export const onHomeapiSuccess = async (
  response: any,
  dispatch: any,
  navigation: any,
  languageCode: string,
  prevPage: string,
  activeChild: any,
  oldErrorObj: any,
  forceupdatetime: any,
  downloadMonthlyData: any,
  enableImageDownload: any
): Promise<any> => {
  const resolvedPromises = oldErrorObj.map(async (x: any) => {
    const allDatatoStore = await getAllDataOnRetryToStore(
      x.apiEndpoint,
      languageCode,
      dispatch,
      prevPage,
      activeChild
    );
    return allDatatoStore;
  });
  await Promise.all(resolvedPromises);
  dispatch(setInfoModalOpened({ key: "showDownloadPopup", value: false }));
  const errorObj = store.getState().failedOnloadApiObjReducer.errorObj;
  const downloadComplete = errorObj?.length === 0;
  //delete all notifications from slice for all child
  const currentDate = DateTime.now().toMillis();
  if (
    downloadComplete && (
      prevPage == "CountryLangChange" ||
      prevPage == "AppVersionUpdate" ||
      prevPage == "DownloadUpdate" ||
      prevPage == "ForceUpdate" ||
      prevPage == "DownloadAllData"
    )
  ) {
    dispatch(setSyncDate({ key: "monthlyDownloadDate", value: currentDate }));
    if (prevPage == "ForceUpdate") {
      LocalNotifications.cancelAutomaticReminderNotifications();
      dispatch(resetAutomaticNotificationHistory());
      const notiFlagObj = { key: "generateNotifications", value: true };
      dispatch(setInfoModalOpened(notiFlagObj));
      const localNotiFlagObj = {
        generateFlag: true,
        generateType: "add",
        childuuid: "all",
      };
      dispatch(setAllLocalNotificationGenerateType(localNotiFlagObj));
    }
  }
  // A recovered offline onboarding batch establishes the first real download dates.
  if (downloadComplete && prevPage === "Home") {
    const syncDates = store.getState().utilsData;
    if (!syncDates.monthlyDownloadDate) {
      dispatch(setSyncDate({ key: "monthlyDownloadDate", value: currentDate }));
    }
  }
  if (downloadComplete && prevPage == "PeriodicSync") {
    if (downloadMonthlyData == true) {
      dispatch(setSyncDate({ key: "monthlyDownloadDate", value: currentDate }));
    }
  }

  // Record coverage for every successfully persisted full article response,
  // including pending onboarding recovery and monthly downloads.
  for (const articleRequest of oldErrorObj.filter((item: any) =>
    item.apiEndpoint === appConfig.apiConfig.articles &&
    !item.postdata?.datetime && item.postdata?.childAge)) {
    const articlesSaved = response.some((item: any) =>
      item.apiEndpoint === appConfig.apiConfig.articles && item.status === 200 &&
      item.data?.status === 200);
    const articlesPending = errorObj.some((item: any) => item.apiEndpoint === appConfig.apiConfig.articles);
    if (!articlesSaved || articlesPending) continue;
    try {
      const state = store.getState();
      const childAges = state.utilsData.taxonomy.allTaxonomyData
        ? JSON.parse(state.utilsData.taxonomy.allTaxonomyData).child_age || [] : [];
      const downloaded = articleRequest.postdata.childAge === "all"
        ? childAges.map((item: any) => item.id)
        : String(articleRequest.postdata.childAge).split(",").map(Number);
      const existing = state.childData?.childDataSet?.bufferAgeBracket || [];
      dispatch(setDownloadedBufferAgeBracket([...new Set([...existing, ...downloaded])]));
    } catch { /* Keep existing coverage if taxonomy data cannot be read. */ }
  }
  // Use the caller's known version or an early parallel check. The saga ignores
  // late checks so a newer publication is not accidentally acknowledged.
  if (downloadComplete && forceupdatetime != null) {
    try {
      await AsyncStorage.setItem("forceUpdateTime", String(forceupdatetime));
    } catch {
      // Content is already committed. Retain the previous version so a later
      // update check retries acknowledgement without trapping the user here.
      console.warn("Content version acknowledgement deferred");
    }
  }

  if (prevPage == "CountryLangChange" || prevPage == "AppVersionUpdate" || prevPage == "ImportScreen") {
    await userRealmCommon.verifyFavorites();
    // Import has already restored manual alarms from the committed profiles.
    // Automatic reminder generation does not recreate those manual alarms.
    if (prevPage === "CountryLangChange" || prevPage === "AppVersionUpdate") LocalNotifications.cancelAutomaticReminderNotifications();
    dispatch(setDailyArticleGamesCategory({}));
    dispatch(setShowedDailyDataCategory({}));
    dispatch(resetAutomaticNotificationHistory());
    dispatch(setchatBotData([]));
    dispatch(setInfoModalOpened({ key: "allDataDownloadFlag", value: false }));
    const notiFlagObj = { key: "generateNotifications", value: true };
    dispatch(setInfoModalOpened(notiFlagObj));
    const localnotiFlagObj = {
      generateFlag: true,
      generateType: "add",
      childuuid: "all",
    };
    dispatch(setAllLocalNotificationGenerateType(localnotiFlagObj));

  }
  if (prevPage == "DownloadUpdate" && errorObj?.length == 0) {
    const childAge =
      store.getState().utilsData.taxonomy.allTaxonomyData != ""
        ? JSON.parse(store.getState().utilsData.taxonomy.allTaxonomyData)
            .child_age
        : [];
    const taxonomyIds = store.getState().utilsData.taxonomyIds;
    if (taxonomyIds && childAge?.length > 0) {
      setActiveChild(
        languageCode,
        activeChild.uuid,
        dispatch,
        childAge,
        true,
        taxonomyIds?.boyChildGender
      );
      getAllChildren(dispatch, childAge, 0);
      getAllConfigData(dispatch);
    }
    
    Alert.alert(
      i18n.t("downloadUpdateSuccessPopupTitle"),
      i18n.t("downloadUpdateSuccessPopupText"),
      [
        {
          text: i18n.t("downloadUpdateSuccessOkBtn"),
          onPress: async (): Promise<any> => {
            navigation.reset({
              index: 0,
              routes: [
                {
                  name: "HomeDrawerNavigator",
                },
              ],
            });
          },
        },
      ]
    );
  } else if (prevPage == "DownloadAllData" && errorObj?.length == 0) {
    if (enableImageDownload) {
      let imagePreloadFailed = false;
      try {
        await downloadArticleImages();
      } catch {
        imagePreloadFailed = true;
        console.warn("Content saved; image preloading failed");
      }
      Alert.alert(
        i18n.t(imagePreloadFailed ? "generalErrorTitle" : "downloadAllSuccessPopupTitle"),
        i18n.t(imagePreloadFailed ? "generalError" : "downloadAllSuccessPopupText"),
        [
          {
            text: i18n.t("downloadAllSuccessOkBtn"),
            onPress: async (): Promise<any> => {
              dispatch(
                setInfoModalOpened({ key: "allDataDownloadFlag", value: true })
              );
              navigation.reset({
                index: 0,
                routes: [
                  {
                    name: "HomeDrawerNavigator",
                  },
                ],
              });
            },
          },
        ]
      );
    } else {
      Alert.alert(
        i18n.t("downloadAllSuccessPopupTitle"),
        i18n.t("downloadAllSuccessPopupText"),
        [
          {
            text: i18n.t("downloadAllSuccessOkBtn"),
            onPress: async (): Promise<any> => {
              dispatch(
                setInfoModalOpened({ key: "allDataDownloadFlag", value: true })
              );
              navigation.reset({
                index: 0,
                routes: [
                  {
                    name: "HomeDrawerNavigator",
                  },
                ],
              });
            },
          },
        ]
      );
    }
  } else {
    const childAge =
      store.getState().utilsData.taxonomy.allTaxonomyData != ""
        ? JSON.parse(store.getState().utilsData.taxonomy.allTaxonomyData)
            .child_age
        : [];
    const taxonomyIds = store.getState().utilsData.taxonomyIds;
    if (taxonomyIds && childAge?.length > 0) {
      setActiveChild(
        languageCode,
        activeChild.uuid,
        dispatch,
        childAge,
        true,
        taxonomyIds?.boyChildGender
      );
      getAllChildren(dispatch, childAge, 0);
      getAllConfigData(dispatch);
    }
    if(prevPage == "ImportScreen") {
      Alert.alert(
        i18n.t("downloadUpdateSuccessPopupTitle"),
        i18n.t("successOnboardingImport"),
        [
          {
            text: i18n.t("downloadUpdateSuccessOkBtn"),
            onPress: async (): Promise<any> => {
              navigation.reset({
                index: 0,
                routes: [
                  {
                    name: "HomeDrawerNavigator",
                  },
                ],
              });
            },
          },
        ],
        {cancelable: false}
      );
    } else {
        navigation.reset({
          index: 0,
          routes: [
            {
              name: "HomeDrawerNavigator",
            },
          ],
        });
      }
  }
};
export const onHomeSurveyapiSuccess = async (
  _response: any,
  dispatch: any,
  _navigation: any,
  languageCode: string,
  prevPage: string,
  activeChild: any,
  oldErrorObj: any
): Promise<any> => {
  const resolvedPromises = oldErrorObj.map(async (x: any) => {
    const allDatatoStore = await getAllDataOnRetryToStore(
      x.apiEndpoint,
      languageCode,
      dispatch,
      prevPage,
      activeChild
    );
    return allDatatoStore;
  });
  await Promise.all(resolvedPromises);
};
export const onHomeVideoartapiSuccess = async (
  _response: any,
  dispatch: any,
  _navigation: any,
  languageCode: string,
  prevPage: string,
  activeChild: any,
  oldErrorObj: any
): Promise<any> => {
  const resolvedPromises = oldErrorObj.map(async (x: any) => {
    const allDatatoStore = await getAllDataOnRetryToStore(
      x.apiEndpoint,
      languageCode,
      dispatch,
      prevPage,
      activeChild
    );
    return allDatatoStore;
  });
  await Promise.all(resolvedPromises);
};
export const retryAlert = (): any => {
  return new Promise((resolve, reject) => {
    Alert.alert(i18n.t("retryPopupTitle"), i18n.t("retryPopupText"), [
      {
        text: i18n.t("retryCancelPopUpBtn"),
        onPress: (): any => reject("Retry Cancelled"),
        style: "cancel",
      },
      {
        text: i18n.t("retryRetryBtn"),
        onPress: (): any => resolve("Retry success"),
      },
    ]);
  });
};
export const cancelRetryAlert = (): any => {
  return new Promise((resolve) => {
    Alert.alert(i18n.t("cancelRetryPopupTitle"), i18n.t("cancelPopupText"), [
      {
        text: i18n.t("cancelPopUpBtn"),
        onPress: (): any => resolve("cancelRetry success"),
      },
    ]);
  });
};
export const retryAlert1 = (bandwidth: any, toggle: any): any => {
  return new Promise((resolve) => {
    if (bandwidth == 1) {
      bandwidth = i18n.t("lowBandwidth");
    } else {
      bandwidth = i18n.t("highBandwidth");
    }
    if (toggle == 1) {
      toggle = i18n.t("dataSaveron");
    } else {
      toggle = i18n.t("dataSaveroff");
    }
    //"Do you want to switch"+toggle+"data saver mode?"
    setTimeout(() => {
      Alert.alert(bandwidth, toggle, [
        {
          text: i18n.t("retryCancelPopUpBtn"),
          onPress: (): any => resolve("cancel"),
          style: "cancel",
        },
        {
          text: i18n.t("vcIsMeasuredOption1"),
          onPress: (): any => resolve("yes"),
        },
      ]);
    }, 2500);
  });
};
export const deleteArticleNotPinned = async (): Promise<any> => {
  const createresult = await dataRealmCommon.delete(
    ArticleEntitySchema.name,
    "isarticle_pinned!='1'"
  );
  return createresult;
};
export default commonApiService;
