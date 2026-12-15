import {accessibilityLabel} from '../../components/shared/accessibilityLabels';
import ProfileEditIcon from "@components/shared/ProfileEditIcon";
import {useCalendarDay} from "../../customHooks/useCalendarDay";
import {isFutureCalendarDate} from "../../services/calendarDate";
import {useCommittedRef} from "../../customHooks/useCommittedRef";
import { returnToScreen } from "../../navigation/returnToScreen";
import { appConfig } from "../../instances";
import ChildDate from "@components/ChildDate";
import FocusAwareStatusBar from "@components/FocusAwareStatusBar";
import { ArticleHeading } from "@components/shared/ArticlesStyle";
import {
  ButtonMangeProfileContainer,
  ButtonPrimary,
  ButtonUpperCaseText,
} from "@components/shared/ButtonGlobal";
import {
  FormContainerFlex,
  FormInputBox,
  FormInputGroup,
  LabelText,
} from "@components/shared/ChildSetupStyle";
import {
  MainContainer,
  MainManageProfileContainer,
} from "@components/shared/Container";
import {FlexCol} from '@components/shared/FlexBoxStyle';
import {
  HeaderActionView,
  HeaderIconPress,
  HeaderIconView,
  HeaderRowView,
  HeaderTitleView,
} from "@components/shared/HeaderContainerStyle";
import Icon, {IconML} from '@components/shared/Icon';
import { ProfileEditView } from "@components/shared/ProfileListingStyle";
import ToggleRadios from "@components/ToggleRadios";
import { HomeDrawerNavigatorStackParamList } from "@navigation/types";
import {useFocusEffect} from '@react-navigation/native';
import { StackNavigationProp } from "@react-navigation/stack";
import {
  Heading2,
  Heading2w,
  Heading4,
  Heading4Regular,
  ShiftFromTop10,
} from '@styles/typography';
import { CHILDREN_PATH, dobMax as dobMaxFuture } from "@app-types/types";
import React, { useRef, useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  BackHandler,
  ImageBackground,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import ActionSheet, {type AppActionSheetRef} from "@components/shared/AppActionSheet";
import { copyFile, exists, mkdir, unlink } from "@dr.pogodin/react-native-fs";
import { Image as ImageObject } from "react-native-image-crop-picker";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { ThemeContext } from "styled-components/native";
import { useAppDispatch, useAppSelector } from "../../../App";
import { deleteImageFile } from "../../downloadImages/ImageStorage";
import {addChild, deleteChild, getNewChild} from '../../services/childCRUD';
import MediaPicker from "../../services/MediaPicker";
import { validateForm } from "../../services/Utils";
import TextInputML from "@components/shared/TextInputML";
import OverlayLoadingComponent from "@components/OverlayLoadingComponent";
import useNetInfoHook from "../../customHooks/useNetInfoHook";
import { setActiveChildData } from "../../redux/reducers/childSlice";
import {bgcolorWhite, childProfileBgColor} from '@styles/style';
import VectorImage from "react-native-vector-image";
import { cameraProfileImage } from "../../instances";
import { selectChildAge, selectChildGenders, selectChildList } from "../../services/selectors";
type NotificationsNavigationProp =
  StackNavigationProp<HomeDrawerNavigatorStackParamList>;
type Props = {
  route: any;
  navigation: NotificationsNavigationProp;
};
const styles = StyleSheet.create({
  actionsheetView: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "center",
  },
  alignItemsCenter: { alignItems: "center" },
  container: {
    flex: 1,
    flexDirection: "column",
    height: 180,
  },
  flex1: { flex: 1 },
  scrollContent: { paddingBottom: 24 },
  headerRowView: { maxHeight: 50 },
  headetTitleText: {
    color: bgcolorWhite,
  },
  heading4: { flexShrink: 1, marginTop: 10, textAlign: "center" },

  image: {
    alignItems: "flex-end",
    flex: 1,
    justifyContent: "flex-start",
    resizeMode: "cover",
  },
  innerImageView: {
    flexDirection: "row",
    flex: 1,
    justifyContent: "center",
    padding: 16,
  },
  innerPressableView: {
    alignItems: "center",
    height: 180,
    justifyContent: "center",
  },
  padding0: { padding: 0 },
  pressableView: { paddingLeft: 10, paddingRight: 10 },
  width100: { width: "100%" },
});

