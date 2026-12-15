import {accessibilityLabel} from '../../components/shared/accessibilityLabels';
import {useCommittedRef} from "../../customHooks/useCommittedRef";
import {htmlTextAlign, appLayoutDirection, htmlListRenderers} from "../../localization/layoutDirection";
import { returnToScreen } from "../../navigation/returnToScreen";
import ArticleSpeechPlayer from "@components/ArticleSpeechPlayer";
import ActivitiesCategories from "@components/ActivitiesCategories";
import ArticleCategories from "@components/ArticleCategories";
import FocusAwareStatusBar from "@components/FocusAwareStatusBar";
import {
  ArticleDetailsContainer,
  ArticleHeading,
} from "@components/shared/ArticlesStyle";
import { BgActivityTint } from "@components/shared/BackgroundColors";
import { FlexCol, FlexDirRow } from "@components/shared/FlexBoxStyle";
import {
  HeaderIconView,
  HeaderTitleView,
  HeaderIconPress,
} from "@components/shared/HeaderContainerStyle";
import { IconML } from "@components/shared/Icon";
import RelatedArticles from "@components/shared/RelatedArticles";
import ShareFavButtons from "@components/shared/ShareFavButtons";
import TrackMilestoneView from "@components/shared/TrackMilestoneView";
import VideoPlayer from "@components/VideoPlayer";
import {Heading2, Heading6Bold, ShiftFromBottom5} from '@styles/typography';
import React, { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  ScrollView,
  View,
  BackHandler,
  Dimensions,
  StyleSheet,
  useWindowDimensions,
  Image,
} from "react-native";
import HTML from "react-native-render-html";
import { ThemeContext } from "styled-components/native";
import { useAppSelector } from "../../../App";
import { dataRealmCommon } from "../../database/dbquery/dataRealmCommon";
import {
  ArticleEntity,
  ArticleEntitySchema,
} from "../../database/schema/ArticleSchema";
import RelatedActivities from "@components/shared/RelatedActivities";
import table, {
  tableModel,
  cssRulesFromSpecs,
  defaultTableStylesSpecs,
} from "@native-html/table-plugin";
import WebView from "react-native-webview";
import LoadableImage from "../../services/LoadableImage";
import {
  ADVICE_CATEGORY_SELECTED,
  ADVICE_DETAILS_OPENED,
  GAME_CATEGORY_SELECTED,
  GAME_DETAILS_OPENED,
} from "@assets/data/firebaseEvents";
import { addSpaceToHtml } from "../../services/Utils";
import FastImage from "@d11/react-native-fast-image";
import {
  ActivitiesEntity,
  ActivitiesEntitySchema,
} from "../../database/schema/ActivitiesSchema";
import {
  VideoArticleEntity,
  VideoArticleEntitySchema,
} from "../../database/schema/VideoArticleSchema";
import iframe, { iframeModel } from "@native-html/iframe-plugin";
import RelatedVideoArticles from "@components/shared/RelatedVideoArticles";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { bgcolorBlack2, bgcolorWhite2 } from "@styles/style";
import useNetInfoHook from "../../customHooks/useNetInfoHook";
import { logEvent } from "../../services/EventSyncService";
import { ViewDetailsEntity } from "../../database/schema/ArticleActivityViewSchema";
import { appConfig } from "../../instances";
import { selectArticleCategoryArray } from "../../services/selectors";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getHtmlOfflineImageSource } from "../../services/imageResolver";

