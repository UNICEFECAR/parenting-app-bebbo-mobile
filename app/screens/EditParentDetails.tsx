import {accessibilityLabel} from '../components/shared/accessibilityLabels';
import {useCommittedRef} from "../customHooks/useCommittedRef";
import { returnToScreen } from "../navigation/returnToScreen";
// import { regexpEmojiPresentation, relationShipFatherId, relationShipMotherId } from '@assets/translations/appOfflineData/apiConstants';
import { appConfig } from "../instances";
import FocusAwareStatusBar from "@components/FocusAwareStatusBar";
import {
  ButtonMangeProfileContainer,
  ButtonPrimary,
  ButtonUpperCaseText,
} from '@components/shared/ButtonGlobal';
import {
  ChildRelationList,
  FormContainer,
  FormContainer1,
  FormDateAction,
  FormDateText,
  FormInputBox,
  FormInputGroup,
  LabelText,
} from "@components/shared/ChildSetupStyle";
import { MainManageProfileContainer } from "@components/shared/Container";
import {
  HeaderIconPress,
  HeaderIconView,
  HeaderRowView,
  HeaderTitleView,
} from "@components/shared/HeaderContainerStyle";
import Icon, { IconML } from "@components/shared/Icon";
import TextInputML from "@components/shared/TextInputML";
import ToggleRadios from "@components/ToggleRadios";
import { RootStackParamList } from "@navigation/types";
import { useFocusEffect } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import React, { useRef, useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Pressable, StyleSheet, Text, View } from "react-native";
import ActionSheet, {type AppActionSheetRef} from "@components/shared/AppActionSheet";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { ThemeContext } from "styled-components/native";
import { useAppDispatch, useAppSelector } from "../../App";
import { dataRealmCommon } from "../database/dbquery/dataRealmCommon";
import {
  ConfigSettingsEntity,
  ConfigSettingsSchema,
} from "../database/schema/ConfigSettingsSchema";
import { getAllConfigData, updateActiveChild } from "../services/childCRUD";
import {
  Heading2w,
  Heading3,
  ShiftFromTop10,
} from "@styles/typography";
import { bgcolorWhite } from "@styles/style";
import { selectActiveChild, selectParentGender, selectRelationshipToParent } from "../services/selectors";

type ChildSetupNavigationProp = StackNavigationProp<RootStackParamList>;