const EditChildProfile = ({ route, navigation }: Props): any => {
  const netInfo = useNetInfoHook();
  const [_toggleCheckBox, _setToggleCheckBox] = useState(false);
  const childData = route.params.childData;
  const childList = useAppSelector(selectChildList);
  const editScreen = childData && childData.uuid != "" ? true : false;
  const themeContext = useContext(ThemeContext);
  const dispatch = useAppDispatch();
  const { t } = useTranslation();
  const headerColor = themeContext?.colors.PRIMARY_COLOR;

  const languageCode = useAppSelector(
    (state: any) => state.selectedCountry.languageCode
  );
  let genders = useAppSelector(selectChildGenders);

  const taxonomyIds = useAppSelector(
    (state: any) => state.utilsData.taxonomyIds
  );
  // genders = genders.map((v: any) => ({ ...v, title: v.name })).filter(function (e: { id: st }, i: any, a: any) {
  //   console.log(i, a);
  //   return e.unique_name != taxonomyIds?.bothChildGender;
  // });
  genders = genders
    .map((v: any) => ({ ...v, title: v.name }))
    .filter(function (e: any) {
      return e.unique_name != taxonomyIds?.bothChildGender;
    });
  const imageOptions = [
    { id: 0, iconName: "ic_trash", name: t("cameraOption1") },
    { id: 1, iconName: "ic_camera", name: t("cameraOption2") },
    { id: 2, iconName: "ic_gallery", name: t("cameraOption3") },
  ];
  const actionSheetRef = useRef<AppActionSheetRef>(null);
  const [capturedPhoto, setCapturedImage] = React.useState("");
  const [photoUri, setphotoUri] = React.useState("");
  const [photoDeleted, setPhotoDeleted] = React.useState(false);
  const [defaultGenderValue, setDefaultGenderValue] = React.useState<any>(null);
  const [birthDate, setBirthDate] = React.useState<Date>();
  const [name, setName] = React.useState(
    childData != null ? childData.childName : ""
  );
  const [plannedTermDate, setPlannedTermDate] = React.useState<Date>();
  const [isPremature, setIsPremature] = React.useState<string>("false");
  const uuid = childData != null ? childData.uuid : "";
  const createdAt = childData != null ? childData.createdAt : null;
  const today = useCalendarDay();
  const isExpected = String(isFutureCalendarDate(birthDate ?? childData?.birthDate, today));
  const [_destPath, setDestPath] = React.useState<string>("");
  const [loading, setLoading] = React.useState<boolean>(false);
  const childAge = useAppSelector(selectChildAge);
  const dobMax = uuid == "" ? new Date(new Date().setHours(23, 59, 59, 999)) : dobMaxFuture;
  const sendData = (data: any): any => {
    // the callback. Use a better name
    setBirthDate(data.birthDate);
    setPlannedTermDate(data.plannedTermDate);
    const myString: any = String(data.isPremature);
    setIsPremature(myString);
  };
  const [gender, setGender] = React.useState(
    childData != null ? childData.gender : 0
  );
  useFocusEffect(React.useCallback(() => {
    const backAction = (): any => {
      //console.log("11")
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
  // Refresh from current inputs on focus; background metadata must not reset edits.
  const focusInputs = useCommittedRef({childData, gender, genders, isExpected, taxonomyIds});
  useFocusEffect(
    React.useCallback(() => {
      const {childData: inputChildData, gender: inputGender, genders: inputGenders, isExpected: inputIsExpected, taxonomyIds: inputTaxonomyIds} = focusInputs.current;

      if (
        inputChildData != undefined &&
        inputChildData != null &&
        inputChildData != "" &&
        inputChildData.uuid != ""
      ) {
        setphotoUri(inputChildData.photoUri);
        if (
          inputChildData.photoUri != "" &&
          inputChildData.photoUri != null &&
          inputChildData.photoUri != undefined
        ) {
          setCapturedImage(
            "file://" + `${CHILDREN_PATH}/${inputChildData.photoUri}`
          );
        }
        sendData(inputChildData);
      }
      if (
        inputChildData != null &&
        inputChildData.uuid !== "" &&
        inputChildData?.gender === 0
      ) {
        setDefaultGenderValue(
          inputGenders.find(
            (item: any) => item.unique_name === inputTaxonomyIds?.girlChildGender
          )
        );
        const defaultGender = inputGenders.find(
          (item: any) => item.unique_name === inputTaxonomyIds?.girlChildGender
        );
        if (inputGender == 0 && inputIsExpected && defaultGender) {
          setGender(defaultGender.id);
        }
      } else {
        setDefaultGenderValue(
          inputGenders.find((item: any) => item.id === inputChildData?.gender)
        );
      }
    }, [focusInputs])
  );

  const onChildPhotoChange = async (image: ImageObject): Promise<any> => {
    // Create Documents/children folder if it doesnt exist
    if (!(await exists(CHILDREN_PATH))) {
      mkdir(CHILDREN_PATH);
    }
    setCapturedImage(image.path);
    setPhotoDeleted(false);
  };
  const removePhoto = (): any => {
    deleteImageFile(capturedPhoto)
      .then(async (data: any) => {
        console.log(data);
        MediaPicker.cleanupImages();
        setphotoUri("");
        setCapturedImage("");
      })
      .catch((error: any) => {
        console.log(error);
        Alert.alert(t("tryText"));
      });
  };
  const handleImageOptionClick = async (
    item: any,
    index: number
  ): Promise<any> => {
    console.log("index is", index);
    console.log("Obn image click1");
    if (item.id == 0) {
      Alert.alert(t("removePhotoTxt"), t("removeWarnTxt"), [
        {
          text: t("removePhotoOption1"),
          onPress: (): any => {
            console.log("pressed");
          },
          style: "cancel",
        },
        {
          text: t("removePhotoOption2"),
          onPress: (): any => {
            setPhotoDeleted(true);
          },
        },
      ]);
    } else if (item.id == 1) {
      console.log("Obn image click2");
      MediaPicker.showCameraImagePicker((image: any) => {
        console.log(image, "..image..");
        onChildPhotoChange(image);
      });
    } else if (item.id == 2) {
      console.log("Obn image click3");
      MediaPicker.showGalleryImagePicker((image: any) => {
        onChildPhotoChange(image);
      });
    }
  };
  const deleteRecord = (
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
  const setPhoto = async (uuid: string): Promise<any> => {
    const parts = capturedPhoto.split(".");
    let extension: string | null = null;
    if (parts.length > 1) {
      extension = parts[parts.length - 1].toLowerCase();
    }
    let newFilename: string;
    const timestamp = new Date().getTime();
    if (extension) {
      newFilename = `${uuid}_${timestamp}.${extension}`;
    } else {
      newFilename = uuid + "_" + timestamp;
    }

    // Set destPath
    const destPath = `${CHILDREN_PATH}/${newFilename}`;
    setDestPath(destPath);
    console.log(destPath);
    // Delete image if it exists
    if (await exists(destPath)) {
      await unlink(destPath);
    }

    // Copy image
    await copyFile(capturedPhoto, destPath);
    setphotoUri(destPath.replace(CHILDREN_PATH, ""));
    return destPath.replace(CHILDREN_PATH, "");
  };
  const AddChild = async (): Promise<any> => {
    // if dob /plannedTermDate changes, append notifications to current child's notifications in slice
    const isDefaultChild = "false";
    const insertData: any = editScreen
      ? await getNewChild(
        uuid,
        isDefaultChild,
        isExpected,
        plannedTermDate,
        isPremature,
        birthDate,
        name,
        photoUri,
        gender,
        createdAt
      )
      : await getNewChild(
        uuid,
        isDefaultChild,
        isExpected,
        plannedTermDate,
        isPremature,
        birthDate,
        name,
        photoUri,
        gender,
        createdAt
      );
    const childSet: Array<any> = [];
    if (photoDeleted == true) {
      removePhoto();
      insertData.photoUri = "";
    } else {
      if (
        capturedPhoto != null &&
        capturedPhoto != undefined &&
        capturedPhoto != ""
      ) {
        insertData.photoUri = await setPhoto(insertData.uuid);
      }
    }
    console.log(insertData, "...insertData");
    childSet.push(insertData);
    setLoading(false);
    console.log("Edited data is", childSet);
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

  const getCheckedItem = (checkedItem: (typeof genders)[0]): any => {
    setGender(checkedItem.id);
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
            <HeaderIconPress accessibilityLabel={accessibilityLabel(t, 'a11yBack')} accessibilityRole="button" testID="child-edit-back"
              onPress={(): any => {
                navigation.goBack();
              }}
            >
              <IconML name={"ic_back"} color="#FFF" size={15} />
            </HeaderIconPress>
          </HeaderIconView>
          <HeaderTitleView>
            {childData && childData?.uuid != "" ? (
              <Heading2w style={styles.headetTitleText} numberOfLines={1}>
                {t("babyNotificationUpdateBtn")}{" "}
              </Heading2w>
            ) : (
              <Heading2w style={styles.headetTitleText} numberOfLines={1}>
                {t("addChildProfileHeader")}
              </Heading2w>
            )}
          </HeaderTitleView>
          {childList?.length > 1 && childData && childData?.uuid != "" ? (
            <HeaderActionView style={styles.padding0}>
              <Pressable accessibilityLabel={accessibilityLabel(t, 'a11yDeleteChild', {name: childData?.childName || ''})} accessibilityRole="button" testID="child-edit-delete"
                style={styles.pressableView}
                onPress={(): any => {
                  console.log("ChildData position", childData);
                  if (childData?.index == undefined) {
                    deleteRecord(0, dispatch, childData?.uuid, childList);
                  } else {
                    deleteRecord(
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
        <OverlayLoadingComponent loading={loading} />
        <KeyboardAwareScrollView
          style={styles.flex1}
          contentContainerStyle={styles.scrollContent}
          bottomOffset={20}
          keyboardShouldPersistTaps="handled">
          <FlexCol>
            {capturedPhoto != "" &&
              capturedPhoto != null &&
              capturedPhoto != undefined &&
              photoDeleted == false ? (
              <View style={styles.container}>
                <ImageBackground
                  source={capturedPhoto != "" ? { uri: capturedPhoto } : undefined}
                  style={styles.image}
                >
                  <ProfileEditView accessibilityLabel={accessibilityLabel(t, 'a11yEditPhoto')} accessibilityRole="button" testID="child-edit-photo-icon"
                    onPress={(): any => {
                      actionSheetRef.current?.show();
                    }}
                  >
                    <ProfileEditIcon size={16} color="#000" />
                  </ProfileEditView>
                </ImageBackground>
              </View>
            ) : (
              <Pressable testID="child-edit-photo"
                style={[
                  styles.innerPressableView,
                  {
                    backgroundColor: childProfileBgColor,
                  },
                ]}
                onPress={(): any => {
                  actionSheetRef.current?.show();
                }}
              >
                <VectorImage source={cameraProfileImage} />
                <ShiftFromTop10>
                  <Heading4Regular>{t("uploadPhtototxt")}</Heading4Regular>
                </ShiftFromTop10>
              </Pressable>
            )}
            <MainManageProfileContainer>
              <FormInputGroup>
                <ShiftFromTop10>
                  <LabelText>{t("childNameTxt")}</LabelText>
                  <FormInputBox>
                    <TextInputML testID="child-edit-name"
                      style={styles.width100}
                      autoCapitalize="none"
                      autoCorrect={false}
                      maxLength={30}
                      onChangeText={(value: string): any => {
                        if (value.replace(/\s/g, "") == "") {
                          setName(value.replace(/\s/g, ""));
                        } else {
                          setName(
                            value.replace(appConfig.regexpEmojiPresentation, "")
                          );
                        }
                      }}
                      value={name}
                      //placeholder={t('childNamePlaceTxt')}
                      //placeholderTextColor={"#77777779"}
                      allowFontScaling={false}
                    />
                  </FormInputBox>
                </ShiftFromTop10>
              </FormInputGroup>

              {childData && childData?.uuid != "" ? (
                <ChildDate
                  sendData={sendData}
                  childData={childData}
                  dobMax={dobMax}
                />
              ) : (
                <ChildDate
                  sendData={sendData}
                  childData={childData}
                  dobMax={dobMax}
                  prevScreen="EditScreen"
                />
              )}
              {isExpected && isExpected == "true" ? null :
                <FormContainerFlex>
                  <LabelText>{t("genderLabel")}</LabelText>
                  <ToggleRadios testID="child-edit-gender"
                    options={genders}
                    defaultValue={defaultGenderValue}
                    tickbgColor={headerColor}
                    tickColor={"#FFF"}
                    getCheckedItem={getCheckedItem}
                  />
                </FormContainerFlex>
              }
              {/* <CheckboxItem>
              <View>
                {toggleCheckBox ? (
                  <CheckboxActive
                    style={
                      disablePrematureCheck ? styles.disabledCheckBox : null
                    }>
                    <Icon name="ic_tick" size={12} color="#000" />
                  </CheckboxActive>
                ) : (
                  <Checkbox></Checkbox>
                )}
              </View>
            </CheckboxItem> */}
            </MainManageProfileContainer>
          </FlexCol>
          <ShiftFromTop10>
            <ButtonMangeProfileContainer>
              <ButtonPrimary testID="child-edit-save"
                disabled={
                  loading ||
                  !validateForm(
                    1,
                    birthDate,
                    isPremature,
                    "",
                    plannedTermDate,
                    name,
                    gender
                  )
                }
                onPress={(e: any): any => {
                  e.preventDefault();
                  if (loading) return;
                  console.log("ssd");
                  setLoading(true);
                  const validated = validateForm(
                    1,
                    birthDate,
                    isPremature,
                    "",
                    plannedTermDate,
                    name,
                    gender
                  );
                  console.log("24455e655", validated);
                  if (validated == true) {
                    setTimeout(() => {
                      //setLoading(false);
                      AddChild();
                    }, 0);
                  }
                  // }
                }}
              >
                {childData && childData?.uuid != "" ? (
                  <ButtonUpperCaseText numberOfLines={2}>
                    {t("childSetupListsaveBtnText")}
                  </ButtonUpperCaseText>
                ) : (
                  <ButtonUpperCaseText numberOfLines={2}>
                    {t("childSetupListsaveBtnText")}
                  </ButtonUpperCaseText>
                )}
              </ButtonPrimary>
            </ButtonMangeProfileContainer>
          </ShiftFromTop10>

          <ActionSheet ref={actionSheetRef}>
            <MainContainer>
              <ArticleHeading>
                <Heading2>{t("cameraOptionsHeader")}</Heading2>
              </ArticleHeading>
              <View style={styles.actionsheetView}>
                {imageOptions.map((item, index) => {
                  // console.log('imageOptions', item)
                  if (
                    index == 0 &&
                    (capturedPhoto == "" ||
                      capturedPhoto == null ||
                      capturedPhoto == undefined ||
                      photoDeleted == true)
                  ) {
                    return null;
                  } else {
                    return (
                      <View key={index} style={styles.innerImageView}>
                        <Pressable testID={`child-edit-photo-option-${item.id}`}
                          style={styles.alignItemsCenter}
                          onPress={async (): Promise<void> => {
                            if (!(await actionSheetRef.current?.hideAndWait())) return;
                            handleImageOptionClick(item, index);
                          }}
                        >
                          <Icon name={item.iconName} size={50} color="#000" />
                          <Heading4 style={styles.heading4}>
                            {item.name}
                          </Heading4>
                        </Pressable>
                      </View>
                    );
                  }
                })}
              </View>
            </MainContainer>
          </ActionSheet>
        </KeyboardAwareScrollView>
      </View>
    </>
  );
};
export default EditChildProfile;
