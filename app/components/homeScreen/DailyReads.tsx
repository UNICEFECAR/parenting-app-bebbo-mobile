import {useCommittedRef} from "../../customHooks/useCommittedRef";
import {restoreDailySelection} from "../../services/dailySelection";
import HorizontalContentList from "@components/shared/HorizontalContentList";
import { appConfig } from "../../instances";
import { MainContainer } from "@components/shared/Container";
import {
  DailyArtTitle,
  DailyBox,
  DailyTag,
  DailyTagText,
  OverlayFaded,
} from "@components/shared/HomeScreenStyle";
import { useNavigation } from "@react-navigation/native";
import {
  Heading2,
  HeadingHome3w,
  ShiftFromTopBottom10,
} from "@styles/typography";
import { DateTime } from "luxon";
import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";
import FastImage from "@d11/react-native-fast-image";
import LinearGradient from "react-native-linear-gradient";
import { ThemeContext } from "styled-components/native";
import { useAppDispatch, useAppSelector } from "../../../App";
import {
  setDailyArticleGamesCategory,
  setShowedDailyDataCategory,
} from "../../redux/reducers/articlesSlice";
import LoadableImage from "../../services/LoadableImage";
import useNetInfoHook from "../../customHooks/useNetInfoHook";
import ShareFavButtons from "@components/shared/ShareFavButtons";
import {
  selectArticleDataAll,
  selectLowBandwidth,
  selectActiveChild,
  selectActivitiesDataAll,
  selectActivityCategoryArray,
  selectDailyDataCategoryAll,
  selectShowedDailyDataCategoryAll,
  selectFavoriteAdvices,
  selectFavoriteGames,
} from '../../services/selectors';


const ACTIVITIES_FIRST_AGE_MONTHS = 18;

