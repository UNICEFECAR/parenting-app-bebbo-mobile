import {accessibilityLabel} from '../components/shared/accessibilityLabels';
import {useCommittedRef} from "../customHooks/useCommittedRef";
import { returnToScreen } from "../navigation/returnToScreen";
import FocusAwareStatusBar from "@components/FocusAwareStatusBar";
import {
  ButtonMangeProfileContainer,
  ButtonPrimary,
  ButtonUpperCaseText,
} from "@components/shared/ButtonGlobal";
import {
  FormContainer,
  FormDateAction,
  FormDateContainer,
  FormDateText,
  FormInputBox,
  FormInputGroup,
  LabelText,
} from '@components/shared/ChildSetupStyle';
import { MainManageProfileContainer } from "@components/shared/Container";
import Icon, { IconML } from "@components/shared/Icon";
import { RootStackParamList } from "@navigation/types";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useFocusEffect } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { formatStringDate, getDatePickerLocale } from "../services/Utils";
import { Heading2w, ShiftFromTop10 } from "@styles/typography";
import React, { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { ThemeContext } from "styled-components/native";
import { useAppDispatch, useAppSelector } from "../../App";
import { addChild, deleteChild, getNewChild } from "../services/childCRUD";
import { DateTime } from "luxon";
import { dobMax } from "@app-types/types";
import {
  HeaderActionView,
  HeaderIconPress,
  HeaderIconView,
  HeaderRowView,
  HeaderTitleView,
} from '@components/shared/HeaderContainerStyle';
import DateTimePickerModal from "react-native-modal-datetime-picker";
import { appConfig } from "../instances";
import TextInputML from "@components/shared/TextInputML";
import useNetInfoHook from "../customHooks/useNetInfoHook";
import { setActiveChildData } from "../redux/reducers/childSlice";
import { bgcolorWhite } from "@styles/style";
import { selectChildAge, selectChildList } from "../services/selectors";
type ChildSetupNavigationProp = StackNavigationProp<
  RootStackParamList,
  "ChildProfileScreen"
>;

type Props = {
  route: any;
  navigation: ChildSetupNavigationProp;
};
const styles = StyleSheet.create({
  flex1: { flex: 1 },
  scrollContent: { paddingBottom: 24 },
  padding0: { padding: 0 },
  headerRowView: {
    maxHeight: 50,
  },
  headerTitleTextColor: {
    color: bgcolorWhite,
  },
  pressableView: { paddingLeft: 10, paddingRight: 10 },
  textInputML: { width: "100%" },
});
const AddExpectingChildProfile = ({ route, navigation }: Props): any => {
  const netInfo = useNetInfoHook();
  const childData = route.params.childData;
  const editScreen = childData && childData.uuid != "" ? true : false;
  const [clicked, setClicked] = useState(false);
  const [showdob, setdobShow] = useState(false);

  const childAge = useAppSelector(selectChildAge);
  const locale = useAppSelector((state: any) =>
    getDatePickerLocale(state.selectedCountry?.languageCode)
  );
  const themeContext = useContext(ThemeContext);
  const dispatch = useAppDispatch();
  const [name, setName] = React.useState("");
  const { t } = useTranslation();
  const [plannedTermDate, setPlannedTermDate] = React.useState<Date | null>(
    null
  );
  const [isDobDatePickerVisible, setDobDatePickerVisibility] = useState(false);
  const headerColor = themeContext?.colors.PRIMARY_COLOR;
  const ondobChange = (event: any, selectedDate: any): any => {
    const currentDate = selectedDate || plannedTermDate;
    setdobShow(Platform.OS === "ios");
    setPlannedTermDate(currentDate);
  };
  const showdobDatepicker = (): any => {
    setdobShow(true);
    if (Platform.OS == "ios") {
      setDobDatePickerVisibility(true);
    }
  };
  const languageCode = useAppSelector(
    (state: any) => state.selectedCountry.languageCode
  );
  const childList = useAppSelector(selectChildList);
  const handleDobConfirm = (event: any): any => {
    const date = event;
    ondobChange(event, date);
    setDobDatePickerVisibility(false);
  };
  // Refresh from current inputs on focus; background metadata must not reset edits.
  const focusInputs = useCommittedRef({childData});
  useFocusEffect(
    React.useCallback(() => {
      const {childData: inputChildData} = focusInputs.current;


      if (inputChildData?.uuid != "") {
        setName(inputChildData?.childName ? inputChildData?.childName : "");
        setPlannedTermDate(
          inputChildData?.birthDate != null ? new Date(inputChildData?.birthDate) : null
        );
      }
    }, [focusInputs])
  );
  useFocusEffect(React.useCallback(() => {
    const backAction = (): any => {
      navigation.goBack();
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
  }, [navigation]));
  const AddChild = async (): Promise<any> => {
    let insertData: any;
    if (name == "" || name == null) {
      insertData = editScreen
        ? await getNewChild(
            childData?.uuid,
            "",
            "true",
            null,
            "",
            plannedTermDate,
            t("childInfoBabyText"),
            "",
            "",
            childData?.createdAt
          )
        : await getNewChild(
            "",
            "",
            "true",
            null,
            "",
            plannedTermDate,
            t("childInfoBabyText"),
            "",
            "",
            null
          );
    } else {
      insertData = editScreen
        ? await getNewChild(
            childData?.uuid,
            "",
            "true",
            null,
            "",
            plannedTermDate,
            name,
            "",
            "",
            childData?.createdAt
          )
        : await getNewChild(
            "",
            "",
            "true",
            null,
            "",
            plannedTermDate,
            name,
            "",
            "",
            null
          );
    }

    const childSet: Array<any> = [];
    childSet.push(insertData);
    console.log(childSet);
    addChild(
      languageCode,
      editScreen,
      2,
      childSet,
      dispatch,
      navigation,
      childAge,
      null,
      null,
      netInfo,
      false,
      true,
      ""
    );
  };
  const deleteExpectedRecord = (
    index: number,
    dispatch: any,
    uuid: string,
    childList: any
  ): any => {
    return new Promise((resolve, reject) => {
      Alert.alert(t("deleteChildTxt"), t("deleteWarnTxt"), [
        {
          text: t("removeOption1"),
          onPress: (): any => resolve("error"),
          style: "cancel",
        },
        {
          text: t("removeOption2"),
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
            if (!deleted) return;
            if (index == 0) {
              const filterList = childList.filter(
                (item: any) => item.uuid != uuid
              );
              const selectedUuid = filterList[0];
              dispatch(setActiveChildData(selectedUuid));
            }
            returnToScreen(navigation, "ChildProfileScreen");
          },
        },
      ]);
    });
  };
  return (
    <>
      <View style={[styles.flex1, { backgroundColor: bgcolorWhite }]}>
        <FocusAwareStatusBar animated={true} backgroundColor={headerColor} />
        <HeaderRowView
          style={[
            styles.headerRowView,
            {
              backgroundColor: headerColor,
            },
          ]}
        >
          <HeaderIconView>
            <HeaderIconPress accessibilityLabel={accessibilityLabel(t, 'a11yBack')} accessibilityRole="button" testID="expected-child-back"
              onPress={(): any => {
                navigation.goBack();
              }}
            >
              <IconML name={"ic_back"} color="#FFF" size={15} />
            </HeaderIconPress>
          </HeaderIconView>
          <HeaderTitleView>
            {childData?.uuid ? (
              <Heading2w style={styles.headerTitleTextColor} numberOfLines={1}>
                {t("babyNotificationUpdateBtn")}{" "}
              </Heading2w>
            ) : (
              <Heading2w style={styles.headerTitleTextColor} numberOfLines={1}>
                {t("expectChildAddTxt2")}
              </Heading2w>
            )}
          </HeaderTitleView>
          {childList?.length > 1 && childData && childData?.uuid != "" ? (
            <HeaderActionView style={styles.padding0}>
              <Pressable accessibilityLabel={accessibilityLabel(t, 'a11yDeleteChild', {name: childData?.childName || ''})} accessibilityRole="button" testID="expected-child-delete"
                style={styles.pressableView}
                onPress={(): any => {
                  console.log("ChildData position", childData);
                  if (childData?.index == undefined) {
                    deleteExpectedRecord(
                      0,
                      dispatch,
                      childData?.uuid,
                      childList
                    );
                  } else {
                    deleteExpectedRecord(
                      childData?.index,
                      dispatch,
                      childData?.uuid,
                      childList
                    );
                  }
                  // deleteRecord(childData?.index, dispatch, childData?.uuid)
                }}
              >
                <Icon name={"ic_trash"} size={20} color="#FFF" />
              </Pressable>
            </HeaderActionView>
          ) : null}
        </HeaderRowView>

        <KeyboardAwareScrollView
          style={styles.flex1}
          contentContainerStyle={styles.scrollContent}
          bottomOffset={20}
          keyboardShouldPersistTaps="handled">
          <MainManageProfileContainer>
            <FormDateContainer>
              <FormInputGroup testID="expected-child-due-date" onPress={showdobDatepicker}>
                <LabelText> {t("expectChildDueDateTxt")}</LabelText>
                <FormInputBox>
                  <FormDateText>
                    {plannedTermDate ? (
                      <Text>{formatStringDate(plannedTermDate)}</Text>
                    ) : (
                      ""
                    )}
                  </FormDateText>
                  <FormDateAction>
                    <Icon name="ic_calendar" size={20} color="#000" />
                  </FormDateAction>
                </FormInputBox>
              </FormInputGroup>
            </FormDateContainer>

            <View>
              {showdob &&
                (Platform.OS != "ios" ? (
                  <DateTimePicker
                    testID="dobdatePicker"
                    minimumDate={
                      new Date(DateTime.local().plus({ days: 1 }).toISODate())
                    }
                    maximumDate={new Date(dobMax)}
                    value={plannedTermDate != null ? plannedTermDate : new Date()}
                    mode={"date"}
                    locale={locale}
                    display="spinner"
                    onChange={ondobChange}
                  />
                ) : (
                  <DateTimePickerModal
                    isVisible={isDobDatePickerVisible}
                    mode="date"
                    locale={locale}
                    onConfirm={handleDobConfirm}
                    date={
                      plannedTermDate != null
                        ? plannedTermDate
                        : new Date(DateTime.local().plus({ days: 1 }).toISODate())
                    }
                    onCancel={(): any => {
                      setDobDatePickerVisibility(false);
                    }}
                    minimumDate={
                      new Date(DateTime.local().plus({ days: 1 }).toISODate())
                    }
                    maximumDate={new Date(dobMax)}
                  />
                ))}
            </View>

            <FormContainer>
              <LabelText>{t("expectPreferNametxt")}</LabelText>
              <FormInputBox>
                <TextInputML testID="expected-child-name"
                  style={styles.textInputML}
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={30}
                  onChangeText={(value): any => {
                    if (value.replace(/\s/g, "") == "") {
                      setName(value.replace(/\s/g, ""));
                    } else {
                      setName(
                        value.replace(appConfig.regexpEmojiPresentation, "")
                      );
                    }
                  }}
                  value={name}
                  //placeholder={t('expectPreferNamePlacetxt')}
                  //placeholderTextColor={"#77777779"}
                  allowFontScaling={false}
                />
              </FormInputBox>
            </FormContainer>
          </MainManageProfileContainer>
          <ShiftFromTop10>
            <ButtonMangeProfileContainer>
              <ButtonPrimary testID="expected-child-save"
                disabled={
                  plannedTermDate == null ||
                  plannedTermDate == undefined ||
                  clicked
                    ? true
                    : false
                }
                onPress={(): any => {
                  setClicked(true);
                  setTimeout(() => {
                    AddChild();
                  }, 0);
                }}
              >
                <ButtonUpperCaseText numberOfLines={2}>
                  {childData && childData?.uuid != ""
                    ? t("editProfileBtn")
                    : t("growthScreensaveMeasures")}
                </ButtonUpperCaseText>
              </ButtonPrimary>
            </ButtonMangeProfileContainer>
          </ShiftFromTop10>
        </KeyboardAwareScrollView>
      </View>
    </>
  );
};

export default AddExpectingChildProfile;
