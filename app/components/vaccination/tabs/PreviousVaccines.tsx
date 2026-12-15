import {accessibilityLabel} from '../../shared/accessibilityLabels';
import ProfileEditIcon from "@components/shared/ProfileEditIcon";
import {
  ButtonContainerAuto,
  ButtonText,
  ButtonTextSmLineL,
  ButtonVaccination,
} from "@components/shared/ButtonGlobal";
import { MainContainer } from "@components/shared/Container";
import { FDirRowStart } from "@components/shared/FlexBoxStyle";
import { RadioActive } from "@components/shared/radio";
import {
  ToolsActionView,
  ToolsHeadingView,
  ToolsHeadPress,
  ToolsIconView,
  ToolsIconView1,
  ToolsListContainer,
  ToolsListOuter,
} from "@components/shared/ToolsStyle";
import { useNavigation } from "@react-navigation/native";
import { greenColor } from "@styles/style";
import {
  Heading2,
  Heading4Regular,
  Heading5,
} from "@styles/typography";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { useAppSelector } from "../../../../App";
import { isFutureDate } from "../../../services/childCRUD";
import { formatStringDate } from "../../../services/Utils";
import Icon, { IconViewAlert } from "../../shared/Icon";
import { StackNavigationProp } from "@react-navigation/stack";
import useNetInfoHook from "../../../customHooks/useNetInfoHook";
import { selectActiveChild } from "../../../services/selectors";
import useDigitConverter from "../../../customHooks/useDigitConvert";
const styles = StyleSheet.create({
  alignCenter: { alignSelf: "center" },
  radioActive: { backgroundColor: greenColor, borderRadius: 50 },
  textNoLine: { textDecorationLine: "none" },
  toolsIconOuterView: { alignItems: "flex-end", flex: 1 },
  vaccineOuterView: { flex: 6, flexDirection: "row" },
});
export type PreviousRootStackParamList = {
  DetailsScreen:
    | {
        fromScreen: string;
        headerColor: any;
        backgroundColor: any;
        detailData: any;
        netInfo?: ReturnType<typeof useNetInfoHook>;
      }
    | undefined;
};
export type PreviousNewRootStackParamList = {
  AddChildVaccination:
    | { headerTitle: string; vcPeriod: any; editVaccineDate: any }
    | undefined;
};
export type PreviousNew1RootStackParamList = {
  AddChildVaccination: { headerTitle: string; vcPeriod: any } | undefined;
};
const PreviousVaccines = (props: any): any => {
  const { item, headerColor, backgroundColor } = props;
  const { t } = useTranslation();
  const netInfo = useNetInfoHook();
  const { convertDigits } = useDigitConverter();
  //const navigation = useNavigation<any>();
  const navigation =
    useNavigation<StackNavigationProp<PreviousRootStackParamList>>();
  const navigation1 =
    useNavigation<StackNavigationProp<PreviousNewRootStackParamList>>();
  const navigation2 =
    useNavigation<StackNavigationProp<PreviousNew1RootStackParamList>>();
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const activeChild = useAppSelector(selectActiveChild);
  const gotoArticle = (pinnedArticleId: any): any => {
    if (pinnedArticleId != 0) {
      navigation.navigate("DetailsScreen", {
        fromScreen: "VaccinationTab",
        headerColor: headerColor,
        backgroundColor: backgroundColor,
        detailData: pinnedArticleId,
        netInfo: netInfo,
      });
    }
  };
  const previousVaccineView = (v: any, i: any): any => {
    console.log(v, "...v..");
    return (
      <MainContainer key={i}>
        <FDirRowStart>
          <View style={styles.vaccineOuterView}>
            <ToolsIconView>
              {v.isMeasured ? (
                <RadioActive style={styles.radioActive}>
                  <Icon name="ic_tick" size={12} color="#FFF" />
                </RadioActive>
              ) : (
                <IconViewAlert>
                  <Icon name="ic_incom" size={24} color="#FFF" />
                </IconViewAlert>
              )}
            </ToolsIconView>
            <ToolsHeadingView>
              <Heading4Regular>
                {v.title}
                {v.isMeasured ? " - " : null}{" "}
                {v.isMeasured ? formatStringDate(v.measurementDate) : null}
              </Heading4Regular>

              {v?.pinned_article ? (
                <Pressable testID={`vaccine-previous-${item.periodID}-${v.uuid}-article`} onPress={(): any => gotoArticle(v.pinned_article)}>
                  <ButtonTextSmLineL numberOfLines={2}>
                    {t("vcArticleLink")}
                  </ButtonTextSmLineL>
                </Pressable>
              ) : null}
            </ToolsHeadingView>
          </View>
          <View style={styles.toolsIconOuterView}>
            <ToolsIconView1>
              {v.isMeasured ? (
                <Pressable accessibilityLabel={accessibilityLabel(t, 'editVcTitle')} accessibilityRole="button" testID={`vaccine-previous-${item.periodID}-${v.uuid}-edit`}
                  onPress={(): any =>
                    navigation1.navigate("AddChildVaccination", {
                      headerTitle: t("editVcTitle"),
                      vcPeriod: item,
                      editVaccineDate: v.measurementDate,
                    })
                  }
                >
                  <ProfileEditIcon size={16} color="#000" />
                </Pressable>
              ) : null}
            </ToolsIconView1>
          </View>
        </FDirRowStart>
      </MainContainer>
    );
  };
  const oldCalendar = item?.vaccines.filter((item: any) => {
    return item?.old_calendar == 1 && item?.isMeasured == true;
  });
  const newCalendar = item?.vaccines.filter((item: any) => {
    return item?.old_calendar == 0;
  });
  const totalVC = oldCalendar?.length + newCalendar?.length;
  const doneVc = item.vaccines.filter((item: any) => {
    return item.isMeasured;
  });
  const noVaccinesinAgePeriod = item.vaccines.every((el: any) => {
    return el.old_calendar == 1 && el.isMeasured == false ? true : false;
  });
  return (
    <>
      {noVaccinesinAgePeriod == false ? (
        <ToolsListOuter>
          <ToolsListContainer
            style={{
              backgroundColor: backgroundColor,
            }}
          >
            <ToolsIconView>
              {item.vaccines.every((el: any) => {
                return el.old_calendar == 1 || el.isMeasured == true;
              }) ? (
                <RadioActive style={styles.radioActive}>
                  <Icon name="ic_tick" size={12} color="#FFF" />
                </RadioActive>
              ) : (
                <IconViewAlert>
                  <Icon name="ic_incom" size={24} color="#FFF" />
                </IconViewAlert>
              )}
            </ToolsIconView>
            <ToolsHeadPress testID={`vaccine-previous-${item.periodID}-expand`}
              onPress={(): any => {
                setIsOpen(!isOpen);
              }}
            >
              <ToolsHeadingView>
                <Heading2 numberOfLines={2} ellipsizeMode="tail">{item.periodName}</Heading2>
                <Heading5>
                  {t("vaccinesTxt")}
                  {":"}
                  {convertDigits(totalVC)} {" | "}
                  {t("vaccinesDoneTxt")}
                  {":"}
                  {doneVc ? convertDigits(doneVc.length) : convertDigits(0)} {" | "}
                  {t("vaccinesPendingTxt")}
                  {":"}
                  {convertDigits(totalVC - (doneVc ? doneVc.length : 0))}
                </Heading5>
              </ToolsHeadingView>
              <ToolsActionView>
                <Icon
                  style={styles.alignCenter}
                  name={isOpen ? "ic_angle_up" : "ic_angle_down"}
                  size={10}
                  color="#000"
                />
              </ToolsActionView>
            </ToolsHeadPress>
          </ToolsListContainer>
          {isOpen ? (
            <>
              {item.vaccines.map((v: any, i: any) => {
                //console.log(v,"old_calendar",v.old_calendar)
                if (v.old_calendar == 1) {
                  if (v.isMeasured == true) {
                    return previousVaccineView(v, i);
                  } else {
                    return null;
                  }
                } else {
                  return previousVaccineView(v, i);
                }
              })}

              {item.vaccines.some((el: any) => {
                return el.isMeasured == false;
              }) ? (
                <ButtonContainerAuto>
                  <ButtonVaccination testID={`vaccine-previous-${item.periodID}-add`}
                    disabled={isFutureDate(activeChild?.birthDate)}
                    onPress={(): any =>
                      navigation2.navigate("AddChildVaccination", {
                        headerTitle: t("addVcTitle"),
                        vcPeriod: item,
                      })
                    }
                  >
                    <ButtonText numberOfLines={2}>{t("vcAddBtn")}</ButtonText>
                  </ButtonVaccination>
                </ButtonContainerAuto>
              ) : null}
            </>
          ) : null}
        </ToolsListOuter>
      ) : null}
    </>
  );
};
export default PreviousVaccines;
