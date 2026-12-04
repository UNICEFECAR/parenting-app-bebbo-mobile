import HorizontalContentList from "@components/shared/HorizontalContentList";
import { appConfig } from "../../instances";
import VideoPlayer from "@components/VideoPlayer";
import { useFocusEffect } from "@react-navigation/native";
import {
  Heading2,
  Heading3,
  Heading6Bold,
  ShiftFromTopBottom5,
} from "@styles/typography";
import React, { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import styled from "styled-components/native";
import { useAppSelector } from "../../../App";
import { dataRealmCommon } from "../../database/dbquery/dataRealmCommon";
import {
  VideoArticleEntity,
  VideoArticleEntitySchema,
} from "../../database/schema/VideoArticleSchema";
import {useStableContentShuffle} from "../../customHooks/useStableContentShuffle";
import {
  ArticleHeading,
  ArticleListContent,
  RelatedArticleContainer2,
} from "./ArticlesStyle";
import ShareFavButtons from "./ShareFavButtons";
import useNetInfoHook from "../../customHooks/useNetInfoHook";
import { selectActiveChild, selectArticleCategoryArray, selectPinnedChildDevData } from "../../services/selectors";
const ContainerView = styled.View`
  flex: 1;
  flex-direction: column;
  justify-content: space-between;
  margin-top: 10px;
`;
const styles = StyleSheet.create({
  imageView: {
    minHeight: 80,
  },
  imageView1: {
    flexDirection: "column",
    flex: 1,
    justifyContent: "space-between",
  },
  itemPressable: {
    flexDirection: "row",
  },
  listParentView: {
    paddingLeft: 10,
  },
});
export type RelatedVideoArticlesProps = {
  relatedArticles?: any;
  related_video_articles?: any;
  category?: any;
  currentId?: any;
  headerColor?: any;
  backgroundColor?: any;
  listCategoryArray?: any;
  navigation?: any;
  fromScreen?: any;
  currentSelectedChildId?: any;
};
const RelatedVideoArticles = (props: RelatedVideoArticlesProps): any => {
  const {
    relatedArticles,
    category,
    currentId,
    fromScreen,
    headerColor,
    backgroundColor,
    listCategoryArray,
    navigation,
    currentSelectedChildId,
  } = props;
  const { t } = useTranslation();
  const netInfo = useNetInfoHook();

  const activeChild = useAppSelector(selectActiveChild);
  const VideoArticlesDataall = useAppSelector(selectPinnedChildDevData);
  const eligibleVideos = useMemo(() => VideoArticlesDataall.filter(
    (x: any) =>
      x.mandatory == appConfig.videoArticleMandatory &&
      x.child_age?.includes(activeChild?.taxonomyData?.id) &&
      (x.child_gender == activeChild?.gender || x.child_gender == appConfig.bothChildGender)
  ), [VideoArticlesDataall, activeChild?.taxonomyData?.id, activeChild?.gender]);
  const videoarticleData = useStableContentShuffle(eligibleVideos, currentId);
  const categoryData = useAppSelector(selectArticleCategoryArray);
  const favoriteadvices = useAppSelector(
    (state: any) => state.childData.childDataSet.favoriteadvices
  );

  const [relatedArticleData, setrelatedArticleData] = useState<any>([]);
  const selectionScope = useRef(currentId);
  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      if (selectionScope.current !== currentId) {
        selectionScope.current = currentId;
        setrelatedArticleData([]);
      }
      const updateRelated = (data: any) => {if (active) setrelatedArticleData(data);};
      async function fetchData(): Promise<any> {
        let relartlength = Array.isArray(relatedArticles) ? relatedArticles.length : 0;
        if (relartlength > 0) {
          let relatedData: any = [];
          if (fromScreen == "ChildgrowthTab") {
            const filterQuery = JSON.parse(JSON.stringify(relatedArticles))
              .map((x: any) => `id = '${x}'`)
              .join(" OR ");
            relatedData =
              await dataRealmCommon.getFilteredData<VideoArticleEntity>(
                VideoArticleEntitySchema,
                filterQuery
              );
          } else {
            relatedData = videoarticleData.filter((x: any) =>
              JSON.parse(JSON.stringify(relatedArticles)).includes(x.id)
            );
          }
          relartlength = relatedData.length;
          if (
            relartlength < appConfig.maxRelatedArticleSize &&
            fromScreen != "ChildgrowthTab"
          ) {
            const catartlength = appConfig.maxRelatedArticleSize - relartlength;
            const filteredArtData = videoarticleData
              .filter((x: any) => {
                const i = relatedData.findIndex(
                  (_item: any) => _item.id === x.id
                );
                return x.category == category && x.id !== currentId && i == -1;
              })
              .slice(0, catartlength);
            updateRelated([...relatedData, ...filteredArtData]);
          } else {
            updateRelated(relatedData);
          }
        }
        // if(category!=5){
        // go not calclualte for growth screen
        else if (
          relartlength < appConfig.maxRelatedArticleSize &&
          fromScreen != "ChildgrowthTab"
        ) {
          const relatedData: any = [];
          const catartlength = appConfig.maxRelatedArticleSize - relartlength;

          const filteredArtData = videoarticleData
            .filter((x: any) => {
              const i = relatedData.findIndex(
                (_item: any) => _item.id === x.id
              );
              return x.category == category && x.id !== currentId && i == -1;
            })
            .slice(0, catartlength);
          updateRelated([...filteredArtData]);
        } else {
          updateRelated([]);
        }
      }
      fetchData();
      return () => {active = false;};
    }, [currentId, relatedArticles, videoarticleData, fromScreen, category])
  );

  const goToArticleDetail = (item: any): any => {
    navigation.push("DetailsScreen", {
      fromScreen: fromScreen
        ? fromScreen == "ChildgrowthTab"
          ? "ChildgrowthTab2"
          : fromScreen
        : "Articles",
      headerColor: headerColor,
      backgroundColor: backgroundColor,
      detailData: item,
      listCategoryArray: listCategoryArray ? listCategoryArray : [],
      currentSelectedChildId: currentSelectedChildId
        ? currentSelectedChildId
        : 0,
      fromCd:
        fromScreen == "ChildDevelopment" || fromScreen == "Home" ? true : false,
      netInfo: netInfo,
    });
  };
  const RenderRelatedArticleItem = ({ item, index }: any): any => {
    return (
      <Pressable testID={`related-video-${item.id}`}
        onPress={(): any => {
          goToArticleDetail(item);
        }}
        key={index}
        style={styles.itemPressable}
      >
        <RelatedArticleContainer2 key={index}>
          <View>
            <VideoPlayer screenName="RelatedVideo" selectedPinnedArticleData={item}></VideoPlayer>
          </View>
          <View style={styles.imageView1}>
            <View style={styles.imageView}>
              <ArticleListContent>
                <ShiftFromTopBottom5>
                  <Heading6Bold>
                    {
                      categoryData.filter((x: any) => x.id == item.category)[0]
                        .name
                    }
                  </Heading6Bold>
                </ShiftFromTopBottom5>
                <Heading3 numberOfLines={2}>{item.title}</Heading3>
              </ArticleListContent>
            </View>
            <ShareFavButtons testID="related-video"
              backgroundColor={"#FFF"}
              item={item}
              isFavourite={
                favoriteadvices.findIndex((x: any) => x == item?.id) > -1
                  ? true
                  : false
              }
              isAdvice={true}
            />
          </View>
        </RelatedArticleContainer2>
      </Pressable>
    );
  };

  const memoizedValue = RenderRelatedArticleItem;
  return (
    <>
      {relatedArticleData.length > 0 ? (
        <ContainerView key={currentId}>
          <ArticleHeading>
            <Heading2>{t("relatedVideoArticle")}</Heading2>
          </ArticleHeading>
          <View style={styles.listParentView}>
            <HorizontalContentList
              data={relatedArticleData}
              horizontal
              removeClippedSubviews={true} // Unmount components when outside of window
              initialNumToRender={4} // Reduce initial render amount
              maxToRenderPerBatch={4} // Reduce number in each render batch
              updateCellsBatchingPeriod={100} // Increase time between renders
              windowSize={7} // Reduce the window size
              renderItem={memoizedValue}
              keyExtractor={(item: {id: number}): string => String(item.id)}
            />
          </View>
        </ContainerView>
      ) : null}
    </>
  );
};

export default RelatedVideoArticles;