const styles = StyleSheet.create({
  cardImage: {
    flex: 1,
    height: 160,
    position: "relative",
    width: "100%",
  },
  flatlistOuterView: { marginLeft: -7, marginRight: -7, marginTop: 10 },
  linearGradient: {
    flex: 1,
  },
  alignItemsFlexEnd: { alignItems: "flex-end" },
  flexShrink1: { flexShrink: 1 },
});
const RenderDailyReadItem = React.memo(({ item,
  index: _index,
  isAdvice,
  isFavourite,
  t,
  goToArticleDetail,
  toggleSwitchVal }: any) => {
  return (
    <View>
      <Pressable testID={`daily-read-${isAdvice ? "article" : "activity"}-${item.id}`}
        onPress={(): any => {
          goToArticleDetail(item);
        }}
      >
        <DailyBox>
          <LoadableImage
            style={styles.cardImage}
            item={item}
            toggleSwitchVal={toggleSwitchVal}
            resizeMode={FastImage.resizeMode.cover}
          ></LoadableImage>
          <View>
            <DailyArtTitle>
              <HeadingHome3w numberOfLines={1}>{item?.title}</HeadingHome3w>
            </DailyArtTitle>
            <OverlayFaded>
              <LinearGradient
                colors={[
                  "rgba(0,0,0,0.0)",
                  "rgba(0,0,0,0.5)",
                  "rgba(0,0,0,0.8)",
                ]}
                style={styles.linearGradient}
              >
                <Text></Text>
              </LinearGradient>
            </OverlayFaded>
          </View>
          {/* </ImageBackground> */}
          {/*Tag*/}
          <DailyTag>
            <DailyTagText>
              {item?.hasOwnProperty("activity_category")
                ? t("homeScreentodaygame")
                : t("homeScreentodayarticle")}
            </DailyTagText>
          </DailyTag>
          {/*Parent Share , View Details*/}
          <ShareFavButtons testID="daily-read"
              backgroundColor={"#FFF"}
              item={item}
              isFavourite={isFavourite}
              isAdvice={isAdvice}
            />
        </DailyBox>
      </Pressable>
    </View>
  );
});
const DailyReads = (): any => {
  const netInfo = useNetInfoHook();
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigation = useNavigation<any>();
  const themeContext = useContext(ThemeContext);
  const actHeaderColor = themeContext?.colors.ACTIVITIES_COLOR;
  const actBackgroundColor = themeContext?.colors.ACTIVITIES_TINTCOLOR;
  const artHeaderColor = themeContext?.colors.ARTICLES_COLOR;
  const artBackgroundColor = themeContext?.colors.ARTICLES_TINTCOLOR;
  const articleDataAll = useAppSelector(selectArticleDataAll);
  const toggleSwitchVal = useAppSelector(selectLowBandwidth);

  const activeChild = useAppSelector(selectActiveChild);
  const childAgeInMonths = activeChild?.birthDate
    ? DateTime.now().startOf("day").diff(
        DateTime.fromJSDate(new Date(activeChild.birthDate)).startOf("day"),
        "months"
      ).months
    : 0;
  const showActivitiesFirst = childAgeInMonths >= ACTIVITIES_FIRST_AGE_MONTHS;
  const ActivitiesDataall = useAppSelector(selectActivitiesDataAll);
  const activityCategoryArray = useAppSelector(selectActivityCategoryArray);
  const dailyDataCategoryall = useAppSelector(selectDailyDataCategoryAll);
  const showedDailyDataCategoryall = useAppSelector(
    selectShowedDailyDataCategoryAll
  );
  const favoriteAdvices = useAppSelector(selectFavoriteAdvices);
  const favoriteGames = useAppSelector(selectFavoriteGames);
  const activityTaxonomyId =
    activeChild?.taxonomyData?.prematureTaxonomyId ??
    activeChild?.taxonomyData?.id;

  const ActivitiesData = useMemo(() => ActivitiesDataall.filter((x: any) =>
    x.child_age.includes(activityTaxonomyId)
  ), [ActivitiesDataall, activityTaxonomyId]);
  const eligibleArticles = useMemo(
    () =>
      articleDataAll.filter(
        (article: any) =>
          appConfig.articleCategoryIdArray.includes(article.category) &&
          article.child_age.includes(activityTaxonomyId) &&
          // Older bundled articles omit this opt-out flag.
          (article.do_not_feature == null || article.do_not_feature === 0 || article.do_not_feature === "0")
      ),
    [articleDataAll, activityTaxonomyId]
  );
  const [dataToShowInList, setDataToShowInList] = useState([]);
  const [fetchAgain, setFetchAgain] = useState(false);
  const [activityDataToShowInList, setActivityDataToShowInList] = useState([]);
  const visibleDailyArticles = useMemo(() => {
    const eligibleById = new Map<string, any>(
      eligibleArticles.map((article: any) => [String(article.id), article])
    );

    return dataToShowInList
      .map((article: any) => eligibleById.get(String(article.id)))
      .filter((article: any) => article != null);
  }, [dataToShowInList, eligibleArticles]);
  const goToArticleDetail = useCallback((item: any): any => {
    console.log(
      Object.prototype.hasOwnProperty.call(item, "activity_category"),
      "..ds"
    );
    navigation.navigate("DetailsScreen", {
      fromScreen: Object.prototype.hasOwnProperty.call(
        item,
        "activity_category"
      )
        ? "HomeAct"
        : "HomeArt",
      headerColor: Object.prototype.hasOwnProperty.call(
        item,
        "activity_category"
      )
        ? actHeaderColor
        : artHeaderColor,
      backgroundColor: Object.prototype.hasOwnProperty.call(
        item,
        "activity_category"
      )
        ? actBackgroundColor
        : artBackgroundColor,
      detailData: item,
      selectedChildActivitiesData: ActivitiesData,
      fromAdditionalScreen: "DailyScreen",
      netInfo: netInfo,
    });
  }, [
    navigation,
    actHeaderColor,
    actBackgroundColor,
    artHeaderColor,
    artBackgroundColor,
    ActivitiesData,
    netInfo,
  ]);
  useEffect(() => {
    return () => setFetchAgain(false);
  }, []);

  // Daily selection is a refresh command; caching its IDs must not retrigger selection.
  const dailyReadInputs = useCommittedRef(() => ({ActivitiesData, activeChild, activityCategoryArray, dailyDataCategoryall, dispatch, eligibleArticles, showedDailyDataCategoryall}));
  useEffect(() => {
    const {ActivitiesData: inputActivitiesData, activeChild: inputActiveChild, activityCategoryArray: inputActivityCategoryArray, dailyDataCategoryall: inputDailyDataCategoryall, dispatch: inputDispatch, eligibleArticles: inputEligibleArticles, showedDailyDataCategoryall: inputShowedDailyDataCategoryall} = dailyReadInputs.current();

    let ArticlesData = inputEligibleArticles;
    let dailyDataCategory: any, showedDailyDataCategory: any;
    if (inputDailyDataCategoryall[inputActiveChild.uuid] === undefined) {
      dailyDataCategory = {
        advice: 0,
        games: 0,
        currentadviceid: 0,
        currentgamesid: 0,
        currentDate: "",
        taxonomyid: inputActiveChild.taxonomyData.id,
        prematureTaxonomyId: activityTaxonomyId,
      };
    } else {
      let advid = inputDailyDataCategoryall[inputActiveChild.uuid].advice;
      let currentadviceid =
        inputDailyDataCategoryall[inputActiveChild.uuid].currentadviceid;
      let gamid = inputDailyDataCategoryall[inputActiveChild.uuid].games;
      let currentgamesid =
        inputDailyDataCategoryall[inputActiveChild.uuid].currentgamesid;
      if (
        inputDailyDataCategoryall[inputActiveChild.uuid].taxonomyid !=
        inputActiveChild?.taxonomyData?.id
      ) {
        advid = 0;
        currentadviceid = 0;
      }
      if (
        inputDailyDataCategoryall[inputActiveChild.uuid]?.prematureTaxonomyId !=
        activityTaxonomyId
      ) {
        gamid = 0;
        currentgamesid = 0;
      }
      const newcurrentdate =
        gamid === 0 || advid === 0
          ? ""
          : inputDailyDataCategoryall[inputActiveChild.uuid].currentDate;
      dailyDataCategory = {
        advice: advid,
        games: gamid,
        currentadviceid: currentadviceid,
        currentgamesid: currentgamesid,
        currentDate: newcurrentdate,
        taxonomyid: inputActiveChild.taxonomyData.id,
        prematureTaxonomyId: activityTaxonomyId,
      };
    }
    if (inputShowedDailyDataCategoryall[inputActiveChild.uuid] === undefined) {
      showedDailyDataCategory = { advice: [], games: [] };
    } else {
      let advicearr = inputShowedDailyDataCategoryall[inputActiveChild.uuid].advice;
      let gamesarr = inputShowedDailyDataCategoryall[inputActiveChild.uuid].games;
      if (
        inputDailyDataCategoryall[inputActiveChild.uuid].taxonomyid !=
        inputActiveChild.taxonomyData.id
      ) {
        advicearr = [];
      }
      if (
        inputDailyDataCategoryall[inputActiveChild.uuid]?.prematureTaxonomyId !=
        activityTaxonomyId
      ) {
        gamesarr = [];
      }
      showedDailyDataCategory = { advice: advicearr, games: gamesarr };
    }
    const nowDate = DateTime.now().toISODate();
    const newDay = dailyDataCategory.currentDate === "" || dailyDataCategory.currentDate < nowDate;
    // Content can arrive in separate batches. Repair each list without replacing
    // valid choices already displayed today, including a partially loaded list.
    const restoredArticles = restoreDailySelection(dailyDataCategory.currentadviceid, ArticlesData);
    const restoredActivities = restoreDailySelection(dailyDataCategory.currentgamesid, inputActivitiesData);
    const missingAvailableArticles = JSON.stringify(restoredArticles.map(item => item.id)) !==
      JSON.stringify(dailyDataCategory.currentadviceid || []);
    const missingAvailableActivities = JSON.stringify(restoredActivities.map(item => item.id)) !==
      JSON.stringify(dailyDataCategory.currentgamesid || []);
    if (
      dailyDataCategory &&
      (dailyDataCategory.currentDate == "" ||
        dailyDataCategory.currentDate < nowDate ||
        missingAvailableArticles || missingAvailableActivities)
    ) {
      let filteredArticles: string | any[] = [];

      // comment this code temporary due to premature taxonomy is not available in the data
      if (inputActiveChild.isPremature === "true") {
        filteredArticles = ArticlesData.filter(
          (article: any) =>
            article.premature === 1 &&
            !showedDailyDataCategory?.advice?.includes(article.id)
        ).sort(
          (a: any, b: any) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );

        if (filteredArticles.length === 0) {
          ArticlesData = ArticlesData;
        } else if (filteredArticles.length === 1) {
          const extraArticle = ArticlesData.find(
            (article: any) =>
              article.id !== filteredArticles[0].id &&
              !showedDailyDataCategory?.advice?.includes(article.id)
          );
          ArticlesData = extraArticle
            ? [filteredArticles[0], extraArticle]
            : [filteredArticles[0]];
        } else {
          ArticlesData = filteredArticles;
        }
      }
      const articleListData: any = [];
      const activityListData: any = [];
      const articleCategoryArrayNew = appConfig.articleCategoryIdArray.filter(
        (i: any) => ArticlesData.find((f: any) => f.category === i)
      );
      const activityCategoryArrayNew = inputActivityCategoryArray.filter((i: any) =>
        inputActivitiesData.find((f: any) => f.activity_category === i.id)
      );
      const currentIndex = articleCategoryArrayNew.findIndex(
        (_item: any) => _item === dailyDataCategory.advice[dailyDataCategory.advice.length - 1]
      );
      const nextIndex = (currentIndex + 1) % articleCategoryArrayNew.length;
      let categoryArticleData = ArticlesData.filter((x: any) =>
        articleCategoryArrayNew.includes(x.category)
      );
      const obj1 = categoryArticleData.filter(
        (i: any) => !showedDailyDataCategory.advice.find((f: any) => f === i.id)
      );
      let advicearray: any = [];

      if (obj1.length < 2) {
        const abc = showedDailyDataCategory.advice.filter(
          (i: any) => !categoryArticleData.find((f: any) => f.id === i)
        );
        advicearray = [...abc];
      } else {
        advicearray = [...showedDailyDataCategory.advice];
      }

      categoryArticleData = categoryArticleData.filter(
        (i: any) => !advicearray.find((f: any) => f === i.id)
      );

      // Select up to 2 items from categoryArticleData
      let articleDataToShow: any[] = [];
      const count = Math.min(2, categoryArticleData.length);

      for (let i = 0; i < count; i++) {
        const index = Math.floor(Math.random() * categoryArticleData.length);
        articleDataToShow.push(categoryArticleData[index]);
        categoryArticleData.splice(index, 1);
      }

      if (!newDay) {
        articleDataToShow = restoreDailySelection(dailyDataCategory.currentadviceid, inputEligibleArticles, articleDataToShow);
      }

      if (articleDataToShow.length > 0) {
        articleDataToShow.forEach((article) => {
          advicearray.push(article.id);
          articleListData.push(article);
        });
      }
      let currentIndex2 = -1;
      if (dailyDataCategory.games.length > 0) {
        const lastCategoryId = dailyDataCategory.games[dailyDataCategory.games.length - 1];
        currentIndex2 = activityCategoryArrayNew.findIndex((cat: { id: any; }) => cat.id === lastCategoryId);
      }
      if (currentIndex2 === -1) {
        currentIndex2 = activityCategoryArrayNew.length - 1;  // Last available category
      }
      
      let nextIndex2 = (currentIndex2 + 1) % activityCategoryArrayNew.length;
      let categoryActivityData = inputActivitiesData.filter(
        (x: { activity_category: number }) =>
          new Set<number>(
            activityCategoryArrayNew.map((i: { id: number }) => i.id)
          ).has(x.activity_category)
      );
      const obj2 = categoryActivityData.filter(
        (i: any) => !showedDailyDataCategory.games.find((f: any) => f === i.id)
      );
      let gamesarray: any = [];
      if (obj2.length < 2) {
        const abc = showedDailyDataCategory.games.filter(
          (i: any) => !categoryActivityData.find((f: any) => f.id === i)
        );
        gamesarray = [...abc];
      } else {
        gamesarray = [...showedDailyDataCategory.games];
      }
      categoryActivityData = categoryActivityData.filter(
        (i: any) => !gamesarray.find((f: any) => f === i.id)
      );

      // Select up to 2 items from categoryActivityData
      let activityDataToShow: any[] = [];
      const count1 = Math.min(2, categoryActivityData.length);

      for (let i = 0; i < count1; i++) {
        const index = Math.floor(Math.random() * categoryActivityData.length);
        activityDataToShow.push(categoryActivityData[index]);
        categoryActivityData.splice(index, 1);
      }

      if (!newDay) {
        activityDataToShow = restoreDailySelection(dailyDataCategory.currentgamesid, inputActivitiesData, activityDataToShow);
      }

      if (activityDataToShow.length > 0) {
        activityDataToShow.forEach((activity) => {
          gamesarray.push(activity.id);
          activityListData.push(activity);
        });
      }
      setDataToShowInList(articleListData);
      setActivityDataToShowInList(activityListData);
      const dailyDataCategorytoDispatch: any = { ...inputDailyDataCategoryall };
      const showedDailyDataCategorytoDispatch: any = {
        ...inputShowedDailyDataCategoryall,
      };
      const selectedAdviceCategories = articleDataToShow?.map(
        (_article, index) => articleCategoryArrayNew[(nextIndex + index) % articleCategoryArrayNew.length] || 0
      );
      const selectedAdviceIds = articleDataToShow?.map(
        (article) => article?.id || 0
      );
      const categoryLength = activityCategoryArrayNew.length;
      const selectedGameCategories = activityDataToShow.map(
        (_activity, index) =>
          activityCategoryArrayNew[(nextIndex2 + index) % categoryLength]?.id
      );
      const selectedGameIds = activityDataToShow.map(
        (activity) => activity?.id || 0
      );
      dailyDataCategorytoDispatch[inputActiveChild.uuid] = {
        advice: selectedAdviceCategories,
        games: selectedGameCategories,
        currentadviceid: selectedAdviceIds,
        currentgamesid: selectedGameIds,
        currentDate: DateTime.now().toISODate(),
        taxonomyid: inputActiveChild?.taxonomyData?.id,
        prematureTaxonomyId: activityTaxonomyId,
      };
      showedDailyDataCategorytoDispatch[inputActiveChild.uuid] = {
        advice: advicearray,
        games: gamesarray,
      };
      inputDispatch(setDailyArticleGamesCategory(dailyDataCategorytoDispatch));
      inputDispatch(setShowedDailyDataCategory(showedDailyDataCategorytoDispatch));
    } else {
      const articleDataList: any = [];
      const activityDataList: any = [];

      const articleDataToShow: any = [];
      let filteredArticles: string | any[];
      if (inputActiveChild.isPremature === "true") {
        filteredArticles = ArticlesData.filter(
          (article: any) =>
            article.premature === 1
        ).sort(
          (a: any, b: any) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        if (filteredArticles.length === 0) {
          ArticlesData = ArticlesData;
        } else if (filteredArticles.length === 1) {
          const extraArticle = ArticlesData.find(
            (article: any) =>
              article.id !== filteredArticles[0].id &&
              !showedDailyDataCategory?.advice?.includes(article.id)
          );
          ArticlesData = extraArticle
            ? [filteredArticles[0], extraArticle]
            : [filteredArticles[0]];
        } else {
          ArticlesData = filteredArticles;
        }
      }
      dailyDataCategory?.currentadviceid?.forEach?.((id: any) => {
        const filteredArticle = ArticlesData.find((x: any) => x.id === id);
        if (filteredArticle) {
          articleDataToShow.push(filteredArticle);
        }
      });

      const activityDataToShow: any = [];
      dailyDataCategory?.currentgamesid?.forEach?.((id: any) => {
        const filteredActivity = inputActivitiesData.find((x: any) => x.id === id);
        if (filteredActivity) {
          activityDataToShow.push(filteredActivity);
        }
      });

      articleDataToShow.forEach((article: any) => {
        articleDataList.push(article);
      });

      activityDataToShow.forEach((activity: any) => {
        activityDataList.push(activity);
      });
      setDataToShowInList(articleDataList);
      setActivityDataToShowInList(activityDataList);
    }
  }, [activeChild?.uuid, activityTaxonomyId, fetchAgain, eligibleArticles, ActivitiesData, activityCategoryArray, dailyReadInputs]);
  const keyExtractor = useCallback((item: any) => String(item?.id), []);

  const renderItem = useCallback(
    (item: any, index: any, isAdvice: boolean) => {
      const isFavourite = isAdvice
      ? favoriteAdvices?.some((x: any) => x == item?.id)
      : favoriteGames?.some((x: any) => x == item?.id);
      return (
        <RenderDailyReadItem
        item={item}
        index={index}
        isAdvice={isAdvice}
        isFavourite={isFavourite}
        t={t}
        goToArticleDetail={goToArticleDetail}
        toggleSwitchVal={toggleSwitchVal}
      />
      );
    },
    [favoriteAdvices, favoriteGames,t,
      goToArticleDetail,
      toggleSwitchVal,]
  );
  useEffect(() => {
    if (dataToShowInList?.length === 0 && !fetchAgain) {
      setFetchAgain(true);
    }
  }, [dataToShowInList, fetchAgain]);

  const renderEmptyList = () => {
    return null;
  };
  const articleList = { key: "articles", data: visibleDailyArticles, isAdvice: true };
  const activityList = { key: "activities", data: activityDataToShowInList, isAdvice: false };
  const orderedLists = showActivitiesFirst
    ? [activityList, articleList]
    : [articleList, activityList];

  return (
    <>
      <MainContainer>
        <ShiftFromTopBottom10>
          <Heading2>{t("homeScreendailyReadsTitle")}</Heading2>
        </ShiftFromTopBottom10>
        {orderedLists.map(({ key, data, isAdvice }) => (
          <View key={key} style={styles.flatlistOuterView}>
            <HorizontalContentList
              data={data}
              horizontal
              renderItem={({ item, index }: any): any =>
                renderItem(item, index, isAdvice)
              }
              keyExtractor={(item: any): any => keyExtractor(item)}
              windowSize={5}
              initialNumToRender={10}
              ListEmptyComponent={isAdvice ? renderEmptyList : undefined}
            />
          </View>
        ))}
      </MainContainer>
    </>
  );
};

export default DailyReads;
