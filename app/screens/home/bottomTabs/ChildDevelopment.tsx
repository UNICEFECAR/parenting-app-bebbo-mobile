import {accessibilityLabel} from '../../../components/shared/accessibilityLabels';
import UnderlinedText from "@components/shared/UnderlinedText";
import {milestoneProgress} from "../../../services/milestoneProgress";
import {useCommittedRef} from "../../../customHooks/useCommittedRef";
import {htmlTextAlign, appLayoutDirection, htmlListRenderers} from "../../../localization/layoutDirection";
import { returnToScreen } from "../../../navigation/returnToScreen";
import AgeBrackets from "@components/AgeBrackets";
import VideoPlayer from "@components/VideoPlayer";
import ChildDevelopmentCollapsibleItem from "@components/ChildDevelopmentCollapsibleItem";
import FocusAwareStatusBar from "@components/FocusAwareStatusBar";
import { ArticleHeading } from "@components/shared/ArticlesStyle";
import {BannerContainer, MainContainer} from '@components/shared/Container';
import {
  DevelopmentContent,
  DevelopmentStatus,
} from "@components/shared/DevelopmentStyle";
import {
  FDirCol,
  FlexCol,
  FDirRow,
  Flex1,
  FlexDirRowSpace,
  FlexDirRowSpaceStart,
} from "@components/shared/FlexBoxStyle";
import Icon, {
  OuterIconLeft,
  OuterIconRow,
  IconViewSuccess,
  IconViewAlert,
  IconAreaPress,
} from "@components/shared/Icon";
import { PrematureTagDevelopment } from "@components/shared/PrematureTag";
import TabScreenHeader from "@components/TabScreenHeader";
import {
  Heading2,
  Heading3,
  Heading3Regular,
  Heading4,
  Heading4Center,
  Heading4Centerr,
  Heading5Bold,
  ShiftFromTop10,
  ShiftFromTop20,
  ShiftFromTop5,
} from "@styles/typography";
import React, { useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BackHandler,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import HTML from "react-native-render-html";
import { ThemeContext } from "styled-components/native";
import { useAppDispatch, useAppSelector } from "../../../../App";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { userRealmCommon } from "../../../database/dbquery/userRealmCommon";
import {
  ChildEntity,
  ChildEntitySchema,
} from "../../../database/schema/ChildDataSchema";
import ProgressCircle from "@components/shared/ProgressCircle";
import {addSpaceToHtml} from '../../../services/Utils';
import {
  CHILD_DEVELOPMENT_AGEGROUP_SELECTED,
  CHILD_MILESTONE_TRACKED,
} from "@assets/data/firebaseEvents";
import ModalPopupContainer, {
  PopupOverlay,
  PopupCloseContainer,
  PopupClose,
  ModalPopupContent,
} from "@components/shared/ModalPopupStyle";
import OverlayLoadingComponent from "@components/OverlayLoadingComponent";
import { bgcolorWhite2 } from "@styles/style";
import useNetInfoHook from "../../../customHooks/useNetInfoHook";
import {
  logEvent,
  synchronizeEvents,
} from "../../../services/EventSyncService";
import useDigitConverter from "../../../customHooks/useDigitConvert";
import { appConfig } from "../../../instances";
import {
  selectActiveChild,
  selectActivitiesDataAll,
  selectChildDevData,
  selectPinnedChildDevData,
} from '../../../services/selectors';
import LoadableImage from "../../../services/LoadableImage";
import FastImage from "@d11/react-native-fast-image";
const styles = StyleSheet.create({
  bgWhite: { backgroundColor: bgcolorWhite2 },
  flex1: { flex: 1 },
  font14: { fontSize: 14 },
  font18: { fontSize: 18 },
  fullWidth: { width: "100%" },
  titleUnderline: { textDecorationLine: "underline" },
});
const VideoPlayerWrapper = React.memo(
  ({ selectedPinnedArticleData, listLoading }: any) => {
    const { width } = useWindowDimensions();
    const netInfo = useNetInfoHook();

    const toggleSwitchVal = useAppSelector((state: any) =>
      state.bandWidthData?.lowbandWidth
        ? state.bandWidthData.lowbandWidth
        : false
    );

    const showVideo =
      netInfo.isConnected &&
      selectedPinnedArticleData?.cover_video &&
      selectedPinnedArticleData?.cover_video?.url;

    const renderContent = () => {
      if (showVideo) {
        return (
          <VideoPlayer
            style={{ width: "100%" }}
            selectedPinnedArticleData={selectedPinnedArticleData}
          />
        );
      }

      return (
        <LoadableImage
          style={{ width: "100%", height: width * 0.565 }}
          item={selectedPinnedArticleData}
          toggleSwitchVal={toggleSwitchVal}
          resizeMode={FastImage.resizeMode.cover}
        />
      );
    };

    return (
      <View style={{ height: width * 0.565, overflow: "hidden" }}>
        {Platform.OS === "ios"
          ? listLoading
            ? renderContent()
            : null
          : renderContent()}
      </View>
    );
  }
);

const ChildDevelopment = ({ route, navigation }: any): any => {
  const netInfo = useNetInfoHook();
  const themeContext = useContext(ThemeContext);
  const { t } = useTranslation();
  const { convertDigits } = useDigitConverter();
  useAppDispatch();
  const { width } = useWindowDimensions();
  const [profileLoading, setProfileLoading] = React.useState(true);
  const headerColor = themeContext?.colors.CHILDDEVELOPMENT_COLOR;
  const backgroundColor = themeContext?.colors.CHILDDEVELOPMENT_TINTCOLOR;
  const artHeaderColor = themeContext?.colors.ARTICLES_COLOR;
  const artBackgroundColor = themeContext?.colors.ARTICLES_TINTCOLOR;
  const headerColorBlack = themeContext?.colors.PRIMARY_TEXTCOLOR;
  const headerTextColor = themeContext?.colors.CHILDDEVELOPMENT_TEXTCOLOR;
  const ChildDevData = useAppSelector(selectChildDevData);
  const PinnedChildDevData = useAppSelector(selectPinnedChildDevData);
  const MileStonesData = useAppSelector((state: any) =>
    state.utilsData.MileStonesData != ""
      ? JSON.parse(state.utilsData.MileStonesData)
      : []
  );
  const VideoArticlesData = useAppSelector(selectPinnedChildDevData);
  const ActivitiesData = useAppSelector(selectActivitiesDataAll);
  const childAge = useAppSelector((state: any) =>
    state.utilsData.taxonomy.allTaxonomyData != ""
      ? JSON.parse(state.utilsData.taxonomy.allTaxonomyData).child_age
      : []
  );
  const activeChild = useAppSelector(selectActiveChild);
  console.log(childAge, "......", activeChild);
  const childDevModalOpened = useAppSelector(
    (state: any) => state.utilsData.IsChildDevModalOpened
  );
  console.log(
    VideoArticlesData,
    "childDevModalOpened......",
    childDevModalOpened
  );
  const isFocused = useIsFocused();
  const [_modalVisible, setModalVisible] = useState(false);
  const [currentSelectedChildId, setCurrentSelectedChildId] = useState(0);
  const [selectedChildDevData, setSelectedChildDevData] = useState<any>();
  const [selectedChildMilestoneData, setselectedChildMilestoneData] =
    useState<any>();
  const [selectedPinnedArticleData, setSelectedPinnedArticleData] = useState();
  const [milestonePercent, setMilestonePercent] = useState(0);
  const [showNoData, setshowNoData] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [modalVisible1, setModalVisible1] = useState(false);
  const flatListRef = useRef<any>(null);
  const activityTaxonomyId =
    activeChild?.taxonomyData.prematureTaxonomyId != null &&
      activeChild?.taxonomyData.prematureTaxonomyId != undefined &&
      activeChild?.taxonomyData.prematureTaxonomyId != ""
      ? activeChild?.taxonomyData.prematureTaxonomyId
      : activeChild?.taxonomyData.id;

  // Keep current inputs for this focus/selection command without resetting drafts on metadata writes.
  const helpInputs = useCommittedRef(() => ({childDevModalOpened, netInfo}));
  useEffect(() => {
    const {childDevModalOpened: inputChildDevModalOpened, netInfo: inputNetInfo} = helpInputs.current();

    if (isFocused) {
      if (inputNetInfo.isConnected) {
        synchronizeEvents(inputNetInfo.isConnected);
      }
      setModalVisible(inputChildDevModalOpened);
    }
  }, [isFocused, helpInputs]);

  const onPressInfo = (): any => {
    navigation.navigate("DetailsScreen", {
      fromScreen: "ChildDevelopment",
      headerColor: artHeaderColor,
      backgroundColor: artBackgroundColor,
      detailData: selectedPinnedArticleData,
      currentSelectedChildId: currentSelectedChildId,
    });
  };
  const toTop = (): any => {
    // use current
    flatListRef?.current?.scrollToOffset({
      animated: Platform.OS == "android" ? true : false,
      offset: 0,
    });
  };
  const showSelectedBracketData = React.useCallback(
    async (item: any): Promise<void> => {
      toTop();

      const eventData = {
        name: CHILD_DEVELOPMENT_AGEGROUP_SELECTED,
        params: { age_id: item.id },
      };
      logEvent(eventData, netInfo.isConnected);

      setCurrentSelectedChildId(item.id);

      let filteredData = ChildDevData.find((x: any) =>
        x.child_age.includes(item.id)
      );

      if (filteredData) {
        filteredData = { ...filteredData, name: item.name };
        setSelectedChildDevData(filteredData);
      }

      const childData = await userRealmCommon.getFilteredData<ChildEntity>(
        ChildEntitySchema,
        `uuid == "${activeChild.uuid}"`
      );

      const filteredMilestoneData = MileStonesData.filter((x: any) =>
        x.child_age.includes(item.id)
      );

      const checkedMilestones = childData?.[0]?.checkedMilestones ?? [];

      checkedMilestones.forEach((x: any) => {
        const i = filteredMilestoneData.findIndex((_item: any) => _item.id === x);
        if (i > -1) {
          filteredMilestoneData[i]["toggleCheck"] = true;
        }
      });

      setselectedChildMilestoneData(filteredMilestoneData);
      setTimeout(() => {
        setProfileLoading(false)
        setshowNoData(true);
      }, 500);
    },
    [ChildDevData, MileStonesData, activeChild.uuid, netInfo.isConnected]
  );

  const onBackPress = React.useCallback((): any => {
    if (route.params?.fromNotificationScreen == true) {
      returnToScreen(navigation, "NotificationsScreen");
      return true;
    } else if (route.params?.fromActivitiesScreen == true) {
      returnToScreen(navigation, "Activities", {
        currentSelectedChildId: route.params?.currentSelectedChildId,
        backClicked: "yes",
      });
      return true;
    } else {
      navigation.goBack();
      return true;
    }
  }, [navigation, route.params?.fromNotificationScreen, route.params?.fromActivitiesScreen, route.params?.currentSelectedChildId]);
  useFocusEffect(React.useCallback(() => {
    console.log("USe effect chilkd 2");
    const backHandler = BackHandler.addEventListener(
      "hardwareBackPress",
      onBackPress
    );
    const unsubscribeGesture = navigation.addListener("gestureEnd", onBackPress);
    return (): any => {
      unsubscribeGesture();
      backHandler.remove();
    };
  }, [navigation, onBackPress]));
  useEffect(() => () => {
      navigation.setParams({
        currentSelectedChildId: 0,
        fromActivitiesScreen: false,
      });
  }, [navigation]);
  useEffect(() => {
    if (isFocused) {
      console.log("UseFouusEffect child development");
      setListLoading(true);
      return (): any => {
        setListLoading(false);
      };
    }
  }, [isFocused, listLoading]);

  const calculateMileStone = (): any => {
    setMilestonePercent(milestoneProgress(selectedChildMilestoneData));
  };
  // Keep current inputs for this focus/selection command without resetting drafts on metadata writes.
  const bracketInputs = useCommittedRef(() => ({childAge, showSelectedBracketData}));
  useEffect(() => {
    const {childAge: inputChildAge, showSelectedBracketData: inputShowSelectedBracketData} = bracketInputs.current();

    console.log("USe effect chilkd 3");
    setshowNoData(false);
    if (
      route.params?.currentSelectedChildId &&
      route.params?.currentSelectedChildId != 0
    ) {
      const firstChildDevData = inputChildAge.filter(
        (x: any) => x.id == route.params?.currentSelectedChildId
      );
      inputShowSelectedBracketData(firstChildDevData[0]);
    } else {
      const firstChildDevData = inputChildAge.filter(
        (x: any) => x.id == activityTaxonomyId
      );
      inputShowSelectedBracketData(firstChildDevData[0]);
    }
  }, [
    activeChild?.uuid,
    route.params?.currentSelectedChildId,
    activityTaxonomyId,
  , bracketInputs]);
  useEffect(() => {
    if (isFocused) {
      console.log("UseFouusEffect child development one");
      if (
        activeChild?.gender == "" ||
        activeChild?.gender == 0 ||
        activeChild?.gender == appConfig.boyChildGender ||
        activeChild?.gender == appConfig.bothChildGender
      ) {
        //for boy,other and blank
        const filteredPinnedData = PinnedChildDevData.filter(
          (x: any) => x.id == selectedChildDevData?.boy_video_article
        )[0];
        setSelectedPinnedArticleData(filteredPinnedData);
      } else if (activeChild?.gender == appConfig.girlChildGender) {
        //for girl
        const filteredPinnedData = PinnedChildDevData.filter(
          (x: any) => x.id == selectedChildDevData?.girl_video_article
        )[0];
        setSelectedPinnedArticleData(filteredPinnedData);
      }
    }
  }, [isFocused, selectedChildDevData, PinnedChildDevData, activeChild?.gender]);
  // Keep current inputs for this focus/selection command without resetting drafts on metadata writes.
  const milestoneInputs = useCommittedRef(() => ({calculateMileStone}));
  useEffect(() => {
    const {calculateMileStone: inputCalculateMileStone} = milestoneInputs.current();

    if (isFocused) {
      console.log("UseFouusEffect child development two");
      inputCalculateMileStone();
    }
  }, [isFocused, selectedChildMilestoneData, milestoneInputs]);

  const sendMileStoneDatatoParent = (item: any, togglevalue: any): any => {
    if (togglevalue == true) {
      const eventData = {
        name: CHILD_MILESTONE_TRACKED,
        params: { age_id: currentSelectedChildId },
      };
      logEvent(eventData, netInfo.isConnected);
    }
    const i = selectedChildMilestoneData.findIndex(
      (_item: any) => _item.id === item.id
    );
    if (i > -1) {
      const abc = selectedChildMilestoneData[i];
      abc["toggleCheck"] = togglevalue;
      const newArray = [
        ...selectedChildMilestoneData.slice(0, i),
        abc,
        ...selectedChildMilestoneData.slice(i + 1),
      ];
      //const sortednewArray = newArray.sort((x, y) => { return x.toggleCheck === false ? -1 : y.toggleCheck === false ? 1 : 0; });

      setselectedChildMilestoneData([...newArray]);
      setProfileLoading(false)
    }
  };
  const ContentThatGoesBelowTheFlatList = (): any => {
    return (
      <>
        <ShiftFromTop20>
          <MainContainer>
            {selectedChildDevData && selectedChildDevData?.milestone ? (
              <BannerContainer>
                <Heading5Bold>{t("developScreentipsText")}</Heading5Bold>
                <ShiftFromTop10>
                  {selectedChildDevData?.milestone ? (
                    <HTML
                      contentWidth={width}
                      source={{
                        html: addSpaceToHtml(selectedChildDevData?.milestone),
                      }}
                      baseStyle={{...(styles.font14), direction: appLayoutDirection()}} renderersProps={htmlListRenderers}
                      ignoredStyles={["color", "fontSize", "fontFamily"]}
                      tagsStyles={{
                        p: { textAlign: htmlTextAlign(), marginBottom: 15 },
                        h1: { textAlign: htmlTextAlign() },
                        h2: { textAlign: htmlTextAlign() },
                        h3: { textAlign: htmlTextAlign() },
                        h4: { textAlign: htmlTextAlign() },
                        h5: { textAlign: htmlTextAlign() },
                        h6: { textAlign: htmlTextAlign() },
                        span: { textAlign: htmlTextAlign() },
                        li: { textAlign: htmlTextAlign() },
                      }}
                    />
                  ) : null}
                </ShiftFromTop10>
              </BannerContainer>
            ) : null}
          </MainContainer>
        </ShiftFromTop20>
      </>
    );
  };
  const ContentThatGoesAboveTheFlatList = (): any => {
    return (
      <>
        <ArticleHeading>
          {selectedChildDevData &&
            selectedChildDevData != null &&
            selectedChildDevData != "" ? (
            <>
              <FlexDirRowSpace>
                <Heading3>{selectedChildDevData?.name} </Heading3>

                {activeChild.isPremature === "true" ? (
                  <Pressable testID="development-filter-open" onPress={(): any => setModalVisible1(true)}>
                    <PrematureTagDevelopment>
                      <Heading5Bold>
                        {t("developScreenprematureText")}
                      </Heading5Bold>
                    </PrematureTagDevelopment>
                  </Pressable>
                ) : null}
              </FlexDirRowSpace>
              <ShiftFromTop5>
                <FlexDirRowSpaceStart>
                  <Flex1>
                    <Pressable testID="development-info" onPress={onPressInfo}>
                      <Heading2 as={UnderlinedText} key={selectedChildDevData?.title} style={styles.titleUnderline}>
                        {selectedChildDevData?.title}
                      </Heading2>
                    </Pressable>
                  </Flex1>
                  {selectedPinnedArticleData ? (
                    <IconAreaPress accessibilityLabel={accessibilityLabel(t, 'a11yDevelopmentInfo')} accessibilityRole="button" testID="development-info-icon" onPress={onPressInfo}>
                      <ShiftFromTop5>
                        <Icon name="ic_info" size={15} color="#000" />
                      </ShiftFromTop5>
                    </IconAreaPress>
                  ) : null}
                </FlexDirRowSpaceStart>
              </ShiftFromTop5>
            </>
          ) : null}
          {selectedChildMilestoneData &&
            selectedChildMilestoneData?.length > 0 ? (
            <FDirCol>
              <DevelopmentStatus>
                <FlexDirRowSpace>
                  <DevelopmentContent>
                    <FDirRow>
                      <OuterIconRow>
                        <OuterIconLeft>
                          {milestonePercent < 100 ? (
                            <IconViewAlert>
                              <Icon name="ic_incom" size={24} color="#FFF" />
                            </IconViewAlert>
                          ) : (
                            <IconViewSuccess>
                              <Icon name="ic_tick" size={16} color="#FFF" />
                            </IconViewSuccess>
                          )}
                        </OuterIconLeft>
                      </OuterIconRow>
                      {milestonePercent < 100 ? (
                        <Heading4>{t("developScreenchartLabel")}</Heading4>
                      ) : (
                        <Heading4>
                          {t("developScreenCompletechartLabel")}
                        </Heading4>
                      )}
                    </FDirRow>
                    <ShiftFromTop5>
                      {milestonePercent < 100 ? (
                        <Heading3>{t("developScreenchartText")}</Heading3>
                      ) : (
                        <Heading3>
                          {t("developScreenCompletechartText")}
                        </Heading3>
                      )}
                    </ShiftFromTop5>
                  </DevelopmentContent>

                  <ProgressCircle
                    percent={milestonePercent}
                    radius={35}
                    borderWidth={6}
                    color={headerColor}
                    shadowColor="#fff"
                    bgColor={backgroundColor}
                  >
                    <Text style={styles.font18}>
                      {convertDigits(milestonePercent?.toString())}
                      {"%"}
                    </Text>
                  </ProgressCircle>
                </FlexDirRowSpace>
              </DevelopmentStatus>
              <FDirRow>
                {milestonePercent < 100 ? (
                  <Heading3Regular>
                    {t("developScreenmileStoneQ")}
                  </Heading3Regular>
                ) : null}
              </FDirRow>
            </FDirCol>
          ) : null}
        </ArticleHeading>
      </>
    );
  };
  return (
    <>
      <View style={[styles.flex1, { backgroundColor: headerColor }]}>
        <FocusAwareStatusBar animated={true} backgroundColor={headerColor} />
        <OverlayLoadingComponent loading={profileLoading} />
        <Modal
          animationType="slide"
          transparent={true}
          visible={modalVisible1}
          onRequestClose={(): any => {
            setModalVisible1(false);
          }}
          onDismiss={(): any => {
            setModalVisible1(false);
          }}
        >
          <PopupOverlay>
            <ModalPopupContainer>
              <PopupCloseContainer>
                <PopupClose accessibilityLabel={accessibilityLabel(t, 'close')} accessibilityRole="button" testID="development-filter-close"
                  onPress={(): any => {
                    setModalVisible1(false);
                  }}
                >
                  <Icon name="ic_close" size={16} color="#000" />
                </PopupClose>
              </PopupCloseContainer>
              <ModalPopupContent>
                <Heading4Centerr>
                  {t("childSetupprematureMessageNext")}
                </Heading4Centerr>
              </ModalPopupContent>
            </ModalPopupContainer>
          </PopupOverlay>
        </Modal>

        <TabScreenHeader
          title={t("developScreenheaderTitle")}
          headerColor={headerColor}
          textColor={headerTextColor}
          setProfileLoading={setProfileLoading}
        />
        <View style={styles.bgWhite}>
          <AgeBrackets
            itemColor={headerColorBlack}
            activatedItemColor={headerColor}
            currentSelectedChildId={currentSelectedChildId}
            showSelectedBracketData={showSelectedBracketData}
            ItemTintColor={backgroundColor}
            isActivity
          />
        </View>

        <FlexCol style={{ backgroundColor: backgroundColor }}>
          {showNoData == true &&
            (Object.keys(selectedChildDevData).length == 0 ||
              selectedChildDevData == undefined) &&
            selectedChildMilestoneData?.length == 0 ? (
            <Heading4Center>{t("noDataTxt")}</Heading4Center>
          ) : null}
          <View>
            <FlatList
              ref={flatListRef}
              data={selectedChildMilestoneData}
              renderItem={({ item }: any): any => (
                <ChildDevelopmentCollapsibleItem
                  key={item.id}
                  activeChilduuidnew={activeChild.uuid}
                  item={item}
                  sendMileStoneDatatoParent={sendMileStoneDatatoParent}
                  VideoArticlesData={VideoArticlesData}
                  ActivitiesData={ActivitiesData}
                  subItemSaperatorColor={headerColor}
                  currentSelectedChildId={currentSelectedChildId}
                />
              )}
              keyExtractor={(item): any => item.id.toString()}
              initialNumToRender={5}
              maxToRenderPerBatch={10}
              windowSize={7}
              removeClippedSubviews={true}
              nestedScrollEnabled={true}
              ListHeaderComponent={
                <>
                  {selectedChildDevData &&
                    Object.keys(selectedChildDevData).length != 0 &&
                    selectedChildDevData != "" ? (
                    <VideoPlayerWrapper
                      selectedPinnedArticleData={selectedPinnedArticleData}
                      listLoading={listLoading}
                    />
                  ) : null}
                  {ContentThatGoesAboveTheFlatList()}
                </>

              }
              ListFooterComponent={ContentThatGoesBelowTheFlatList}
            />
          </View>
        </FlexCol>

      </View>
    </>
  );
};

export default React.memo(ChildDevelopment);