const styles = StyleSheet.create({
  defaultImage: { height: 200, width: "100%" },
  flex1: { flex: 1 },
  htmlCode: { color: bgcolorBlack2, fontSize: 16, margin: 0, padding: 0 },
  htmlSummaryCode: { fontFamily: "roboto-regular", fontSize: 16 },
  htmlTitleCode: {
    color: bgcolorBlack2,
    fontFamily: "roboto-bold",
    fontWeight: 700,
    fontSize: 20,
    lineHeight: 28,
    padding: 0,
  },
  marginBottom10: { marginBottom: 10 },
  maxHeight50: { maxHeight: 50 },
  scrollView: { backgroundColor: bgcolorWhite2, flex: 4 },
});
export type RelatedArticlesProps = {
  relatedArticles?: any;
  category?: any;
  currentId?: any;
  headerColor?: any;
  backgroundColor?: any;
  listCategoryArray?: any;
  navigation?: any;
  fromScreen?: any;
  currentSelectedChildId?: any;
  queryText?: any;
};
const DetailsScreen = ({ route, navigation }: any): any => {
  const netInfo = useNetInfoHook();
  const themeContext = useContext(ThemeContext);
  const {
    fromCd,
    headerColor,
    fromScreen,
    backgroundColor,
    detailData,
    listCategoryArray,
    selectedChildActivitiesData,
    currentSelectedChildId,
    fromAdditionalScreen,
    queryText,
  } = route.params;
  console.log(netInfo,"netInfo",detailData,"..detailData...",fromScreen,"...fromScreen..");
  let newHeaderColor, newBackgroundColor;
  if (
    fromScreen === "Activities" ||
    fromScreen === "FirebaseActivities" ||
    fromScreen === "MileStoneActivity" ||
    fromScreen === "HomeAct" ||
    fromScreen === "FavActivities"
  ) {
    newHeaderColor = headerColor;
    newBackgroundColor = backgroundColor;
  } else {
    newHeaderColor = themeContext?.colors.ARTICLES_COLOR;
    newBackgroundColor = themeContext?.colors.ARTICLES_TINTCOLOR;
  }
  const favoriteadvices = useAppSelector(
    (state: any) => state.childData.childDataSet.favoriteadvices
  );
  const favoritegames = useAppSelector(
    (state: any) => state.childData.childDataSet.favoritegames
  );
  const speechLanguage = useAppSelector((state: any) => state.selectedCountry.luxonLocale || state.selectedCountry.languageCode);
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [detailDataToUse, setDetailDataToUse] = useState<any>({});
  const { width } = useWindowDimensions();
  const adviceval =
    fromScreen === "Activities" ||
    fromScreen === "FirebaseActivities" ||
    fromScreen === "MileStoneActivity" ||
    fromScreen === "HomeAct" ||
    fromScreen === "FavActivities"
      ? false
      : true;
  const onHeaderBack = React.useCallback((): any => {
    const navigateBack = (destination: any, params?: any): void => {
      returnToScreen(navigation, destination, params);
    };
    console.log(fromScreen, "/", fromCd);
    if (fromScreen == "ChildDevelopment") {
      if (fromCd == true) {
        navigateBack("Home", {
          screen: "Articles",
          params: {
            categoryArray: listCategoryArray,
            backClicked: "no",
          },
          merge: true,
        });
      } else {
        navigateBack({
          name: fromScreen == "ChildgrowthTab2" ? "ChildgrowthTab" : fromScreen,
          params: { currentSelectedChildId: currentSelectedChildId },
          merge: true,
        });
      }
    } else if (fromScreen == "Home") {
      if (fromCd == true) {
        navigateBack("Home", {
          screen: "Articles",
          params: {
            categoryArray: listCategoryArray,
            backClicked: "no",
          },
          merge: true,
        });
      } else {
        navigateBack("Home", {
          screen: "Home",
          params: { categoryArray: listCategoryArray, backClicked: "yes" },
          merge: true,
        });
      }
    } else if (fromScreen == "MileStone" || fromScreen == "MileStoneActivity") {
      navigateBack({
        name: "ChildDevelopment",
        params: { currentSelectedChildId: currentSelectedChildId },
        merge: true,
      });
    } else if (fromScreen == "Activities") {
      navigateBack({
        name: fromScreen == "ChildgrowthTab2" ? "ChildgrowthTab" : fromScreen,
        params: {
          categoryArray: listCategoryArray,
          currentSelectedChildId: currentSelectedChildId,
          backClicked: "yes",
        },
        merge: true,
      });
    } else if (fromScreen == "Articles") {
      navigateBack({
        name: fromScreen == "ChildgrowthTab2" ? "ChildgrowthTab" : fromScreen,
        params: {
          categoryArray: listCategoryArray,
          currentSelectedChildId: currentSelectedChildId,
          backClicked: "yes",
        },
        merge: true,
      });
    } else if (fromScreen == "FirebaseActivities") {
      navigateBack("Home", {
        screen: "Activities",
        params: {
          categoryArray: listCategoryArray,
          currentSelectedChildId: currentSelectedChildId,
          backClicked: "no",
        },
        merge: true,
      });
    } else if (fromScreen == "FirebaseVaccinationTab") {
      navigateBack("Home", {
        screen: "Tools",
        params: {
          screen: "VaccinationTab",
        },
        merge: true,
      });
    } else if (fromScreen == "FirebaseHealthCheckupsTab") {
      console.log(fromScreen, "fromScreen");
      navigateBack("Home", {
        screen: "Tools",
        params: {
          screen: "HealthCheckupsTab",
        },
        merge: true,
      });
    } else if (fromScreen == "FirebaseArticles") {
      const screenName = route.name;
      console.log("Articles callled", screenName);
      navigateBack("Home", {
        screen: "Articles",
        params: {
          categoryArray: listCategoryArray,
          backClicked: "no",
        },
        merge: true,
      });
    } else if (fromScreen == "HomeAct" || fromScreen == "HomeArt") {
      if (fromAdditionalScreen == "DailyScreen") {
        navigateBack("Home", {
          screen: "Home",
          params: { categoryArray: listCategoryArray, backClicked: "yes" },
          merge: true,
        });
      } else {
        navigateBack({
          name:
            fromScreen == "HomeAct" || fromScreen == "HomeArt"
              ? "Home"
              : fromScreen,
          params: { categoryArray: listCategoryArray, backClicked: "yes" },
          merge: true,
        });
      }
    } else if (fromScreen == "FavActivities" || fromScreen == "FavArticles") {
      navigateBack({
        name:
          fromScreen == "FavActivities" || fromScreen == "FavArticles"
            ? "Favourites"
            : fromScreen,
        params: {
          tabIndex: fromScreen == "FavArticles" ? 0 : 1,
          backClicked: "yes",
        },
        merge: true,
      });
    } else {
      console.log("else callled");
      navigateBack({
        name: fromScreen == "ChildgrowthTab2" ? "ChildgrowthTab" : fromScreen,
        params: { categoryArray: listCategoryArray, backClicked: "yes" },
        merge: true,
      });
    }
  }, [navigation, fromScreen, fromCd, fromAdditionalScreen, listCategoryArray, currentSelectedChildId, route.name]);
  useFocusEffect(React.useCallback(() => {
    const backAction = (): any => {
      //console.log("dwferfef")
      onHeaderBack();
      return true;
    };

    const backHandler = BackHandler.addEventListener(
      "hardwareBackPress",
      backAction
    );
    const unsubscribeGesture = navigation.addListener("gestureEnd", backAction);

    return (): any => {
      unsubscribeGesture();
      backHandler.remove();
    };
  }, [navigation, onHeaderBack]));
  // Count each detail transition once; network/UI rerenders are not new views.
  const viewInputs = useCommittedRef(() => ({fromScreen, netInfo, onHeaderBack, t}));
  useEffect(() => {
    const {fromScreen: inputFromScreen, netInfo: inputNetInfo, onHeaderBack: inputOnHeaderBack, t: inputT} = viewInputs.current();

    const functionOnLoad = async (): Promise<any> => {
      if (
        inputFromScreen == "VaccinationTab" ||
        inputFromScreen == "FirebaseVaccinationTab" ||
        inputFromScreen == "Articles" ||
        inputFromScreen == "FirebaseArticles" ||
        inputFromScreen == "HealthCheckupsTab" ||
        inputFromScreen == "FirebaseHealthCheckupsTab" ||
        inputFromScreen == "AddChildHealthCheckup" ||
        inputFromScreen == "AddChildVaccination" ||
        inputFromScreen == "MileStone" ||
        inputFromScreen == "HomeArt" ||
        inputFromScreen == "FavArticles" ||
        inputFromScreen == "SupportChat"
      ) {
        console.log(detailData, "..detailData..");

        if (typeof detailData == "number") {
          const articleData =
            await dataRealmCommon.getFilteredData<ArticleEntity>(
              ArticleEntitySchema,
              'id == "' + detailData + '"'
            );
          if (articleData && articleData.length > 0) {
            setDetailDataToUse(articleData[0]);
            if (
              inputFromScreen === "Activities" ||
              inputFromScreen === "FirebaseActivities" ||
              inputFromScreen === "MileStoneActivity" ||
              inputFromScreen === "HomeAct" ||
              inputFromScreen === "FavActivities"
            ) {
              const eventGameCatData = {
                name:
                  GAME_CATEGORY_SELECTED +
                  "_" +
                  (articleData?.[0]?.activity_category != null ? articleData[0].activity_category : 0),
              };
              const eventData = {
                name: GAME_DETAILS_OPENED,
                params: {
                  game_id: articleData?.[0]?.id != null ? articleData[0].id : 0,
                  game_category_id: articleData?.[0]?.activity_category != null ? articleData[0].activity_category : 0,
                },
              };
              await logEvent(eventGameCatData, inputNetInfo.isConnected);
              await logEvent(eventData, inputNetInfo.isConnected);
            } else {
              const eventAdviceCatData = {
                name: ADVICE_CATEGORY_SELECTED + "_" + (articleData?.[0]?.category != null ? articleData[0].category : 0),
              };
              const eventData = {
                name: ADVICE_DETAILS_OPENED,
                params: {
                  advise_id: articleData?.[0]?.id != null ? articleData[0].id : 0,
                  advice_catergory_id: articleData?.[0]?.category != null ? articleData[0].category : 0,
                },
              };
              await logEvent(eventAdviceCatData, inputNetInfo.isConnected);
              await logEvent(eventData, inputNetInfo.isConnected);
            }
          } else {
            const videoarticleData =
              await dataRealmCommon.getFilteredData<VideoArticleEntity>(
                VideoArticleEntitySchema,
                'id == "' + detailData + '"'
              );
            if (videoarticleData && videoarticleData.length > 0) {
              setDetailDataToUse(videoarticleData[0]);
              if (
                inputFromScreen === "Activities" ||
                inputFromScreen === "FirebaseActivities" ||
                inputFromScreen === "MileStoneActivity" ||
                inputFromScreen === "HomeAct" ||
                inputFromScreen === "FavActivities"
              ) {
                const eventGameCatData = {
                  name:
                    GAME_CATEGORY_SELECTED +
                    "_" +
                    (videoarticleData?.[0]?.activity_category != null ? videoarticleData[0].activity_category : 0),
                };
                const eventGameDetailsData = {
                  name: GAME_DETAILS_OPENED,
                  params: {
                    game_id: videoarticleData?.[0]?.id != null ? videoarticleData[0].id : 0,
                    game_category_id: videoarticleData?.[0]?.activity_category != null ? videoarticleData[0].activity_category : 0,
                  },
                };
                await logEvent(eventGameCatData, inputNetInfo.isConnected);
                await logEvent(eventGameDetailsData, inputNetInfo.isConnected);
              } else {
                const eventAdviceCatData = {
                  name:
                    ADVICE_CATEGORY_SELECTED +
                    "_" +
                    (videoarticleData?.[0]?.category != null ? videoarticleData[0].category : 0),
                };
                const eventAdviceDetailsData = {
                  name: ADVICE_DETAILS_OPENED,
                  params: {
                    advise_id: videoarticleData?.[0]?.id ? videoarticleData[0].id : 0,
                    advice_catergory_id: videoarticleData?.[0]?.category != null ? videoarticleData[0].category : 0,
                  },
                };
                await logEvent(eventAdviceCatData, inputNetInfo.isConnected);
                await logEvent(eventAdviceDetailsData, inputNetInfo.isConnected);
              }
            } else {
              //show alert and back function
              Alert.alert(
                inputT("detailScreenNoDataPopupTitle"),
                inputT("newdetailScreenNoDataPopupText"),
                [
                  {
                    text: inputT("detailScreenNoDataOkBtn"),
                    onPress: (): any => inputOnHeaderBack(),
                  },
                ]
              );
            }
          }
        } else if (typeof detailData == "object") {
          setDetailDataToUse(detailData);
          if (
            inputFromScreen === "Activities" ||
            inputFromScreen === "FirebaseActivities" ||
            inputFromScreen === "MileStoneActivity" ||
            inputFromScreen === "HomeAct" ||
            inputFromScreen === "FavActivities"
          ) {
            const eventGameCatData = {
              name:
                GAME_CATEGORY_SELECTED + "_" + (detailData?.activity_category != null ? detailData.activity_category : 0),
            };
            const eventGameDetailsData = {
              name: GAME_DETAILS_OPENED,
              params: {
                game_id: detailData?.id ? detailData.id : 0,
                game_category_id: detailData?.activity_category != null ? detailData.activity_category : 0,
              },
            };
            await logEvent(eventGameCatData, inputNetInfo.isConnected);
            await logEvent(eventGameDetailsData, inputNetInfo.isConnected);
          } else {
            const eventAdviceCatData = {
              name: ADVICE_CATEGORY_SELECTED + "_" + (detailData?.category != null ? detailData.category : 0),
            };
            const eventAdviceDetailsData = {
              name: ADVICE_DETAILS_OPENED,
              params: {
                advise_id: detailData?.id != null ? detailData.id : 0,
                advice_catergory_id: detailData?.category != null ? detailData.category : 0,
              },
            };
            await logEvent(eventAdviceCatData, inputNetInfo.isConnected);
            await logEvent(eventAdviceDetailsData, inputNetInfo.isConnected);
          }
        }
      } else {
        if (
          inputFromScreen == "HomeAct" ||
          inputFromScreen == "Activities" ||
          inputFromScreen === "FirebaseActivities"
        ) {
          if (typeof detailData == "number") {
            const activityData =
              await dataRealmCommon.getFilteredData<ActivitiesEntity>(
                ActivitiesEntitySchema,
                'id == "' + detailData + '"'
              );
            if (activityData && activityData.length > 0) {
              setDetailDataToUse(activityData[0]);
              if (
                inputFromScreen === "Activities" ||
                inputFromScreen === "FirebaseActivities" ||
                inputFromScreen === "MileStoneActivity" ||
                inputFromScreen === "HomeAct" ||
                inputFromScreen === "FavActivities"
              ) {
                const eventGameCatData = {
                  name:
                    GAME_CATEGORY_SELECTED +
                    "_" +
                    (activityData?.[0]?.activity_category != null ? activityData[0].activity_category : 0) ,
                };
                const eventGameDetailsData = {
                  name: GAME_DETAILS_OPENED,
                  params: {
                    game_id: activityData?.[0]?.id != null ? activityData[0].id : 0,
                    game_category_id: activityData?.[0]?.activity_category != null ? activityData[0].activity_category : 0,
                  },
                };
                await logEvent(eventGameCatData, inputNetInfo.isConnected);
                await logEvent(eventGameDetailsData, inputNetInfo.isConnected);
              } else {
                const eventAdviceCatData = {
                  name:
                    ADVICE_CATEGORY_SELECTED + "_" + (activityData?.[0]?.category != null ? activityData[0].category : 0),
                };
                const eventAdviceDetailsData = {
                  name: ADVICE_DETAILS_OPENED,
                  params: {
                    advise_id: activityData?.[0]?.id != null ? activityData[0].id : 0,
                    advice_catergory_id: activityData?.[0]?.category != null ? activityData[0].category : 0,
                  },
                };
                await logEvent(eventAdviceCatData, inputNetInfo.isConnected);
                await logEvent(eventAdviceDetailsData, inputNetInfo.isConnected);
              }
            } else {
              //show alert and back function
              Alert.alert(
                inputT("detailScreenNoDataPopupTitle"),
                inputT("newdetailScreenNoDataPopupText"),
                [
                  {
                    text: inputT("detailScreenNoDataOkBtn"),
                    onPress: (): any => inputOnHeaderBack(),
                  },
                ]
              );
            }
          } else {
            setDetailDataToUse(detailData);
            if (
              inputFromScreen === "Activities" ||
              inputFromScreen === "FirebaseActivities" ||
              inputFromScreen === "MileStoneActivity" ||
              inputFromScreen === "HomeAct" ||
              inputFromScreen === "FavActivities"
            ) {
              const eventGameCatData = {
                name:
                  GAME_CATEGORY_SELECTED + "_" + (detailData?.activity_category != null ? detailData.activity_category : 0),
              };
              const eventGameDetailsData = {
                name: GAME_DETAILS_OPENED,
                params: {
                  game_id: detailData.id,
                  game_category_id: detailData?.activity_category != null ? detailData.activity_category : 0,
                },
              };
              await logEvent(eventGameCatData, inputNetInfo.isConnected);
              await logEvent(eventGameDetailsData, inputNetInfo.isConnected);
            } else {
              const eventAdviceCatData = {
                name: ADVICE_CATEGORY_SELECTED + "_" + (detailData?.category != null ? detailData.category : 0),
              };
              const eventAdviceDetailsData = {
                name: ADVICE_DETAILS_OPENED,
                params: {
                  advise_id: detailData?.id != null ? detailData.id : 0,
                  advice_catergory_id: detailData?.category != null ? detailData.category : 0,
                },
              };
              await logEvent(eventAdviceCatData, inputNetInfo.isConnected);
              await logEvent(eventAdviceDetailsData, inputNetInfo.isConnected);
            }
          }
        } else {
          console.log("detailData in else--",detailData)
          setDetailDataToUse(detailData);
          if (
            inputFromScreen === "Activities" ||
            inputFromScreen === "FirebaseActivities" ||
            inputFromScreen === "MileStoneActivity" ||
            inputFromScreen === "HomeAct" ||
            inputFromScreen === "FavActivities"
          ) {
            const eventGameCatData = {
              name:
                GAME_CATEGORY_SELECTED + "_" + (detailData?.activity_category != null ? detailData.activity_category : 0),
            };
            const eventGameDetailsData = {
              name: GAME_DETAILS_OPENED,
              params: {
                game_id: detailData?.id != null ? detailData.id : 0,
                game_category_id: detailData?.activity_category != null ? detailData.activity_category : 0,
              },
            };
            await logEvent(eventGameCatData, inputNetInfo.isConnected);
            await logEvent(eventGameDetailsData, inputNetInfo.isConnected);
          } else {
            const eventAdviceCatData = {
              name: ADVICE_CATEGORY_SELECTED + "_" + (detailData?.category != null ? detailData.category : 0),
            };
            const eventAdviceDetailsData = {
              name: ADVICE_DETAILS_OPENED,
              params: {
                advise_id: detailData?.id != null ? detailData.id : 0,
                advice_catergory_id: detailData?.category != null ? detailData.category : 0,
              },
            };
            await logEvent(eventAdviceCatData, inputNetInfo.isConnected);
            await logEvent(eventAdviceDetailsData, inputNetInfo.isConnected);
          }
        }
      }

      const realm = await dataRealmCommon.openRealm();
      if (
        inputFromScreen === "Activities" ||
        inputFromScreen === "Articles" ||
        inputFromScreen === "FirebaseActivities" ||
        inputFromScreen === "MileStoneActivity" ||
        inputFromScreen === "FavActivities" ||
        inputFromScreen === "VaccinationTab" ||
        inputFromScreen === "FirebaseVaccinationTab" ||
        inputFromScreen === "FirebaseArticles" ||
        inputFromScreen === "HealthCheckupsTab" ||
        inputFromScreen === "FirebaseHealthCheckupsTab" ||
        inputFromScreen === "AddChildHealthCheckup" ||
        inputFromScreen === "AddChildVaccination" ||
        inputFromScreen === "MileStone" ||
        inputFromScreen === "FavArticles" ||
        inputFromScreen === "SupportChat"
      ) {
        if (detailData.type == "Article") {
          const articleVisitCount: any = realm
            ?.objects<ViewDetailsEntity>("ArticleActivityView")
            .filter((item: any) => item.id === detailData.id);
          console.log("articleVisitCount visit count", articleVisitCount);
          realm?.write(() => {
            const articleEvent = realm.create(
              "ArticleActivityView",
              {
                id: detailData?.id,
                type: "Article",
                isViewed: true,
                viewCount:
                  articleVisitCount.length > 0
                    ? articleVisitCount[0].viewCount + 1
                    : 1,
              },
              Realm.UpdateMode.Modified
            );
            console.log("Artcile Evrnt", articleEvent);
          });
        } else {
          const activityVisitCount: any = realm
            ?.objects<ViewDetailsEntity>("ArticleActivityView")
            .filter((item: any) => item.id === detailData.id);
          console.log(
            "Activity visit count",
            activityVisitCount,
            detailData?.id
          );
          realm?.write(() => {
            const activityEvent = realm.create(
              "ArticleActivityView",
              {
                id: detailData?.id,
                type: "Activity",
                isViewed: true,
                viewCount:
                  activityVisitCount.length > 0
                    ? activityVisitCount[0].viewCount + 1
                    : 1,
              },
              Realm.UpdateMode.Modified
            );
            console.log("Activity Evrnt", activityEvent);
          });
        }
      }
    };
    functionOnLoad();
    return (): any => {
      console.log("in return");
    };
  }, [detailData, viewInputs]);

  const categoryData = useAppSelector(selectArticleCategoryArray);
  const toggleSwitchVal = useAppSelector((state: any) =>
    state.bandWidthData?.lowbandWidth ? state.bandWidthData.lowbandWidth : false
  );
  const videoIsFocused = useIsFocused();
  console.log(videoIsFocused, "..videoIsFocused");
  const [filterArray, setFilterArray] = useState([]);
  const fromPage = "Details";
  const setNewFilteredArticleData = (itemId: any): any => {
    navigation.navigate({
      name: fromScreen,
      params: {
        categoryArray: itemId,
        backClicked: "no",
        currentSelectedChildId,
      },
      merge: true,
    });
  };

  const onFilterArrayChange = (newFilterArray: any): any => {
    setFilterArray(newFilterArray);
  };

const renderHtmlImage = ({ tnode }: any): any => {
  const src = tnode?.attributes?.src;

  if (!src) {
    return null;
  }

  const offlineSource = getHtmlOfflineImageSource(
    src,
    appConfig.offlineImageMap
  );

  if (!offlineSource) {
    return null;
  }

  const asset = Image.resolveAssetSource(offlineSource);

  const imageWidth = Dimensions.get("window").width - 30;

  const imageHeight =
    asset?.width && asset?.height
      ? (imageWidth * asset.height) / asset.width
      : 220;

  return (
    <FastImage
      source={offlineSource}
      style={{
        width: imageWidth,
        height: imageHeight,
        alignSelf: "center",
        marginTop: 10,
        marginBottom: 10,
      }}
      resizeMode={FastImage.resizeMode.contain}
    />
  );
};

  const cssRules = cssRulesFromSpecs({
    ...defaultTableStylesSpecs,
    thOddBackground: "transparent",
    thEvenBackground: "transparent",
    trOddBackground: "transparent",
    trEvenBackground: "transparent",
    // fontFamily: '"Open Sans"' // beware to quote font family name!
  });

  const highlightWord = (content: string, query: string[]): any => {
    if (typeof content !== "string") {
      return "";
    }

    let highlightedContent = content; // Initialize with original content

    query.forEach((item) => {
      const regex = new RegExp(`${item.trim()}`, "gi");
      if (item.length > 2) {
        highlightedContent = highlightedContent.replace(
          regex,
          '<span style="background-color: rgba(255, 141, 107, 0.4);">$&</span>'
        );
      }
    });

    return highlightedContent;
  };

  const highlightTextWithoutImages = (
    jsonContent: string,
    wordToHighlight: string[]
  ): string => {
    console.log("JsonContent is", jsonContent);
    const parts = jsonContent.split(/(<img[^>]*>)/i);

    // Map each part and add spaces around the word if it is not inside an img tag
    const modifiedParts = parts.map((part: any): any => {
      if (!/<img[^>]*>/i.test(part)) {
        return highlightWord(part, wordToHighlight); // Pass wordToHighlight array here
      }
      return part;
    });
    return modifiedParts.join("");
  };

  const highlightedTitle =
    queryText != undefined
      ? queryText.length !== 0
        ? highlightWord(detailDataToUse?.title, queryText)
        : detailDataToUse?.title
      : detailDataToUse?.title;

  const highlightedSummary =
    queryText != undefined
      ? queryText.length !== 0
        ? highlightWord(detailDataToUse?.summary, queryText)
        : detailDataToUse?.summary
      : detailDataToUse?.summary;

  const highlightTitleSummary = (
    highlightData: string,
    isTitle: boolean
  ): any => {
    console.log("isTitle is", isTitle);
    return (
      <View style={styles.marginBottom10}>
        <HTML
          contentWidth={width}
          source={{ html: addSpaceToHtml(highlightData) }}
          key={detailDataToUse.id}
          baseStyle={{...(isTitle ? styles.htmlTitleCode : styles.htmlSummaryCode), direction: appLayoutDirection()}} renderersProps={htmlListRenderers}
          tagsStyles={{
            img: { maxWidth: Dimensions.get("window").width },
            p: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
            h1: { marginBottom: 0, marginTop: 10, textAlign: htmlTextAlign() },
            h2: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
            h3: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
            h4: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
            h5: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
            h6: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
            span: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
            li: { textAlign: htmlTextAlign() },
            br: { height: 0 },
            iframe: { maxWidth: "100%", height: 200 },
          }}
          WebView={WebView}
          defaultWebViewProps={{renderToHardwareTextureAndroid: true}}
        />
      </View>
    );
  };

  return (
    <>
      {detailDataToUse ? (
        <View style={[styles.flex1, { backgroundColor: newHeaderColor, paddingBottom: insets.bottom }]}>
          <FocusAwareStatusBar
            animated={true}
            backgroundColor={newHeaderColor}
          />
          <FlexDirRow
            style={[
              styles.maxHeight50,
              {
                backgroundColor: newHeaderColor,
              },
            ]}
          >
            <HeaderIconView>
              <HeaderIconPress accessibilityLabel={accessibilityLabel(t, 'a11yBack')} accessibilityRole="button" testID="content-back" onPress={onHeaderBack}>
                <IconML name={"ic_back"} color="#000" size={15} />
              </HeaderIconPress>
            </HeaderIconView>
            <HeaderTitleView>
              <Heading2 numberOfLines={1}>{detailDataToUse?.title}</Heading2>
            </HeaderTitleView>
          </FlexDirRow>

          <ScrollView overScrollMode="never" style={styles.scrollView}>
            <View>
              {netInfo.isConnected == true && detailDataToUse &&
              detailDataToUse.cover_video &&
              detailDataToUse.cover_video.url != "" &&
              detailDataToUse.cover_video.url != undefined ? (
                videoIsFocused == true ? (
                  <VideoPlayer
                    selectedPinnedArticleData={detailDataToUse}
                  ></VideoPlayer>
                ) : null
              ) : (
                <LoadableImage
                  style={styles.defaultImage}
                  item={detailDataToUse}
                  toggleSwitchVal={toggleSwitchVal}
                  resizeMode={FastImage.resizeMode.cover}
                />
             
              )}
            </View>
            {adviceval == true ? (
              <ShareFavButtons testID="content-detail"
                backgroundColor={newHeaderColor}
                item={detailDataToUse}
                isFavourite={
                  favoriteadvices.findIndex(
                    (x: any) => x == detailDataToUse?.id
                  ) > -1
                    ? true
                    : false
                }
                isAdvice={adviceval}
              />
            ) : (
              <ShareFavButtons testID="content-detail"
                backgroundColor={newHeaderColor}
                item={detailDataToUse}
                isFavourite={
                  favoritegames.findIndex(
                    (x: any) => x == detailDataToUse?.id
                  ) > -1
                    ? true
                    : false
                }
                isAdvice={adviceval}
              />
            )}
            <ArticleDetailsContainer>
              <ShiftFromBottom5>
                {detailDataToUse &&
                detailDataToUse?.category &&
                detailDataToUse?.category != 0 ? (
                  <Heading6Bold>
                    {
                      categoryData.filter(
                        (x: any) => x.id == detailDataToUse.category
                      )[0].name
                    }
                  </Heading6Bold>
                ) : null}
              </ShiftFromBottom5>
              {detailDataToUse && detailDataToUse.title
                ? highlightTitleSummary(addSpaceToHtml(highlightedTitle), true)
                : null}

              <ArticleSpeechPlayer
                key={`${detailDataToUse?.id}-${speechLanguage}`}
                title={detailDataToUse?.title}
                summary={detailDataToUse?.summary}
                body={detailDataToUse?.body}
                language={speechLanguage}
                active={videoIsFocused}
                backgroundColor={newBackgroundColor}
                borderColor={newHeaderColor}
              />

              {detailDataToUse && detailDataToUse.summary
                ? highlightTitleSummary(
                    addSpaceToHtml(highlightedSummary),
                    false
                  )
                : null}

              {detailDataToUse && detailDataToUse.body ? (
                <HTML
                  contentWidth={width}
                  source={{
                    html:
                      queryText != undefined
                        ? queryText.length != 0
                          ? addSpaceToHtml(
                              highlightTextWithoutImages(
                                detailDataToUse?.body,
                                queryText
                              )
                            )
                          : addSpaceToHtml(detailDataToUse?.body)
                        : addSpaceToHtml(detailDataToUse?.body),
                  }}
                  key={detailDataToUse.id}
                  baseStyle={{...(styles.htmlCode), direction: appLayoutDirection()}}
                  ignoredStyles={["color", "fontSize", "fontFamily"]}
                  tagsStyles={{
                    img: { maxWidth: Dimensions.get("window").width - 30 },
                    p: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
                    h1: { marginBottom: 0, marginTop: 10, textAlign: htmlTextAlign() },
                    h2: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
                    h3: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
                    h4: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
                    h5: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
                    h6: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
                    span: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
                    li: { textAlign: htmlTextAlign() },
                    br: { height: 0 },
                    iframe: { maxWidth: "100%", height: 200 },
                  }}
                  renderers={netInfo.isConnected
                    ? {
                        table,
                        iframe,
                      }
                    : {
                        table,
                        iframe,
                        img: renderHtmlImage,
                      }}
                  customHTMLElementModels={{
                    table: tableModel,
                    iframe: iframeModel,
                  }}
                  WebView={WebView}
                  renderersProps={{...htmlListRenderers,
                    table: {
                      cssRules,
                      // Put the table config here (previously,
                      // the first argument of makeTableRenderer)
                    },
                    iframe: { webViewProps: { allowsFullscreenVideo: true } },
                  }}
                />
              ) : null}
            </ArticleDetailsContainer>
            {fromScreen === "Articles" || fromScreen === "FirebaseArticles" ? (
              <>
                <FlexCol style={{ backgroundColor: newBackgroundColor }}>
                  <RelatedArticles
                    relatedArticles={detailDataToUse?.related_articles}
                    category={detailDataToUse?.category}
                    fromScreen={fromScreen}
                    currentId={detailDataToUse?.id}
                    headerColor={newHeaderColor}
                    backgroundColor={newBackgroundColor}
                    listCategoryArray={listCategoryArray}
                    navigation={navigation}
                    currentSelectedChildId={currentSelectedChildId}
                  />

                  <RelatedVideoArticles
                    relatedArticles={
                      detailDataToUse?.related_video_articles
                        ? detailDataToUse?.related_video_articles
                        : []
                    }
                    category={detailDataToUse?.category}
                    fromScreen={fromScreen}
                    currentId={detailDataToUse?.id}
                    headerColor={newHeaderColor}
                    backgroundColor={newBackgroundColor}
                    listCategoryArray={listCategoryArray}
                    navigation={navigation}
                    currentSelectedChildId={currentSelectedChildId}
                  />

                  <ArticleHeading>
                    <Heading2>{t("detailScreenArticleHeader")}</Heading2>
                  </ArticleHeading>
                  <ArticleCategories
                    borderColor={newHeaderColor}
                    filterOnCategory={setNewFilteredArticleData}
                    fromPage={fromPage}
                    isSelectedPregnancy={
                      currentSelectedChildId == appConfig.pregnancyId
                    }
                    filterArray={filterArray}
                    onFilterArrayChange={onFilterArrayChange}
                  />
                </FlexCol>
              </>
            ) : null}
            {fromScreen === "ChildgrowthTab" ||
            fromScreen === "ChildgrowthTab2" ||
            fromScreen == "VaccinationTab" ||
            fromScreen == "FirebaseVaccinationTab" ||
            fromScreen == "HealthCheckupsTab" ||
            fromScreen == "FirebaseHealthCheckupsTab" ||
            fromScreen == "AddChildVaccination" ||
            fromScreen == "AddChildHealthCheckup" ||
            fromScreen == "MileStone" ||
            fromScreen === "HomeArt" ||
            fromScreen === "FavArticles" ||
            fromScreen === "SupportChat" ? (
              <>
                <FlexCol style={{ backgroundColor: newBackgroundColor }}>
                  <RelatedArticles
                    relatedArticles={detailDataToUse?.related_articles}
                    category={detailDataToUse?.category}
                    fromScreen={fromScreen}
                    currentId={detailDataToUse?.id}
                    headerColor={newHeaderColor}
                    backgroundColor={newBackgroundColor}
                    listCategoryArray={listCategoryArray}
                    navigation={navigation}
                    currentSelectedChildId={currentSelectedChildId}
                  />

                  <RelatedVideoArticles
                    relatedArticles={
                      detailDataToUse?.related_video_articles
                        ? detailDataToUse?.related_video_articles
                        : []
                    }
                    category={detailDataToUse?.category}
                    fromScreen={fromScreen}
                    currentId={detailDataToUse?.id}
                    headerColor={newHeaderColor}
                    backgroundColor={newBackgroundColor}
                    listCategoryArray={listCategoryArray}
                    navigation={navigation}
                    currentSelectedChildId={currentSelectedChildId}
                  />
                </FlexCol>
              </>
            ) : null}

            {fromScreen === "Activities" ||
            fromScreen === "FirebaseActivities" ? (
              <>
                <TrackMilestoneView
                  currentSelectedChildId={currentSelectedChildId}
                />
                <View style={{ backgroundColor: newBackgroundColor }}>
                  <RelatedActivities
                    selectedChildActivitiesData={selectedChildActivitiesData}
                    fromScreen={fromScreen}
                    currentId={detailDataToUse?.id}
                    headerColor={newHeaderColor}
                    backgroundColor={newBackgroundColor}
                    listCategoryArray={listCategoryArray}
                    navigation={navigation}
                    currentSelectedChildId={currentSelectedChildId}
                  />
                </View>
                <BgActivityTint>
                  <ArticleHeading>
                    <Heading2>{t("detailScreenActivityHeader")}</Heading2>
                  </ArticleHeading>
                  <ActivitiesCategories
                    borderColor={newHeaderColor}
                    filterOnCategory={setNewFilteredArticleData}
                    fromPage={fromPage}
                    filterArray={filterArray}
                    onFilterArrayChange={onFilterArrayChange}
                  />
                </BgActivityTint>
              </>
            ) : null}
            {fromScreen === "MileStoneActivity" ||
            fromScreen === "HomeAct" ||
            fromScreen === "FavActivities" ? (
              <>
                <TrackMilestoneView
                  currentSelectedChildId={currentSelectedChildId}
                />
                <View style={{ backgroundColor: newBackgroundColor }}>
                  <RelatedActivities
                    selectedChildActivitiesData={selectedChildActivitiesData}
                    fromScreen={fromScreen}
                    currentId={detailDataToUse?.id}
                    headerColor={newHeaderColor}
                    backgroundColor={newBackgroundColor}
                    listCategoryArray={listCategoryArray}
                    navigation={navigation}
                    currentSelectedChildId={currentSelectedChildId}
                  />
                </View>
              </>
            ) : null}
            {fromScreen === "Home" || fromScreen === "ChildDevelopment" ? (
              <>
                <TrackMilestoneView
                  currentSelectedChildId={currentSelectedChildId}
                />
                <FlexCol style={{ backgroundColor: newBackgroundColor }}>
                  <RelatedArticles
                    relatedArticles={detailDataToUse?.related_articles}
                    category={detailDataToUse?.category}
                    fromScreen={fromScreen}
                    currentId={detailDataToUse?.id}
                    headerColor={newHeaderColor}
                    backgroundColor={newBackgroundColor}
                    listCategoryArray={listCategoryArray}
                    navigation={navigation}
                    currentSelectedChildId={currentSelectedChildId}
                  />
                  <RelatedVideoArticles
                    relatedArticles={
                      detailDataToUse?.related_video_articles
                        ? detailDataToUse?.related_video_articles
                        : []
                    }
                    category={detailDataToUse?.category}
                    fromScreen={fromScreen}
                    currentId={detailDataToUse?.id}
                    headerColor={newHeaderColor}
                    backgroundColor={newBackgroundColor}
                    listCategoryArray={listCategoryArray}
                    navigation={navigation}
                    currentSelectedChildId={currentSelectedChildId}
                  />
                </FlexCol>
              </>
            ) : null}
          </ScrollView>
        </View>
      ) : null}
    </>
  );
};

export default DetailsScreen;
