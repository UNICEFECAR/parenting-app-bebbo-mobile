import {accessibilityLabel} from '../components/shared/accessibilityLabels';
import { appConfig } from "../instances";
import ChildDate from "@components/ChildDate";
import FocusAwareStatusBar from "@components/FocusAwareStatusBar";
import OverlayLoadingComponent from "@components/OverlayLoadingComponent";
import {
  ButtonPrimary,
  ButtonRow,
  ButtonText,
} from "@components/shared/ButtonGlobal";
import {
  ChildCenterView,
  ChildSetupDivider,
  FormContainer1,
  FormInputBox,
  LabelText,
  OrHeadingView,
  ParentSetUpDivider,
} from "@components/shared/ChildSetupStyle";
import Icon from "@components/shared/Icon";
import OnboardingContainer from "@components/shared/OnboardingContainer";
import {FlexCol, FlexRow, Flex2} from '@components/shared/FlexBoxStyle';
import OnboardingHeading from "@components/shared/OnboardingHeading";
import ToggleRadios from "@components/ToggleRadios";
import { RootStackParamList } from "@navigation/types";
import { CommonActions, useFocusEffect } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { dobMax } from "../types/types";
import React, { useRef, createRef, useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {Pressable, View, ScrollView, StyleSheet} from 'react-native';
import { ThemeContext } from "styled-components/native";
import { useAppDispatch, useAppSelector } from "../../App";
import { userRealmCommon } from "../database/dbquery/userRealmCommon";
import {
  ChildEntity,
  ChildEntitySchema,
} from "../database/schema/ChildDataSchema";
import {
  addChild,
  apiJsonDataGet,
  getNewChild,
  isFutureDate,
  setActiveChild,
} from '../services/childCRUD';
import { validateForm } from "../services/Utils";
import {
  Heading1Centerw,
  Heading4Regularw,
  ShiftFromTop20,
  Heading3w,
  ShiftFromTop25,
  Heading2Centerw,
  Heading3BoldCenterrw,
  ShiftFromTopBottom20,
} from "@styles/typography";
import useNetInfoHook from "../customHooks/useNetInfoHook";
import TextInputML from "@components/shared/TextInputML";
import { bgcolorWhite2, secondaryBtnColor } from "@styles/style";
import { logEvent } from "../services/EventSyncService";
import {
  EXPECTED_CHILD_ENTERED,
  ONBOARDING_SKIPPED,
} from "@assets/data/firebaseEvents";
import { dataRealmCommon } from "../database/dbquery/dataRealmCommon";
import {
  ConfigSettingsEntity,
  ConfigSettingsSchema,
} from "../database/schema/ConfigSettingsSchema";
import { setAllLocalNotificationGenerateType } from "../redux/reducers/notificationSlice";
import { selectChildAge, selectChildGenders, selectParentGender, selectRelationshipToParent } from "../services/selectors";

type ChildSetupNavigationProp = StackNavigationProp<
  RootStackParamList,
  "ChildSetupList"
>;

type Props = {
  route: { params: { birthDate?: Date; relationship?: string; relationshipname?: string; userRelationToParent?: any; parentName?: string } };
  navigation: ChildSetupNavigationProp;
};
const styles = StyleSheet.create({
  containerView: {
    backgroundColor: bgcolorWhite2,
    flex: 1,
  },
  flex2Style: {
    alignItems: "flex-start",
  },
  flexRow1: {
    marginTop: 10,
  },
  scrollViewStyle: {
    padding: 0,
    paddingTop: 0,
  },
  textInputStyle: {
    width: "100%",
  },
  textParentInfoStyle: {
    textAlign: "center",
  },
  dividerStyle: {
    marginEnd: 20,
  },
  orDividerStyle: {
    width: 172,
    alignSelf: "center",
  },
  uploadTextStyle: {
    color: secondaryBtnColor,
  },
});
const AddChildInfoSetup = ({ route, navigation }: Props): any => {
  const { t } = useTranslation();
  const [relationship, setRelationship] = useState("");
  const [userRelationToParent, setUserRelationToParent] = useState();
  const [_relationshipname, setRelationshipName] = useState("");
  const [birthDate, setBirthDate] = useState<Date>(new Date());
  const [plannedTermDate, setPlannedTermDate] = useState<Date>();
  const [_isImportRunning, _setIsImportRunning] = useState(false);
  const [isPremature, setIsPremature] = useState<string>("false");
  const [isExpected, setIsExpected] = useState<string>("false");
  const [name, setName] = React.useState("");
  const [loading, setLoading] = useState(false);
  const [_isImportAlertVisible, _setImportAlertVisible] = useState(false);
  createRef<any>();
  const netInfo = useNetInfoHook();
  useAppSelector(selectParentGender);
  useAppSelector(selectRelationshipToParent);
  const languageCode = useAppSelector(
    (state: any) => state.selectedCountry.languageCode
  );
  const childAge = useAppSelector(selectChildAge);
  createRef<any>();
  const [gender, setGender] = React.useState(0);
  const dispatch = useAppDispatch();
  const sendData = (data: any): any => {
    // the callback. Use a better name
    setBirthDate(data.birthDate);
    setPlannedTermDate(data.plannedTermDate);
    const myString = String(data.isPremature);
    setIsPremature(myString);
    setIsExpected(String(data.isExpected));
  };
  let genders = useAppSelector(selectChildGenders);
  const taxonomyIds = useAppSelector(
    (state: any) => state.utilsData.taxonomyIds
  );
  genders = genders
    .map((item: any) => ({ ...item, title: item.name }))
    .filter(function (filterItem: any) {
      return filterItem.unique_name != taxonomyIds?.bothChildGender;
    });

  useFocusEffect(
    React.useCallback(() => {
      const timer = setTimeout(() => {
        navigation.dispatch((state) => {
          // Remove the home route from the stack
          const routes = state.routes.filter((r) => r.name !== "LoadingScreen");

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
  useEffect(() => {
    setRelationship(route?.params.relationship ?? "");
    setRelationshipName(route?.params.relationshipname ?? "");
    setUserRelationToParent(route?.params.userRelationToParent);
  }, [route?.params]);
  const getCheckedItem = (checkedItem: (typeof genders)[0]): any => {
    setGender(checkedItem.id);
  };

  useRef(false);

  const AddChild = async (
    isDefaultChild: boolean,
    isDefaultName: boolean
  ): Promise<any> => {
    await userRealmCommon.getData<ChildEntity>(ChildEntitySchema);
    let defaultName;
    if (isDefaultName) {
      defaultName = "Baby";
    } else {
      defaultName = name;
    }
    let insertData: any = null;
    const isDefault = isDefaultChild ? "true" : "false";
    insertData = await getNewChild(
      "",
      isDefault,
      isExpected,
      plannedTermDate,
      isPremature,
      birthDate,
      defaultName,
      "",
      gender,
      null
    );
    const childSet: Array<any> = [];
    childSet.push(insertData);
    if (isDefaultChild) {
      const eventData = { name: ONBOARDING_SKIPPED };
      logEvent(eventData, netInfo.isConnected);
      if (childSet[0].isExpected == true || childSet[0].isExpected == "true") {
        const eventData = { name: EXPECTED_CHILD_ENTERED };
        logEvent(eventData, netInfo.isConnected);
      }
      const isUserEnteredChildData = "true";
      await userRealmCommon.create<ChildEntity>(ChildEntitySchema, childSet);
      await dataRealmCommon.updateSettings<ConfigSettingsEntity>(
        ConfigSettingsSchema,
        "userParentalRole",
        relationship
      );
      await dataRealmCommon.updateSettings<ConfigSettingsEntity>(
        ConfigSettingsSchema,
        "userRelationToParent",
        String(userRelationToParent)
      );
      await dataRealmCommon.updateSettings<ConfigSettingsEntity>(
        ConfigSettingsSchema,
        "currentActiveChildId",
        childSet[0].uuid
      );
      await dataRealmCommon.updateSettings<ConfigSettingsEntity>(
        ConfigSettingsSchema,
        "userEnteredChildData",
        isUserEnteredChildData
      );
      await setActiveChild(
        languageCode,
        childSet[0].uuid,
        dispatch,
        childAge,
        false
      );
      const localnotiFlagObj = {
        generateFlag: true,
        generateType: "add",
        childuuid: "all",
      };
      await dispatch(setAllLocalNotificationGenerateType(localnotiFlagObj));
      const apiJsonData = apiJsonDataGet("all");
      console.log("child API json data is ", apiJsonData);
      navigation.reset({
        index: 0,
        routes: [
          {
            name: "LoadingScreen",
            params: { apiJsonData: apiJsonData, prevPage: "ChildSetup" },
          },
        ],
      });
    } else {
      addChild(
        languageCode,
        false,
        0,
        childSet,
        dispatch,
        navigation,
        childAge,
        relationship,
        userRelationToParent,
        netInfo,
        isDefaultChild,
        false
      );
    }
  };

  const themeContext = useContext(ThemeContext);
  const headerColor = themeContext?.colors.PRIMARY_REDESIGN_COLOR;
  return (
    <>
      <View style={styles.containerView}>
        <FocusAwareStatusBar animated={true} backgroundColor={headerColor} />
        <OverlayLoadingComponent loading={loading} />
        <ScrollView contentContainerStyle={styles.scrollViewStyle}>
          <OnboardingContainer>
            <FlexRow>
              <ShiftFromTop25>
                <Pressable accessibilityLabel={accessibilityLabel(t, 'a11yBack')} accessibilityRole="button" testID="child-info-back"
                  onPress={(_e: any): any => {
                    navigation.navigate("ChildSetup");
                  }}
                >
                  <Icon name={"ic_back"} size={12} color="#2D2926" />
                </Pressable>
              </ShiftFromTop25>
              <OrHeadingView>
                <ChildSetupDivider
                  style={styles.dividerStyle}
                ></ChildSetupDivider>
                <ParentSetUpDivider></ParentSetUpDivider>
              </OrHeadingView>
            </FlexRow>

            <OnboardingHeading>
              <ChildCenterView>
                <Heading1Centerw>{t("childSetupheader")}</Heading1Centerw>
              </ChildCenterView>
            </OnboardingHeading>

            <FlexCol>
              <Heading3w style={styles.textParentInfoStyle}>
                {t("addBasicChildInfo")}
              </Heading3w>
              <ChildDate
                sendData={sendData}
                dobMax={dobMax}
                prevScreen="Onboarding"
              />
              <ShiftFromTop20>
                <LabelText>{t("childNameTxt")}</LabelText>
                <FormInputBox>
                  <TextInputML testID="child-info-name"
                    style={styles.textInputStyle}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={30}
                    onChangeText={(value: any): any => {
                      if (value.replace(/\s/g, "") == "") {
                        setName(value.replace(/\s/g, ""));
                      } else {
                        setName(
                          value.replace(appConfig.regexpEmojiPresentation, "")
                        );
                      }
                    }}
                    value={name}
                    placeholder={t("childNamePlaceTxt")}
                    placeholderTextColor={"gray"}
                    allowFontScaling={false}
                  />
                </FormInputBox>
              </ShiftFromTop20>
              <View>
                {birthDate != null &&
                  birthDate != undefined &&
                  !isFutureDate(birthDate) ? (
                  <FormContainer1>
                    <LabelText>{t("genderLabel")}</LabelText>
                    <ToggleRadios testID="child-info-gender"
                      options={genders}
                      tickbgColor={headerColor}
                      tickColor={"#FFF"}
                      getCheckedItem={getCheckedItem}
                    />
                  </FormContainer1>
                ) : null}
              </View>

              <ButtonRow>
                <ButtonPrimary testID="child-info-save"
                  disabled={
                    birthDate != null &&
                      birthDate != undefined &&
                      !isFutureDate(birthDate)
                      ? !validateForm(
                        0,
                        birthDate,
                        isPremature,
                        relationship,
                        plannedTermDate,
                        name,
                        gender
                      )
                      : !validateForm(
                        3,
                        birthDate,
                        isPremature,
                        relationship,
                        plannedTermDate,
                        name,
                        gender
                      )
                  }
                  onPress={(e: any): any => {
                    e.stopPropagation();
                    setLoading(true);
                    let validated: any = false;
                    if (
                      birthDate != null &&
                      birthDate != undefined &&
                      !isFutureDate(birthDate)
                    ) {
                      validated = validateForm(
                        0,
                        birthDate,
                        isPremature,
                        relationship,
                        plannedTermDate,
                        name,
                        gender
                      );
                    } else if (
                      birthDate != null &&
                      birthDate != undefined &&
                      isFutureDate(birthDate)
                    ) {
                      validated = validateForm(
                        3,
                        birthDate,
                        isPremature,
                        relationship,
                        plannedTermDate,
                        name,
                        gender
                      );
                    }
                    if (validated == true) {
                      setTimeout(() => {
                        setLoading(false);
                        AddChild(false, false);
                      }, 0);
                    } else {
                      console.log("in else");
                    }
                  }}
                >
                  <ButtonText>{t("childSetupcontinueBtnText")}</ButtonText>
                </ButtonPrimary>
              </ButtonRow>

              <FlexCol>
                <ParentSetUpDivider
                  style={styles.orDividerStyle}
                ></ParentSetUpDivider>

                <ShiftFromTop20>
                  <Heading2Centerw>{t("ORkeyText")}</Heading2Centerw>
                </ShiftFromTop20>

                <ShiftFromTop20>
                  <Pressable testID="child-info-skip"
                    onPress={(e: any): any => {
                      e.stopPropagation();
                      setTimeout(() => {
                        AddChild(true, true);
                      }, 0);
                    }}
                  >
                    <Heading3BoldCenterrw style={styles.uploadTextStyle}>
                      {t("walkthroughButtonSkip")}
                    </Heading3BoldCenterrw>
                  </Pressable>
                </ShiftFromTop20>

                <ShiftFromTopBottom20>
                  <Flex2>
                    <Heading4Regularw>
                      {t("childProfileSkipText")}
                    </Heading4Regularw>
                  </Flex2>
                </ShiftFromTopBottom20>
              </FlexCol>
            </FlexCol>
          </OnboardingContainer>
        </ScrollView>
      </View>
    </>
  );
};

export default AddChildInfoSetup;
