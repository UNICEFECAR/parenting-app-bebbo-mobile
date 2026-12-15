import {accessibilityLabel} from '../components/shared/accessibilityLabels';
import ProfileEditIcon from "@components/shared/ProfileEditIcon";
import {useCommittedRef} from "../customHooks/useCommittedRef";
import { ButtonLeadingPlusLabel } from "@components/shared/ButtonGlobal";
import { scheduleIdleTask } from "../services/scheduleIdleTask";
import { ONBOARDING_CHILD_COUNT } from "@assets/data/firebaseEvents";
import FocusAwareStatusBar from "@components/FocusAwareStatusBar";
import OverlayLoadingComponent from "@components/OverlayLoadingComponent";
import {
  ButtonPrimary,
  ButtonUpperCaseText,
  ButtonWithBorder,
} from "@components/shared/ButtonGlobal";
import {
  ChildCenterView,
  ChildColArea1,
  ChildColArea2,
  ChildContentArea,
  ChildListAction,
  ChildListingArea,
  ChildListingBox,
  ChildListTitle,
} from "@components/shared/ChildSetupStyle";
import Icon from "@components/shared/Icon";
import OnboardingContainer from "@components/shared/OnboardingContainer";
import OnboardingHeading from "@components/shared/OnboardingHeading";
import { RootStackParamList } from "@navigation/types";
import {
  CommonActions,
  useFocusEffect,
  useIsFocused,
} from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { primaryColor, secondaryBtnColor } from "@styles/style";
import React, { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  BackHandler,
  Dimensions,
  Platform,
  StyleSheet,
  Text,
  TouchableHighlight,
  View,
} from "react-native";
import { ThemeContext } from "styled-components/native";
import { useAppDispatch, useAppSelector } from "../../App";
import { ChildEntity } from "../database/schema/ChildDataSchema";
import {
  apiJsonDataGet,
  deleteChild,
  getAllChildren,
  getAllConfigData,
  isFutureDate,
} from "../services/childCRUD";
import { formatDate, notiPermissionUtil } from "../services/Utils";
import {
  Heading1Centerw,
  Heading3Centerw,
  Heading5,
  ShiftFromTop30,
} from "@styles/typography";
import useNetInfoHook from "../customHooks/useNetInfoHook";
import { logEvent } from "../services/EventSyncService";
import { FlexCol } from "@components/shared/FlexBoxStyle";
import { ScrollView } from "react-native-gesture-handler";
import { requestExactAlarmPermission } from "../services/exactAlarmService";
import { selectChildAge, selectChildGenders, selectChildList } from "../services/selectors";
type ChildSetupNavigationProp = StackNavigationProp<
  RootStackParamList,
  "AddSiblingDataScreen"