type Props = {
  route: any;
  navigation: ChildSetupNavigationProp;
};
const styles = StyleSheet.create({
  flex1: { flex: 1 },
  scrollContent: { paddingBottom: 24 },
  headerRowView: {
    maxHeight: 50,
  },
  headetTitleText: {
    color: bgcolorWhite,
  },
  textInputML: { width: "100%" },
});
const EditParentDetails = ({ route, navigation }: Props): any => {
  const { userParentalRoleData, userRelationToParentEdit, parentEditName } =
    route.params;
  const [relationship, setRelationship] = useState(
    userParentalRoleData ? userParentalRoleData : ""
  );
  const [relationshipUniqueName, setRelationshipUniqueName] = useState();
  const [userRelationToParent, setUserRelationToParent] = useState();
  const [relationshipName, setRelationshipName] = useState("");
  const [defaultGenderValue, setDefaultGenderValue] = React.useState<any>(null);
  let relationshipData = useAppSelector(selectParentGender);
  const taxonomyIds = useAppSelector(
    (state: any) => state.utilsData.taxonomyIds
  );
  const relationshipToParentGlobal = useAppSelector(selectRelationshipToParent);

  relationshipData = relationshipData
    .map((v: any) => ({ ...v, title: v.name }))
    .filter(function (e: any) {
      return e.unique_name != taxonomyIds?.bothParentGender;
    });
  const actionSheetRef = useRef<AppActionSheetRef>(null);
  const themeContext = useContext(ThemeContext);
  const dispatch = useAppDispatch();
  const { t } = useTranslation();
  const [parentName, setParentName] = React.useState(
    parentEditName ? parentEditName : ""
  );
  const headerColor = themeContext?.colors.PRIMARY_COLOR;
  const relationshipToParent =
    relationshipToParentGlobal.length > 0 && userParentalRoleData != ""
      ? relationshipToParentGlobal.find(
          (o: any) => o.id === userParentalRoleData
        )
      : "";
  const relationshipValue = relationshipData.find(
    (item: any) => item.id === userRelationToParentEdit
  );
  // console.log('result is',relationshipToParent);
  // Refresh from current inputs on focus; background metadata must not reset edits.
  const focusInputs = useCommittedRef({relationshipData, relationshipToParent, relationshipValue, userRelationToParentEdit});
  useFocusEffect(
    React.useCallback(() => {
      const {relationshipData: inputRelationshipData, relationshipToParent: inputRelationshipToParent, relationshipValue: inputRelationshipValue, userRelationToParentEdit: inputUserRelationToParentEdit} = focusInputs.current;

      setRelationshipName(
        inputRelationshipToParent != "" &&
          inputRelationshipToParent != null &&
          inputRelationshipToParent != undefined
          ? inputRelationshipToParent.name
          : ""
      );
      setUserRelationToParent(
        inputRelationshipToParent != "" &&
          inputRelationshipToParent != null &&
          inputRelationshipToParent != undefined
          ? inputRelationshipToParent.unique_name
          : ""
      );
      setDefaultGenderValue(
        inputUserRelationToParentEdit != ""
          ? inputRelationshipData.find(
              (item: any) => item.id == inputUserRelationToParentEdit
            )
          : { title: "" }
      );
      setRelationshipUniqueName(inputRelationshipValue?.unique_name || "");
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
    return (): any => {
      backHandler.remove();
    };
  }, [navigation]));
  const activeChild = useAppSelector(selectActiveChild);
  const saveParentData = async (
    relationship: any,
    parentName: any,
    userRelationToParent: any
  ): Promise<any> => {
    const relationshipnew: any = relationship;
    if (
      typeof relationshipnew === "string" ||
      relationshipnew instanceof String
    ) {
      relationship = relationshipnew;
    } else {
      relationship = String(relationshipnew);
    }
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
      "userName",
      parentName
    );
    userRelationToParent =
      userRelationToParent.length > 0 ? typeof userRelationToParent == "object" ? userRelationToParent[0].value : userRelationToParent : "";
    updateActiveChild(
      activeChild,
      "parent_gender",
      relationship,
      dispatch,
      String(userRelationToParent),
      taxonomyIds?.boyChildGender
    );
    await getAllConfigData(dispatch);
    returnToScreen(navigation, "ChildProfileScreen");
  };
  const getCheckedParentItem = (checkedItem: any): any => {
    if (
      typeof checkedItem.id === "string" ||
      checkedItem.id instanceof String
    ) {
      setRelationship(checkedItem.id);
      setRelationshipUniqueName(checkedItem.unique_name);
    } else {
      setRelationship(String(checkedItem.id));
      setRelationshipUniqueName(checkedItem.unique_name);
    }
  };
  return (
    <>
      <View style={[styles.flex1, { backgroundColor: bgcolorWhite }]}>
        <FocusAwareStatusBar animated={true} backgroundColor={headerColor} />
        <HeaderRowView
          style={[styles.headerRowView, { backgroundColor: headerColor }]}
        >
          <HeaderIconView>
            <HeaderIconPress accessibilityLabel={accessibilityLabel(t, 'a11yBack')} accessibilityRole="button" testID="parent-edit-back"
              onPress={(): any => {
                navigation.goBack();
              }}
            >
              <IconML name={"ic_back"} color="#FFF" size={15} />
            </HeaderIconPress>
          </HeaderIconView>
          <HeaderTitleView>
            <Heading2w style={styles.headetTitleText} numberOfLines={1}>
              {t("babyNotificationUpdateBtn")}
            </Heading2w>
          </HeaderTitleView>
        </HeaderRowView>
        <KeyboardAwareScrollView
          style={styles.flex1}
          contentContainerStyle={styles.scrollContent}
          bottomOffset={20}
          keyboardShouldPersistTaps="handled">
          <MainManageProfileContainer>
            <FormInputGroup testID="parent-edit-relationship-open"
              onPress={(): any => {
                actionSheetRef.current?.show();
              }}
            >
              <LabelText>{t("childSetuprelationSelectTitle")}</LabelText>

              <FormInputBox>
                <FormDateText>
                  <Text>{relationshipName ? relationshipName : "Select"}</Text>
                </FormDateText>
                <FormDateAction>
                  <Icon name="ic_angle_down" size={10} color="#000" />
                </FormDateAction>
              </FormInputBox>
            </FormInputGroup>
            <View>
              {userRelationToParent != null &&
              userRelationToParent != undefined &&
              userRelationToParent != taxonomyIds?.relationShipMotherId &&
              userRelationToParent != taxonomyIds?.relationShipFatherId ? (
                <FormContainer1>
                  <LabelText>{t("parentGender")}</LabelText>
                  <ToggleRadios testID="parent-edit-role"
                    options={relationshipData}
                    defaultValue={defaultGenderValue}
                    tickbgColor={headerColor}
                    tickColor={"#FFF"}
                    getCheckedItem={getCheckedParentItem}
                  />
                </FormContainer1>
              ) : null}
            </View>
            <ActionSheet ref={actionSheetRef}>
              <View style={{ marginBottom: 40 }}>
                {relationshipToParentGlobal.map((item: any, index: any) => {
                  return (
                    <ChildRelationList key={index}>
                      <Pressable testID={`parent-edit-relationship-${item.unique_name}`}
                        onPress={(): any => {
                          setUserRelationToParent(item.unique_name);

                          if (
                            item.unique_name == taxonomyIds?.relationShipMotherId
                          ) {
                            setRelationshipUniqueName(taxonomyIds?.femaleData?.unique_name);
                            if (
                              typeof taxonomyIds?.femaleData.unique_name ===
                                "string" ||
                              taxonomyIds?.femaleData.unique_name instanceof
                                String
                            ) {
                              setRelationship(
                                taxonomyIds?.femaleData.unique_name
                              );
                            } else {
                              setRelationship(
                                String(taxonomyIds?.femaleData.unique_name)
                              );
                            }
                          } else if (
                            item.unique_name == taxonomyIds?.relationShipFatherId
                          ) {
                            setRelationshipUniqueName(taxonomyIds?.maleData?.unique_name);
                            if (
                              typeof taxonomyIds?.maleData.unique_name ===
                                "string" ||
                              taxonomyIds?.maleData.unique_name instanceof String
                            ) {
                              setRelationship(taxonomyIds?.maleData.unique_name);
                            } else {
                              setRelationship(
                                String(taxonomyIds?.maleData.unique_name)
                              );
                            }
                          } else {
                            console.log(
                              "22",
                              userRelationToParent,
                              item.unique_name
                            );
                            if (
                              item.id == taxonomyIds?.relationShipMotherId ||
                              item.id == taxonomyIds?.relationShipFatherId
                            ) {
                              setRelationship("");
                            }
                          }
                          setRelationshipName(item.name);
                          actionSheetRef.current?.hide();
                        }}
                      >
                        <Heading3>{item.name}</Heading3>
                      </Pressable>
                    </ChildRelationList>
                  );
                })}
              </View>
            </ActionSheet>
            <FormContainer>
              <LabelText>{t("parentNameTxt")}</LabelText>
              <FormInputBox>
                <TextInputML testID="parent-edit-name"
                  autoCapitalize="none"
                  style={styles.textInputML}
                  autoCorrect={false}
                  maxLength={30}
                  onChangeText={(value: any): any => {
                    if (value.replace(/\s/g, "") == "") {
                      setParentName(value.replace(/\s/g, ""));
                    } else {
                      setParentName(
                        value.replace(appConfig.regexpEmojiPresentation, "")
                      );
                    }
                  }}
                  value={parentName}
                  //placeholder={t('parentPlaceNameTxt')}
                  //placeholderTextColor={"#77777779"}
                  allowFontScaling={false}
                />
              </FormInputBox>
            </FormContainer>
          </MainManageProfileContainer>
          <ShiftFromTop10>
            <ButtonMangeProfileContainer>
              <ButtonPrimary testID="parent-edit-save"
                disabled={
                  relationship == "" ||
                  relationship == null ||
                  relationship == undefined ||
                  parentName == null ||
                  parentName == undefined ||
                  parentName == ""
                    ? true
                    : false
                }
                onPress={(): any => {
                  saveParentData(
                    relationshipUniqueName,
                    parentName,
                    userRelationToParent
                  );
                }}
              >
                <ButtonUpperCaseText numberOfLines={2}>
                  {t("childSetupListsaveBtnText")}
                </ButtonUpperCaseText>
              </ButtonPrimary>
            </ButtonMangeProfileContainer>
          </ShiftFromTop10>
        </KeyboardAwareScrollView>
      </View>
    </>
  );
};

export default EditParentDetails;
