import {accessibilityLabel} from '../components/shared/accessibilityLabels';
import {openExternalLink} from '../services/externalLink';
import {openMeasuredLink} from "../services/measuredLink";
import {
  APP_SHARE,
  DONATE_OPENED,
  EMAIL_SENT,
  FEEDBACK_SUBMIT,
} from "@assets/data/firebaseEvents";
import { appConfig } from "../instances";
import FocusAwareStatusBar from "@components/FocusAwareStatusBar";
import {
  BgDevelopment,
  BgGrowth,
  BgHealth,
  BgVaccination,
} from "@components/shared/BackgroundColors";
import {ButtonModal, ButtonTextTheme} from '@components/shared/ButtonGlobal';
import {
  FDirCol,
  FDirRow,
  Flex1,
  FlexDirRow,
} from "@components/shared/FlexBoxStyle";
import {
  HeaderActionView,
  HeaderRowView,
  HeaderTitleView,
} from "@components/shared/HeaderContainerStyle";
import Icon, {
  IconML,
  OuterIconLeft15,
  OuterIconRow,
} from "@components/shared/Icon";
import { ImageIcon } from "@components/shared/Image";
import ModalPopupContainer, {
  ModalPopupContent,
  PopupClose,
  PopupCloseContainer,
  PopupOverlay,
} from "@components/shared/ModalPopupStyle";
import {
  BubbleContainer,
  BubbleView,
  DrawerHeadContainer,
  DrawerLinkView,
  NavIconSpacing,
  SubDrawerHead,
  SubDrawerLinkView,
} from '@components/shared/NavigationDrawer';
import { useDrawerStatus } from "@react-navigation/drawer";
import { useFocusEffect } from "@react-navigation/native";
import { bgcolorWhite2, lightShadeColor, menuDrawerTextColor, secondaryColor } from "@styles/style";
import {
  Heading1Centerr,
  Heading3,
  Heading4,
  Heading4Center,
  Heading5,
} from "@styles/typography";
import { CHILDREN_PATH } from "@app-types/types";
import { DateTime } from "luxon";
import React, { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import HTML from "react-native-render-html";
import { ThemeContext } from "styled-components/native";
import { useAppSelector } from "../../App";
import { isFutureDate } from "../services/childCRUD";
import { getVaccinesForPeriodCount } from "../services/notificationService";
import { formatDate, addSpaceToHtml } from "../services/Utils";
import useNetInfoHook from "../customHooks/useNetInfoHook";
import useDigitConverter from "../customHooks/useDigitConvert";
import { logAnalyticsEvent } from "../services/firebaseAnalytics";
import { selectActiveChild, selectAllCountries, selectChildGenders, selectSurveyData, selectVaccineData } from "../services/selectors";
import { useSafeAreaInsets } from "react-native-safe-area-context";
const styles = StyleSheet.create({
  containerView: {
    backgroundColor: secondaryColor,
    flex: 1,
  },
  headingFlexShrink: {
    flexShrink: 1,
  },
  titleContainer: {
    flex: 3,
    marginHorizontal: 2,
  },
  iconStyle: {
    alignSelf: "center",
    flex: 1,
    textAlign: "right",
  },
  padding2: {
    paddingLeft: 2,
  },
  scrollViewStyle: {
    backgroundColor: bgcolorWhite2,
    flex: 1,
  },
  textStyle: {
    fontSize: 12,
    fontWeight: "normal",
  },
  touchableLeft: {
    marginLeft: 2,
    padding: 8,
  },
  touchableRight: {
    marginRight: 2,
    padding: 8,
  },
});
const CustomDrawerContent = ({ navigation }: any): any => {
  const netInfo = useNetInfoHook();
  const { t } = useTranslation();
  const { convertDigits } = useDigitConverter();
  const [accordvalue, onChangeaccordvalue] = React.useState(false);
  const [aboutAccordValue, onChangeAboutAccordValue] = React.useState(false);
  const activeChild = useAppSelector(selectActiveChild);
  const allVaccineData = useAppSelector(selectVaccineData);
  const allnotis = useAppSelector(
    (state: any) => state.notificationData.notifications
  );
  const [notifications, setNotifications] = useState<any[]>([]);
  const surveryData = useAppSelector(selectSurveyData);
  const allCountries = useAppSelector(selectAllCountries);
  const countryId = useAppSelector(
    (state: any) => state.selectedCountry.countrySelectedId
  );
  const [countryEmail, setCountryEmail] = React.useState("");

  const feedbackItem = surveryData.find((item: any) => item.type == "feedback");
  const userGuideItem = surveryData.find(
    (item: any) => item.type == "user_guide"
  );
  const donateItem = surveryData.find((item: any) => item.type == "donate");
  const [modalVisible, setModalVisible] = useState<boolean>(false);
  const favoriteadvices = useAppSelector((state: any) =>
    state.childData.childDataSet.favoriteadvices
      ? state.childData.childDataSet.favoriteadvices
      : []
  );
  const favoritegames = useAppSelector((state: any) =>
    state.childData.childDataSet.favoritegames
      ? state.childData.childDataSet.favoritegames
      : []
  );
  const taxonomyIds = useAppSelector(
    (state: any) => state.utilsData.taxonomyIds
  );
  const [favoritescount, setfavoritescount] = useState(0);
  const isOpen = useDrawerStatus() === "open";
  const { width } = useWindowDimensions();
  useFocusEffect(
    React.useCallback(() => {
      if (isOpen) {
        let favadvices, favgames;
        if (favoriteadvices && favoriteadvices.length > 0) {
          favadvices = favoriteadvices.length;
        } else {
          favadvices = 0;
        }
        if (favoritegames && favoritegames.length > 0) {
          favgames = favoritegames.length;
        } else {
          favgames = 0;
        }
        setfavoritescount(favadvices + favgames);
      }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Selected-child identity deliberately restarts the focus count calculation.
    }, [isOpen, activeChild.uuid, favoriteadvices, favoritegames])
  );
  const languageCode = useAppSelector(
    (state: any) => state.selectedCountry.languageCode
  );
  const genders = useAppSelector(selectChildGenders);
  const [activeChildGenderData, setActiveChildGenderData] =
    React.useState<any>();
  useEffect(() => {
    const selectedCountry = allCountries.find(
      (country: any) => country.CountryID === countryId.toString()
    );
    setCountryEmail(selectedCountry?.country_email);
  }, [allCountries, countryId]);
  useEffect(() => {
    const gender = genders.find((g: any) => g.id === activeChild?.gender);
    setActiveChildGenderData(gender);
  }, [activeChild?.gender, genders]);
  useFocusEffect(
    React.useCallback(() => {
      if (isOpen) {
        // Your dismiss logic here

        if (allnotis.length > 0) {
          const currentChildNotis = allnotis?.find(
            (item: any) => item.childuuid == activeChild.uuid
          );
          if (!isFutureDate(activeChild?.birthDate)) {
            if (currentChildNotis) {
              const currentChildallnoti: any = [];
              if (currentChildNotis.gwcdnotis) {
                currentChildNotis.gwcdnotis.forEach((item: any) => {
                  currentChildallnoti.push(item);
                });
              }
              if (currentChildNotis.hcnotis) {
                currentChildNotis.hcnotis.forEach((item: any) => {
                  currentChildallnoti.push(item);
                });
              }
              if (currentChildNotis.vcnotis) {
                currentChildNotis.vcnotis.forEach((item: any) => {
                  if (item.title == "vcNoti1") {
                    const vcNotisExists = getVaccinesForPeriodCount(
                      allVaccineData,
                      item.growth_period
                    );
                    console.log(vcNotisExists, "..vcNotisExists..");
                    if (
                      vcNotisExists != "" &&
                      vcNotisExists != null &&
                      vcNotisExists != undefined
                    ) {
                      currentChildallnoti.push(item);
                    }
                  } else {
                    currentChildallnoti.push(item);
                  }
                });
              }
              if (currentChildNotis.reminderNotis) {
                currentChildNotis.reminderNotis.forEach((item: any) => {
                  currentChildallnoti.push(item);
                });
              }
              const childBirthDate = DateTime.fromJSDate(
                new Date(activeChild.birthDate)
              ).toMillis();
              const toDay = DateTime.fromJSDate(new Date()).toMillis();

              const combinedNotis = currentChildallnoti
                .sort(
                  (a: any, b: any) =>
                    new Date(a.notificationDate).getTime() - new Date(b.notificationDate).getTime()
                )
                .filter((item: any) => {
                  return (
                    item.isRead == false &&
                    item.isDeleted == false &&
                    toDay >=
                    DateTime.fromJSDate(
                      new Date(item.notificationDate)
                    ).toMillis() &&
                    childBirthDate <=
                    DateTime.fromJSDate(
                      new Date(item.notificationDate)
                    ).toMillis()
                  );
                });
              setNotifications(
                currentChildallnoti.length > 0 ? combinedNotis : []
              );
            }
          } else {
            setNotifications([]);
          }
        }
      }
    }, [isOpen, activeChild.uuid, activeChild.birthDate, allnotis, allVaccineData])
  );
  const onShare = async (): Promise<any> => {
    const localeData =
      String(appConfig.buildFor) != appConfig.buildForBebbo ? languageCode : "";
    const messageData = t("appShareText") + appConfig.shareText + localeData;
    console.log(messageData, "..messageData..");
    try {
      const result = await Share.share({
        // message: t('appShareText')+'\nhttps://play.google.com/store/apps/details?id=nic.goi.aarogyasetu&hl=en',
        message: messageData,
        //message:'https://play.google.com/store/apps/details?id=nic.goi.aarogyasetu&hl=en'
      });
      if (result.action === Share.sharedAction) {
        await logAnalyticsEvent(APP_SHARE);
      }
    } catch  {
      Alert.alert(t("generalError"));
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      setModalVisible(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Drawer, child and notification transitions deliberately dismiss this transient modal.
    }, [isOpen, activeChild.uuid, allnotis])
  );

  const themeContext = useContext(ThemeContext);
  const headerColor = themeContext?.colors.SECONDARY_COLOR;
  const insets = useSafeAreaInsets();
  return (
    <>
      <FocusAwareStatusBar
        animated={true}
        backgroundColor={(Platform.OS == "ios" || Platform.OS === 'android' && insets.top > 50) ? headerColor : null}
      />
      <View style={styles.containerView}>
        <ScrollView style={styles.scrollViewStyle}>
          <Flex1>
            <Pressable testID="drawer-profile"
              onPress={(): any => {
                navigation.navigate("ChildProfileScreen");
                navigation.closeDrawer();
              }}
              style={{
                backgroundColor: headerColor,
              }}
            >
              <DrawerHeadContainer>
                <HeaderRowView>
                  <HeaderTitleView>
                    <FlexDirRow>
                      <OuterIconRow>
                        <OuterIconLeft15>
                          {activeChild.photoUri ? (
                            <ImageIcon
                              source={{
                                uri:
                                  "file://" +
                                  CHILDREN_PATH +
                                  activeChild.photoUri,
                              }}
                            ></ImageIcon>
                          ) : (
                            <Icon
                              name={
                                activeChildGenderData &&
                                  genders.find(
                                    (g: any) => g.id === activeChild?.gender
                                  )?.unique_name === taxonomyIds?.boyChildGender
                                  ? "ic_baby"
                                  : "ic_baby_girl"
                              }
                              size={36}
                              color={menuDrawerTextColor}
                            />
                          )}
                        </OuterIconLeft15>
                      </OuterIconRow>
                      <FDirCol>
                        <Heading3 style={{color: menuDrawerTextColor}}>
                          {activeChild.childName != ""
                            ? activeChild.childName
                            : ""}
                        </Heading3>
                        <Heading5 style={{color: menuDrawerTextColor}}>
                          {activeChild.birthDate != "" &&
                            activeChild.birthDate != null &&
                            activeChild.birthDate != undefined &&
                            !isFutureDate(activeChild.birthDate)
                            ? t("drawerMenuchildInfo", {
                              childdob:
                                activeChild.birthDate != "" &&
                                  activeChild.birthDate != null &&
                                  activeChild.birthDate != undefined
                                  ? formatDate(activeChild.birthDate)
                                  : "",
                            })
                            : t("expectedChildDobLabel")}
                        </Heading5>
                      </FDirCol>
                    </FlexDirRow>
                  </HeaderTitleView>
                  <HeaderActionView>
                    <IconML name="ic_angle_right" size={16} color={menuDrawerTextColor} />
                  </HeaderActionView>
                </HeaderRowView>
              </DrawerHeadContainer>
            </Pressable>
          </Flex1>

          <DrawerLinkView testID="drawer-home"
            onPress={(): any => {
              navigation.navigate("Home", { screen: "Home" });
              navigation.closeDrawer();
            }}
          >
            <OuterIconRow>
              <OuterIconLeft15>
                <Icon name="ic_sb_home" size={25} color="#000" />
              </OuterIconLeft15>
            </OuterIconRow>

            <Heading4 style={styles.headingFlexShrink}>
              {t("drawerMenuhomeTxt")}
            </Heading4>
          </DrawerLinkView>

          <DrawerLinkView testID="drawer-notifications"
            onPress={(): any => {
              navigation.navigate("NotificationsScreen");
              navigation.closeDrawer();
            }}
          >
            <OuterIconRow>
              <OuterIconLeft15>
                <Icon name="ic_sb_notification" size={25} color="#000" />
              </OuterIconLeft15>
            </OuterIconRow>

            <Heading4 style={styles.headingFlexShrink}>
              {t("drawerMenunotiTxt")}
            </Heading4>
            {notifications.length > 0 ? (
              <BubbleContainer>
                <BubbleView>
                  <Heading5 style={{color: menuDrawerTextColor}}>{convertDigits(notifications.length)}</Heading5>
                </BubbleView>
              </BubbleContainer>
            ) : null}
          </DrawerLinkView>

          <DrawerLinkView testID="drawer-tools-expand"
            style={{
              backgroundColor: accordvalue ? lightShadeColor : bgcolorWhite2,
            }}
            onPress={(): any => onChangeaccordvalue(!accordvalue)}
          >
            <OuterIconRow>
              <OuterIconLeft15>
                <Icon name="ic_sb_tools" size={25} color="#000" />
              </OuterIconLeft15>
            </OuterIconRow>
            <Heading4 numberOfLines={2} ellipsizeMode="tail" style={[styles.headingFlexShrink,styles.titleContainer]}>
              {t("drawerMenutoolsTxt")}
            </Heading4>
            <Icon
              style={styles.iconStyle}
              name={accordvalue ? "ic_angle_up" : "ic_angle_down"}
              size={10}
              color="#000"
            />
          </DrawerLinkView>

          {accordvalue ? (
            <>
              <SubDrawerLinkView testID="drawer-development"
                onPress={(): any => {
                  navigation.navigate("Home", { screen: "ChildDevelopment" });
                  navigation.closeDrawer();
                }}
              >
                <FDirRow>
                  <BgDevelopment>
                    <NavIconSpacing>
                      <Icon name="ic_milestone" size={25} color="#000" />
                    </NavIconSpacing>
                  </BgDevelopment>
                </FDirRow>
                <FDirRow>
                  <SubDrawerHead>
                    <Heading4 style={styles.headingFlexShrink}>
                      {t("drawerMenucdTxt")}
                    </Heading4>
                  </SubDrawerHead>
                </FDirRow>
              </SubDrawerLinkView>
              <SubDrawerLinkView testID="drawer-vaccination"
                onPress={(): any => {
                  navigation.navigate("Home", {
                    screen: "Tools",
                    params: {
                      screen: "VaccinationTab",
                    },
                  });
                  navigation.closeDrawer();
                }}
              >
                <FDirRow>
                  <BgVaccination>
                    <NavIconSpacing>
                      <Icon name="ic_vaccination" size={25} color="#000" />
                    </NavIconSpacing>
                  </BgVaccination>
                </FDirRow>
                <FDirRow>
                  <SubDrawerHead>
                    <Heading4 style={styles.headingFlexShrink}>
                      {t("drawerMenuvcTxt")}
                    </Heading4>
                  </SubDrawerHead>
                </FDirRow>
              </SubDrawerLinkView>
              <SubDrawerLinkView testID="drawer-health"
                onPress={(): any => {
                  navigation.navigate("Home", {
                    screen: "Tools",
                    params: {
                      screen: "HealthCheckupsTab",
                    },
                  });
                  navigation.closeDrawer();
                }}
              >
                <FDirRow>
                  <BgHealth>
                    <NavIconSpacing>
                      <Icon name="ic_doctor_chk_up" size={25} color="#000" />
                    </NavIconSpacing>
                  </BgHealth>
                </FDirRow>
                <FDirRow>
                  <SubDrawerHead>
                    <Heading4 style={styles.headingFlexShrink}>
                      {t("drawerMenuhcTxt")}
                    </Heading4>
                  </SubDrawerHead>
                </FDirRow>
              </SubDrawerLinkView>
              <SubDrawerLinkView testID="drawer-growth"
                onPress={(): any => {
                  navigation.navigate("Home", {
                    screen: "Tools",
                    params: {
                      screen: "ChildgrowthTab",
                    },
                  });
                  navigation.closeDrawer();
                }}
              >
                <FDirRow>
                  <BgGrowth>
                    <NavIconSpacing>
                      <Icon name="ic_growth" size={25} color="#000" />
                    </NavIconSpacing>
                  </BgGrowth>
                </FDirRow>
                <FDirRow>
                  <SubDrawerHead>
                    <Heading4 style={styles.headingFlexShrink}>
                      {t("drawerMenucgTxt")}
                    </Heading4>
                  </SubDrawerHead>
                </FDirRow>
              </SubDrawerLinkView>
            </>
          ) : null}
          <DrawerLinkView testID="drawer-support"
            onPress={(): any => {
              navigation.navigate("SupportChat", {
                tabIndex: 0,
                backClicked: "no",
              });
              navigation.closeDrawer();
            }}
          >
            <OuterIconRow>
              <OuterIconLeft15>
                <Icon name="ic_chat" size={25} color="#000" />
              </OuterIconLeft15>
            </OuterIconRow>

            <Heading4 style={styles.headingFlexShrink}>
              {t("drawerMenuchatTxt")}
            </Heading4>
          </DrawerLinkView>
          <DrawerLinkView testID="drawer-favourites"
            onPress={(): any => {
              navigation.navigate("Favourites", {
                tabIndex: 0,
                backClicked: "no",
              });
              navigation.closeDrawer();
            }}
          >
            <OuterIconRow>
              <OuterIconLeft15>
                <Icon name="ic_sb_favorites" size={25} color="#000" />
              </OuterIconLeft15>
            </OuterIconRow>

            <Heading4 style={styles.headingFlexShrink}>
              {t("drawerMenufavTxt")}
            </Heading4>
            {favoritescount > 0 ? (
              <BubbleContainer>
                <BubbleView>
                  <Heading5 style={{color: menuDrawerTextColor}}>{convertDigits(favoritescount)}</Heading5>
                </BubbleView>
              </BubbleContainer>
            ) : null}
          </DrawerLinkView>
          <DrawerLinkView testID="drawer-settings"
            onPress={(): any => {
              navigation.navigate("SettingsScreen");
              navigation.closeDrawer();
            }}
          >
            <OuterIconRow>
              <OuterIconLeft15>
                <Icon name="ic_sb_settings" size={25} color="#000" />
              </OuterIconLeft15>
            </OuterIconRow>
            <Heading4 style={styles.headingFlexShrink}>
              {t("drawerMenusetTxt")}
            </Heading4>
          </DrawerLinkView>

          <DrawerLinkView testID="drawer-share" onPress={(): any => onShare()}>
            <OuterIconRow>
              <OuterIconLeft15>
                <Icon name="ic_sb_shareapp" size={25} color="#000" />
              </OuterIconLeft15>
            </OuterIconRow>
            <Heading4 style={styles.headingFlexShrink}>
              {t("drawerMenushareTxt")}
            </Heading4>
          </DrawerLinkView>
          {userGuideItem &&
            userGuideItem != "" &&
            userGuideItem?.survey_feedback_link &&
            userGuideItem?.survey_feedback_link != "" &&
            userGuideItem?.survey_feedback_link != null ? (
            <DrawerLinkView testID="drawer-user-guide"
              onPress={async (): Promise<void> => {
                if (!(await openExternalLink(userGuideItem?.survey_feedback_link))) Alert.alert("", t("generalError"));
                // navigation.navigate('UserGuide')
              }}
            >
              <OuterIconRow>
                <OuterIconLeft15>
                  <Icon name="ic_sb_userguide" size={25} color="#000" />
                </OuterIconLeft15>
              </OuterIconRow>

              <Heading4 style={styles.headingFlexShrink}>
                {t("drawerMenuugTxt")}
              </Heading4>
            </DrawerLinkView>
          ) : null}
          {/* <DrawerLinkView onPress={():any => navigation.navigate('AboutusScreen')}> */}
          <DrawerLinkView testID="drawer-about-expand"
            style={{
              backgroundColor: aboutAccordValue
                ? lightShadeColor
                : bgcolorWhite2,
            }}
            onPress={(): any => onChangeAboutAccordValue(!aboutAccordValue)}
          >
            <OuterIconRow>
              <OuterIconLeft15>
                <Icon name="ic_sb_about" size={25} color="#000" />
              </OuterIconLeft15>
            </OuterIconRow>
            <>
              <Heading4 numberOfLines={2} ellipsizeMode="tail" style={[styles.headingFlexShrink,styles.titleContainer]}>
                {t("aboutBebboDrawerMenu", {
                  appName: t("homeScreenheaderTitle"),
                })}
              </Heading4>
            </>
            <Icon
              style={styles.iconStyle}
              name={aboutAccordValue ? "ic_angle_up" : "ic_angle_down"}
              size={10}
              color="#000"
            />
          </DrawerLinkView>
          {aboutAccordValue ? (
            <>
              <DrawerLinkView testID="drawer-about"
                onPress={(): any => {
                  navigation.navigate("AboutusScreen");
                  navigation.closeDrawer();
                }}
              >
                <OuterIconRow>
                  <OuterIconLeft15>
                    <Icon name="ic_sb_about" size={25} color="#000" />
                  </OuterIconLeft15>
                </OuterIconRow>
                <Heading4 style={styles.headingFlexShrink}>
                  {t("drawerMenuabtTxt")}
                </Heading4>
              </DrawerLinkView>
              <DrawerLinkView testID="drawer-email"
                onPress={async (): Promise<void> => {
                  if (!(await openMeasuredLink(`mailto:${countryEmail}`, EMAIL_SENT, netInfo.isConnected))) Alert.alert("", t("generalError"));
                }}
              >
                <OuterIconRow>
                  <OuterIconLeft15>
                    <Icon name="ic_contact" size={25} color="#000" />
                  </OuterIconLeft15>
                </OuterIconRow>
                <Heading4 style={styles.headingFlexShrink}>
                  {t("contactUs")}
                </Heading4>
              </DrawerLinkView>
              <DrawerLinkView testID="drawer-feedback" onPress={(): any => setModalVisible(true)}>
                <OuterIconRow>
                  <OuterIconLeft15>
                    <Icon name="ic_sb_feedback" size={25} color="#000" />
                  </OuterIconLeft15>
                </OuterIconRow>
                <Heading4 style={styles.headingFlexShrink}>
                  {t("drawerMenufeedbackTxt")}
                </Heading4>
              </DrawerLinkView>
              <DrawerLinkView testID="drawer-rate"
                onPress={async (): Promise<void> => {
                  if (!(await openExternalLink(appConfig.reviewURL, {allowAppStore: true}))) Alert.alert("", t("generalError"));
                }}
              >
                <OuterIconRow>
                  <OuterIconLeft15>
                    <Icon name="ic_sb_loveapp" size={25} color="#000" />
                  </OuterIconLeft15>
                </OuterIconRow>
                <Heading4 style={styles.headingFlexShrink}>
                  {t("drawerMenurateTxt")}
                </Heading4>
              </DrawerLinkView>
              <DrawerLinkView testID="drawer-privacy"
                onPress={(): any => {
                  navigation.navigate("PrivacyPolicy");
                  navigation.closeDrawer();
                }}
              >
                <OuterIconRow>
                  <OuterIconLeft15>
                    <Icon name="ic_sb_privacy" size={25} color="#000" />
                  </OuterIconLeft15>
                </OuterIconRow>
                <Heading4 style={styles.headingFlexShrink}>
                  {t("drawerMenuPrivacyTxt")}
                </Heading4>
              </DrawerLinkView>
              <DrawerLinkView testID="drawer-terms"
                onPress={(): any => {
                  navigation.navigate("TermsPage");
                  navigation.closeDrawer();
                }}
                style={{marginBottom: 14}}
              >
                <OuterIconRow>
                  <OuterIconLeft15 style={{ width: 25, alignItems: "center" }}>
                    <Icon name="terms_conditions" size={20} color="#000" />
                  </OuterIconLeft15>
                </OuterIconRow>
                <Heading4 style={styles.headingFlexShrink}>
                  {t("tNcheader")}
                </Heading4>
              </DrawerLinkView>
            </>
          ) : null}
          {donateItem &&
            donateItem != "" &&
            donateItem?.survey_feedback_link &&
            donateItem?.survey_feedback_link != "" &&
            donateItem?.survey_feedback_link != null ? (
            <DrawerLinkView testID="drawer-donate"
              onPress={async (): Promise<any> => {
                if (!(await openMeasuredLink(donateItem?.survey_feedback_link, DONATE_OPENED))) Alert.alert("", t("generalError"));
              }}
            >
              <OuterIconRow>
                <OuterIconLeft15>
                  <Icon
                    name="ic_donate"
                    size={20}
                    color="#000"
                    style={styles.padding2}
                  />
                </OuterIconLeft15>
              </OuterIconRow>
              <Heading4 style={styles.headingFlexShrink}>
                {t("donateButton")}
              </Heading4>
            </DrawerLinkView>
          ) : null}
        </ScrollView>

        <Modal
          animationType="none"
          transparent={true}
          visible={modalVisible === true}
          onRequestClose={(): any => {
            setModalVisible(false);
          }}
          onDismiss={(): any => {
            setModalVisible(false);
          }}
        >
          <PopupOverlay>
            <ModalPopupContainer>
              <PopupCloseContainer>
                <PopupClose accessibilityLabel={accessibilityLabel(t, 'close')} accessibilityRole="button" testID="drawer-feedback-close"
                  onPress={(): any => {
                    setModalVisible(false);
                  }}
                >
                  <Icon name="ic_close" size={16} color="#000" />
                </PopupClose>
              </PopupCloseContainer>
              {feedbackItem ? (
                <>
                  <ModalPopupContent>
                    <Heading1Centerr>{feedbackItem?.title}</Heading1Centerr>

                    {feedbackItem && feedbackItem?.body ? (
                      <HTML
                        contentWidth={width}
                        source={{ html: addSpaceToHtml(feedbackItem?.body) }}
                        ignoredStyles={["color", "fontSize", "fontFamily"]}
                      />
                    ) : null}
                  </ModalPopupContent>
                  <FDirRow>
                    <ButtonModal testID="drawer-feedback-submit"
                      onPress={async (): Promise<any> => {
                        setModalVisible(false);
                        if (!(await openMeasuredLink(feedbackItem?.survey_feedback_link, FEEDBACK_SUBMIT))) Alert.alert("", t("generalError"));
                      }}
                    >
                      <ButtonTextTheme numberOfLines={2}>
                        {t("continueInModal")}
                      </ButtonTextTheme>
                    </ButtonModal>
                  </FDirRow>
                </>
              ) : (
                <Heading4Center>{t("noDataTxt")}</Heading4Center>
              )}
            </ModalPopupContainer>
          </PopupOverlay>
        </Modal>
      </View>
    </>
  );
};

export default React.memo(CustomDrawerContent);