>;
type Props = {
  navigation: ChildSetupNavigationProp;
};
const styles = StyleSheet.create({
  autoHeight: { height: "auto" },
  containerView: {
    backgroundColor: primaryColor,
    flex: 1,
  },
  plusBtnColor: {
    color: secondaryBtnColor,
    textTransform: "uppercase",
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
const ChildSetupList = ({ navigation }: Props): any => {
  const netInfo = useNetInfoHook();
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [parentViewHeight, setParentViewHeight] = useState(0);
  const [profileViewHeight, _setProfileViewHeight] = useState(0);
  const [loading, setLoading] = useState(false);
  const isFocused = useIsFocused();
  const windowHeight = Dimensions.get("window").height;
  const genders = useAppSelector(selectChildGenders);
  const taxonomyIds = useAppSelector(
    (state: any) => state.utilsData.taxonomyIds
  );
  const languageCode = useAppSelector(
    (state: any) => state.selectedCountry.languageCode
  );
  const childAge = useAppSelector(selectChildAge);
  const themeContext = useContext(ThemeContext);
  const headerColor = themeContext?.colors.PRIMARY_REDESIGN_COLOR;
  const childList = useAppSelector(selectChildList);
  const onLayout = (event: any): any => {
    setParentViewHeight(event.nativeEvent.layout.height);
  };
  useEffect(() => {
    const checkExactAlarmPermission = async () => {
      const hasPermission = await requestExactAlarmPermission();
      if (!hasPermission) {
        console.log("Redirected to enable exact alarm permission");
      }
    };

    Platform.OS == "android" && checkExactAlarmPermission();
  }, []);

  // Keep current inputs for this focus/selection command without resetting drafts on metadata writes.
  const setupInputs = useCommittedRef(() => ({childAge, dispatch, navigation}));
  useEffect(() => {
    let navigationTimer: ReturnType<typeof setTimeout> | undefined;
    const {childAge: inputChildAge, dispatch: inputDispatch, navigation: inputNavigation} = setupInputs.current();

    let task: { cancel: () => void } | undefined;
    setLoading(true)
    if (isFocused) {
      task = scheduleIdleTask(() => {
        getAllChildren(inputDispatch, inputChildAge, 0);
        getAllConfigData(inputDispatch);
        setLoading(false)
      });
      notiPermissionUtil();
      navigationTimer = setTimeout(() => {
        inputNavigation.dispatch((state) => {
          // Remove the home route from the stack
          const routes = state.routes.filter((r) => r.name !== "LoadingScreen");

          return CommonActions.reset({
            ...state,
            routes,
            index: routes.length - 1,
          });
        });
      }, 100);
    }
    return () => {
      if (task) task.cancel();
      if (navigationTimer !== undefined) clearTimeout(navigationTimer);
    };
  }, [isFocused, setupInputs]);
  useFocusEffect(
    React.useCallback(() => {
      const backAction = (): any => {
        return true;
      };
      const backHandler = BackHandler.addEventListener(
        "hardwareBackPress",
        backAction
      );
      navigation.addListener("gestureEnd", backAction);
      return (): any => {
        navigation.removeListener("gestureEnd", backAction);
        backHandler.remove();
      };
    }, [navigation])
  );
  const deleteRecord = (index: number, dispatch: any, uuid: string): any => {
    return new Promise((resolve, reject) => {
      Alert.alert(t("deleteChildTxt"), t("deleteWarnTxt"), [
        {
          text: t("removeOption1"),
          onPress: (): any => resolve("error"),
          style: "cancel",
        },
        {
          text: t("growthScreendelText"),
          onPress: async (): Promise<any> => {
            const deleted = await deleteChild(
              navigation,
              languageCode,
              index,
              dispatch,
              "ChildEntity",
              uuid,
              'uuid ="' + uuid + '"',
              resolve,
              reject,
              childAge,
              t,
              childList
            );
            if (deleted) await getAllChildren(dispatch, childAge, 0);
          },
        },
      ]);
    });
  };
  const editRecord = (data: any): any => {
    navigation.navigate("AddSiblingDataScreen", {
      headerTitle: t("babyNotificationUpdateBtn"),
      childData: data,
    });
  };
  const renderDailyReadItem = (
    dispatch: any,
    data: ChildEntity,
    index: number,
    gender: any
  ): any => {
    console.log("Gender is", gender);
    return (
      <ChildListingBox key={index}>
        {gender && gender !== "" && gender !== undefined ? (
          gender?.unique_name === taxonomyIds?.girlChildGender ? (
            <Icon name="ic_baby_girl" size={40} color="#000" />
          ) : (
            <Icon name="ic_baby" size={40} color="#000" />
          )
        ) : (
          <Icon name="ic_baby_girl" size={40} color="#000" />
        )}
        <ChildColArea1>
          <ChildListTitle>
            {data.childName}
            {gender != "" && gender != undefined ? (
              <Text style={styles.textStyle}>, {gender?.name}</Text>
            ) : null}
          </ChildListTitle>
          <Heading5>
            {data.birthDate != null &&
            data.birthDate != undefined &&
            !isFutureDate(data.birthDate)
              ? t("childProfileBornOn", {
                  childdob:
                    data.birthDate != null ? formatDate(data.birthDate) : "",
                })
              : t("expectedChildDobLabel")}
          </Heading5>
        </ChildColArea1>
        <ChildColArea2>
          {childList.length > 1 ? (
            <TouchableHighlight accessibilityLabel={accessibilityLabel(t, 'a11yDeleteChild', {name: data.childName || ''})} accessibilityRole="button" testID={`child-setup-delete-${data.uuid}`}
              style={styles.touchableRight}
              underlayColor="transparent"
              onPress={(): any => {
                deleteRecord(index, dispatch, data.uuid);
              }}
            >
              <ChildListAction>
                <Icon name="ic_trash" size={16} color="#000" />
              </ChildListAction>
            </TouchableHighlight>
          ) : null}
          <TouchableHighlight accessibilityLabel={accessibilityLabel(t, 'a11yEditChild', {name: data.childName || ''})} accessibilityRole="button" testID={`child-setup-edit-${data.uuid}`}
            style={styles.touchableLeft}
            underlayColor="transparent"
            onPress={(): any => editRecord(data)}
          >
            <ChildListAction>
              <ProfileEditIcon size={16} color="#000" />
            </ChildListAction>
          </TouchableHighlight>
        </ChildColArea2>
      </ChildListingBox>
    );
  };

  const childSetup = async (): Promise<any> => {
    // const Ages = await getAge(childList, childAge);
    // let apiJsonData;
    // if (Ages?.length > 0) {
    //   apiJsonData = apiJsonDataGet(String(Ages), "all")
    // }
    // else {
    //   apiJsonData = apiJsonDataGet("all", "all")
    // }
    const apiJsonData = apiJsonDataGet("all");
    const eventData = {
      name: ONBOARDING_CHILD_COUNT,
      params: { child_count: childList?.length },
    };
    logEvent(eventData, netInfo.isConnected);
    navigation.reset({
      index: 0,
      routes: [
        {
          name: "LoadingScreen",
          params: { apiJsonData: apiJsonData, prevPage: "ChildSetup" },
        },
      ],
    });
  };

  return (
    <>
      <View style={styles.containerView}>
        <FocusAwareStatusBar animated={true} backgroundColor={headerColor} />
        <OnboardingContainer>
          <OverlayLoadingComponent loading={loading} />
          <OnboardingHeading>
            <ChildCenterView>
              <Heading1Centerw>{t("childSetupListheader")}</Heading1Centerw>
              <ShiftFromTop30>
                <Heading3Centerw>
                  {t("childSetupListsubHeader")}
                </Heading3Centerw>
              </ShiftFromTop30>
            </ChildCenterView>
          </OnboardingHeading>
          <FlexCol>
            <ChildContentArea>
              <ChildListingArea>
                <ScrollView
                  style={[
                    styles.autoHeight,
                    {
                      maxHeight:
                        windowHeight -
                        parentViewHeight -
                        profileViewHeight -
                        140,
                    },
                  ]}
                  nestedScrollEnabled={true}
                >
                  {childList.length > 0 ? (
                    childList.map((item: ChildEntity, index: number) => {
                      console.log("here gender locale is", genders);
                      const genderLocal =
                        genders?.length > 0 && item.gender != ""
                          ? genders.find(
                              (genderset: any) =>
                                genderset.id == Number(item.gender)
                            )
                          : "";
                      console.log("here genderLocal locale is", genderLocal);
                      return renderDailyReadItem(
                        dispatch,
                        item,
                        index,
                        genderLocal
                      );
                    })
                  ) : (
                    <ChildListingBox>
                      <ChildColArea1>
                        {/* <Text>{t("noChildsTxt")}</Text> */}
                      </ChildColArea1>
                    </ChildListingBox>
                  )}
                </ScrollView>
              </ChildListingArea>
            </ChildContentArea>
            <View onLayout={onLayout} style={{ flexDirection: "column" }}>
              <ButtonWithBorder testID="child-setup-add-sibling"
                onPress={(): any =>
                  navigation.navigate("AddSiblingDataScreen", {
                    headerTitle: t("addChildProfileHeader"),
                    childData: null,
                  })
                }
              >
                <ButtonLeadingPlusLabel
                  label={t("childSetupListaddSiblingBtn")}
                  style={styles.plusBtnColor}
                />
              </ButtonWithBorder>
              <ButtonPrimary testID="child-setup-complete"
                onPress={(e: any): any => {
                  e.stopPropagation();
                  setLoading(true);
                  setTimeout(() => {
                    setLoading(false);
                    childSetup();
                  }, 0);
                }}
              >
                <ButtonUpperCaseText numberOfLines={2}>
                  {t("letGetStartedText")}
                </ButtonUpperCaseText>
              </ButtonPrimary>
            </View>
          </FlexCol>
        </OnboardingContainer>
      </View>
    </>
  );
};

export default ChildSetupList;
