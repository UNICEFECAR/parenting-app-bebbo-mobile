import {accessibilityLabel} from '../../shared/accessibilityLabels';
import ProfileEditIcon from "@components/shared/ProfileEditIcon";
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
  Heading4,
  Heading4Regular,
  Heading5,
} from "@styles/typography";
import { DateTime } from "luxon";
import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { useAppSelector } from "../../../../App";
import { isFutureDate } from "../../../services/childCRUD";
import { formatStringDate, formatStringTime } from "../../../services/Utils";
import {
  ButtonContainerAuto,
  ButtonText,
  ButtonTextMdLine,
  ButtonTextSmLineL,
  ButtonVaccination,
} from "../../shared/ButtonGlobal";
import Icon, {IconViewBg} from '../../shared/Icon';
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
const UpcomingVaccines = (props: any): any => {
  const { item, headerColor, backgroundColor, currentPeriodId } = props;
  const { t } = useTranslation();
  const netInfo = useNetInfoHook();
  const navigation = useNavigation<any>();
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const activeChild = useAppSelector(selectActiveChild);
  const { convertDigits } = useDigitConverter();
  const reminders = activeChild.reminders;
  let vcReminder: any;
  const vaccineReminders = reminders.filter(
    (item: any) => item?.reminderType == "vaccine"
  );
  if (vaccineReminders.length > 0) {
    vaccineReminders.forEach((vaccineReminder: any) => {
      const today = DateTime.fromJSDate(new Date());
      const reminderDate = (DateTime.fromMillis(vaccineReminder?.reminderDate)).toJSDate();
      const hours = new Date(vaccineReminder?.reminderTime).getHours();
      const mins = new Date(vaccineReminder?.reminderTime).getMinutes();
      reminderDate.setHours(hours);
      reminderDate.setMinutes(mins);
      if (
        today.toMillis() <
        DateTime.fromJSDate(new Date(reminderDate)).toMillis()
      ) {
        vcReminder = vaccineReminder;
      }
    });
  }
  useEffect(() => {
    currentPeriodId == item?.periodID ? setIsOpen(true) : setIsOpen(false);
    // open first collapsible in upcoming vaccine period
  }, [currentPeriodId, item?.periodID]);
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
  const oldCalendar = item?.vaccines.filter((item: any) => {
    return item?.old_calendar == 1 && item?.isMeasured == true;
  });
  const newCalendar = item?.vaccines.filter((item: any) => {
    return item?.old_calendar == 0;
  });
  const totalVC = oldCalendar?.length + newCalendar?.length;
  const doneVc = item?.vaccines.filter((item: any) => {
    return item?.isMeasured;
  });
  const noVaccinesinAgePeriod = item.vaccines.every((el: any) => {
    return el.old_calendar == 1 && el.isMeasured == false ? true : false;
  });
  const upcomingVaccineView = (v: any, i: any): any => {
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
                <Icon name="ic_vaccination" size={20} color="#000" />
              )}
            </ToolsIconView>
            <ToolsHeadingView>
              <Heading4Regular>
                {v.title}
                {v.isMeasured ? " - " : null}{" "}
                {v.isMeasured ? formatStringDate(v.measurementDate) : null}
              </Heading4Regular>
              {v?.pinned_article ? (
                <Pressable testID={`vaccine-upcoming-${item.periodID}-${v.uuid}-article`} onPress={(): any => gotoArticle(v.pinned_article)}>
                  <ButtonTextSmLineL numberOfLines={2}>
                    {t("vcArticleLink")}
                  </ButtonTextSmLineL>
                </Pressable>
              ) : null}
            </ToolsHeadingView>
          </View>
          <View style={styles.toolsIconOuterView}>
            {v.isMeasured ? (
              <Pressable accessibilityLabel={accessibilityLabel(t, 'editVcTitle')} accessibilityRole="button" testID={`vaccine-upcoming-${item.periodID}-${v.uuid}-edit`}
                onPress={(): any =>
                  navigation.navigate("AddChildVaccination", {
                    headerTitle: t("editVcTitle"),
                    vcPeriod: item,
                    editVaccineDate: v.measurementDate,
                  })
                }
              >
                <ToolsIconView1>
                  <ProfileEditIcon size={16} color="#000" />
                </ToolsIconView1>
              </Pressable>
            ) : null}
          </View>
        </FDirRowStart>
      </MainContainer>
    );
  };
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
              <ToolsHeadPress accessibilityLabel={accessibilityLabel(t, 'a11yVaccinationPeriod', {title: item.periodName || ''})} accessibilityRole="button" accessibilityState={{expanded: isOpen}} testID={`vaccine-upcoming-${item.periodID}-expand`}
                onPress={(): any => {
                  setIsOpen(!isOpen);
                }}
              >
                {item?.vaccines.every((el: any) => {
                  return el.old_calendar == 1 || el.isMeasured == true;
                }) ? (
                  <RadioActive style={styles.radioActive}>
                    <Icon name="ic_tick" size={12} color="#FFF" />
                  </RadioActive>
                ) : (
                  <Icon name="ic_plus" size={24} color="#000" />
                )}
              </ToolsHeadPress>
            </ToolsIconView>
            <ToolsHeadPress testID={`vaccine-upcoming-${item.periodID}-expand`}
              onPress={(): any => {
                setIsOpen(!isOpen);
              }}
            >
              <ToolsHeadingView>
                <Heading2 numberOfLines={2} ellipsizeMode="tail">{item?.periodName}</Heading2>
                <Heading5>
                  {t("vaccinesTxt")}
                  {":"}
                  {convertDigits(totalVC)}
                  {" | "}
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
              {item?.vaccines.map((v: any, i: any) => {
                // console.log(v,"old_calendar",v.old_calendar)
                if (v.old_calendar == 1) {
                  if (v.isMeasured == true) {
                    return upcomingVaccineView(v, i);
                  } else {
                    return null;
                  }
                } else {
                  return upcomingVaccineView(v, i);
                }
              })}

              {/* Set Reminder After Add Time*/}
              {currentPeriodId == item?.periodID ? (
                <MainContainer>
                  {vcReminder ? (
                    <FDirRowStart>
                      <View style={styles.vaccineOuterView}>
                        <ToolsIconView>
                          <IconViewBg>
                            <Icon name="ic_time" size={20} color="#FFF" />
                          </IconViewBg>
                        </ToolsIconView>
                        <ToolsHeadingView>
                          <Heading4Regular>
                            {t("vcHasScheduled")}
                          </Heading4Regular>
                          <Heading4>
                            {formatStringDate(vcReminder?.reminderDate)}
                            {","}
                            {formatStringTime(vcReminder?.reminderTime)}
                          </Heading4>
                        </ToolsHeadingView>
                      </View>
                      <View style={styles.toolsIconOuterView}>
                        <Pressable accessibilityLabel={accessibilityLabel(t, 'vcEditReminderHeading')} accessibilityRole="button" testID={`vaccine-upcoming-${item.periodID}-edit-reminder`}
                          onPress={(): any => {
                            navigation.navigate("AddReminder", {
                              reminderType: "vaccine", // from remiderType
                              headerTitle: t("vcEditReminderHeading"),
                              buttonTitle: t("vcReminderAddBtn"),
                              titleTxt: t("vcReminderText"),
                              titleTxt2: t("vcDefinedReminderText"),
                              warningTxt: t("vcReminderDeleteWarning"),
                              headerColor: headerColor,
                              editReminderItem: vcReminder,
                            });
                          }}
                        >
                          <ToolsIconView1>
                            <ProfileEditIcon size={16} color="#000" />
                          </ToolsIconView1>
                        </Pressable>
                      </View>
                    </FDirRowStart>
                  ) : (
                    <Pressable testID={`vaccine-upcoming-${item.periodID}-add-reminder`}
                      disabled={isFutureDate(activeChild?.birthDate)}
                      onPress={(): any => {
                        navigation.navigate("AddReminder", {
                          reminderType: "vaccine", // from remiderType
                          headerTitle: t("vcReminderHeading"),
                          buttonTitle: t("vcReminderAddBtn"),
                          titleTxt: t("vcReminderText"),
                          titleTxt2: t("vcDefinedReminderText"),
                          warningTxt: t("vcReminderDeleteWarning"),
                          headerColor: headerColor,
                        });
                      }}
                    >
                      <ButtonTextMdLine numberOfLines={2}>
                        {t("vcSetReminder")}
                      </ButtonTextMdLine>
                    </Pressable>
                  )}
                  {/* Set Reminder Link */}
                </MainContainer>
              ) : null}
              {currentPeriodId == item?.periodID &&
              item?.vaccines.some((el: any) => {
                return el.isMeasured == false;
              }) ? (
                <ButtonContainerAuto>
                  <ButtonVaccination testID={`vaccine-upcoming-${item.periodID}-add`}
                    disabled={isFutureDate(activeChild?.birthDate)}
                    onPress={(): any =>
                      navigation.navigate("AddChildVaccination", {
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
export default UpcomingVaccines;
