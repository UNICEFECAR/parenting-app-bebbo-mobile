import {accessibilityLabel} from '../shared/accessibilityLabels';
import ProfileEditIcon from "@components/shared/ProfileEditIcon";
import UnderlinedText from "@components/shared/UnderlinedText";
import { MainContainer } from "@components/shared/Container";
import { Bullets, BulletsView } from "@components/shared/Divider";
import { FDirRowStart, FlexDirRow } from "@components/shared/FlexBoxStyle";
import { RadioActive } from "@components/shared/radio";
import {
  HealthDesc,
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
  Paragraph,
  ShiftFromBottom15,
  ShiftFromTop15,
  ShiftFromTop5,
  ShiftFromTopBottom10,
} from "@styles/typography";
import { DateTime } from "luxon";
import React, { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ThemeContext } from "styled-components/native";
import { useAppSelector } from "../../../App";
import { isFutureDate } from "../../services/childCRUD";
import { formatStringDate, formatStringTime } from "../../services/Utils";
import {
  ButtonContainerAuto,
  ButtonHealth,
  ButtonText,
  ButtonTextMdLine,
  ButtonTextSmLineL,
} from "../shared/ButtonGlobal";
import Icon, { IconViewBg } from "../shared/Icon";
import useNetInfoHook from "../../customHooks/useNetInfoHook";
import { selectActiveChild, selectVaccineData } from "../../services/selectors";
import useDigitConverter from "../../customHooks/useDigitConvert";
const styles = StyleSheet.create({
  dirView: { flex: 6, flexDirection: "row" },
  iconStyle: { alignSelf: "center" },
  pressableOuterView: { alignItems: "flex-end", flex: 1 },
  radioActive: { backgroundColor: greenColor },
  textDecoration: { textDecorationLine: "none" },
});
const UpcomingHealthCheckup = (props: any): any => {
  const {
    item,
    childAgeIndays,
    headerColor,
    backgroundColor,
    currentPeriodId,
  } = props;
  const { t } = useTranslation();
  const navigation = useNavigation<any>();
  const netInfo = useNetInfoHook();
  const { convertDigits } = useDigitConverter();
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const themeContext = useContext(ThemeContext);
  const artHeaderColor = themeContext?.colors.ARTICLES_COLOR;
  const artBackgroundColor = themeContext?.colors.ARTICLES_TINTCOLOR;
  const activeChild = useAppSelector(selectActiveChild);
  const reminders = activeChild.reminders;
  let hcReminder: any;
  const healthCheckupReminders = reminders.filter(
    (item: any) => item?.reminderType == "healthCheckup"
  );
  if (healthCheckupReminders.length > 0) {
    healthCheckupReminders.forEach((healthCheckupReminder: any) => {
      const today = DateTime.fromJSDate(new Date());
      const reminderDate = (DateTime.fromMillis(healthCheckupReminder?.reminderDate)).toJSDate();
      const hours = new Date(healthCheckupReminder?.reminderTime).getHours();
      const mins = new Date(healthCheckupReminder?.reminderTime).getMinutes();
      reminderDate.setHours(hours);
      reminderDate.setMinutes(mins);
      if (
        today.toMillis() <
        DateTime.fromJSDate(new Date(reminderDate)).toMillis()
      ) {
        hcReminder = healthCheckupReminder;
      }
    });
  }
  const gotoArticle = (pinnedArticleId: any): any => {
    if (pinnedArticleId != 0) {
      navigation.navigate("DetailsScreen", {
        fromScreen: "HealthCheckupsTab",
        headerColor: artHeaderColor,
        backgroundColor: artBackgroundColor,
        detailData: pinnedArticleId,
        netInfo: netInfo,
      });
    }
  };

  const allVaccineData = useAppSelector(selectVaccineData);
  const getVaccineName = (vaccineID: any): any => {
    return allVaccineData?.find((v: any) => v.uuid == vaccineID)?.title;
  };
  useEffect(() => {
    currentPeriodId == item?.id ? setIsOpen(true) : setIsOpen(false);
    // open first collapsible in upcoming vaccine period
  }, [currentPeriodId, item?.id]);
  return (
    <>
      <ToolsListOuter>
        <ToolsListContainer
          style={{
            backgroundColor: backgroundColor,
          }}
        >
          <ToolsIconView>
            {item?.growthMeasures?.measurementDate ? (
              <RadioActive style={styles.radioActive}>
                <Icon name="ic_tick" size={12} color="#FFF" />
              </RadioActive>
            ) : (
              <Icon name="ic_plus" size={20} color="#000" />
            )}
          </ToolsIconView>
          <ToolsHeadPress testID={`health-upcoming-${item.id}-expand`}
            onPress={(): any => {
              setIsOpen(!isOpen);
            }}
          >
            <ToolsHeadingView>
              <Heading2>{item?.title}</Heading2>
              {item?.growthMeasures?.measurementDate ? (
                <Text>{item?.growthMeasures?.measurementDate}</Text>
              ) : null}
            </ToolsHeadingView>

            <ToolsActionView>
              <FlexDirRow>
                <Icon
                  style={styles.iconStyle}
                  name={isOpen ? "ic_angle_up" : "ic_angle_down"}
                  size={10}
                  color="#000"
                />
              </FlexDirRow>
            </ToolsActionView>
          </ToolsHeadPress>
        </ToolsListContainer>
        {isOpen ? (
          <>
            <MainContainer>
              <FDirRowStart>
                <ToolsIconView>
                  <Icon name="ic_vaccination" size={20} color="#000" />
                </ToolsIconView>
                <ToolsHeadingView>
                  {item?.growthMeasures?.uuid ? (
                    <ShiftFromTop5>
                      <ShiftFromBottom15>
                        <Heading4Regular>
                          {item?.growthMeasures?.didChildGetVaccines
                            ? t("hcVaccineText")
                            : t("hcNoVaccineTxt")}
                        </Heading4Regular>
                      </ShiftFromBottom15>
                    </ShiftFromTop5>
                  ) : (
                    <ShiftFromTop5>
                      <ShiftFromBottom15>
                        <Heading4Regular>{t("hcNoVaccineTxt")}</Heading4Regular>
                      </ShiftFromBottom15>
                    </ShiftFromTop5>
                  )}

                  {item?.growthMeasures?.didChildGetVaccines ? (
                    <HealthDesc>
                      {item?.growthMeasures?.measuredVaccineIds?.map(
                        (vaccineItem: any, index: number) => {
                          if (vaccineItem) {
                            return (
                              <View key={index}>
                                <BulletsView>
                                  <Bullets></Bullets>
                                  <Paragraph>
                                    {getVaccineName(vaccineItem?.uuid)}
                                  </Paragraph>
                                </BulletsView>
                              </View>
                            );
                          }
                        }
                      )}
                    </HealthDesc>
                  ) : null}
                </ToolsHeadingView>
              </FDirRowStart>

              <FDirRowStart>
                <ToolsIconView>
                  <Icon name="ic_growth" size={20} color="#000" />
                </ToolsIconView>

                <ToolsHeadingView>
                  <ShiftFromTop5>
                    {item?.growthMeasures?.weight &&
                    item?.growthMeasures?.measurementPlace == 0 ? (
                      <Heading4Regular>
                        {t("hcMeasureText", {
                          weight: convertDigits(item?.growthMeasures.weight || "0"),
                          height: convertDigits(item?.growthMeasures.height || "0"),
                        })}
                      </Heading4Regular>
                    ) : (
                      <Heading4Regular>{t("hcNoMeasureTxt")}</Heading4Regular>
                    )}
                  </ShiftFromTop5>
                </ToolsHeadingView>
              </FDirRowStart>

              {item?.growthMeasures?.doctorComment ? (
                <ShiftFromTop15>
                  <FDirRowStart>
                    <ToolsIconView>
                      <Icon name="ic_doctor_chk_up" size={20} color="#000" />
                    </ToolsIconView>
                    <ToolsHeadingView>
                      <Heading4Regular>
                        {item?.growthMeasures?.doctorComment}
                      </Heading4Regular>
                    </ToolsHeadingView>
                  </FDirRowStart>
                </ShiftFromTop15>
              ) : null}
              {item?.pinned_article ? (
                <ShiftFromTop15>
                  <Pressable testID={`health-upcoming-${item.id}-article`}
                    onPress={(): any => gotoArticle(item?.pinned_article)}
                  >
                    <ButtonTextSmLineL as={UnderlinedText} numberOfLines={2}>
                      {t("hcArticleLink")}
                    </ButtonTextSmLineL>
                  </Pressable>
                </ShiftFromTop15>
              ) : null}
            </MainContainer>

            {currentPeriodId == item?.id ? (
              <MainContainer>
                {hcReminder ? (
                  <FDirRowStart>
                    <View style={styles.dirView}>
                      <ToolsIconView>
                        <IconViewBg>
                          <Icon name="ic_time" size={20} color="#FFF" />
                        </IconViewBg>
                      </ToolsIconView>
                      <ToolsHeadingView>
                        <Heading4Regular>{t("hcHasScheduled")}</Heading4Regular>
                        <Heading4>
                          {formatStringDate(hcReminder?.reminderDate)}
                          {","}
                          {formatStringTime(hcReminder?.reminderTime)}
                        </Heading4>
                      </ToolsHeadingView>
                    </View>
                    <View style={styles.pressableOuterView}>
                      <Pressable accessibilityLabel={accessibilityLabel(t, 'vcEditReminderHeading')} accessibilityRole="button" accessibilityState={{disabled: isFutureDate(activeChild?.birthDate)}} testID={`health-upcoming-${item.id}-edit-reminder`}
                        disabled={isFutureDate(activeChild?.birthDate)}
                        onPress={(): any => {
                          navigation.navigate("AddReminder", {
                            reminderType: "healthCheckup", // from remiderType
                            headerTitle: t("vcEditReminderHeading"),
                            buttonTitle: t("hcReminderAddBtn"),
                            titleTxt: t("hcReminderText"),
                            titleTxt2: t("hcDefinedReminderText"),
                            warningTxt: t("hcReminderDeleteWarning"),
                            headerColor: headerColor,
                            editReminderItem: hcReminder,
                          });
                        }}
                      >
                        <ToolsIconView1>
                          <ProfileEditIcon size={16} color="#000" />
                        </ToolsIconView1>
                      </Pressable>
                    </View>
                  </FDirRowStart>
                ) : isFutureDate(activeChild?.birthDate) ? null : (
                  <Pressable testID={`health-upcoming-${item.id}-add-reminder`}
                    disabled={isFutureDate(activeChild?.birthDate)}
                    onPress={(): any => {
                      navigation.navigate("AddReminder", {
                        reminderType: "healthCheckup", // from remiderType
                        headerTitle: t("vcReminderHeading"),
                        buttonTitle: t("hcReminderAddBtn"),
                        titleTxt: t("hcReminderText"),
                        titleTxt2: t("hcDefinedReminderText"),
                        warningTxt: t("hcReminderDeleteWarning"),
                        headerColor: headerColor,
                      });
                    }}
                  >
                    <ButtonTextMdLine as={UnderlinedText} numberOfLines={2}>
                      {t("hcReminderbtn")}
                    </ButtonTextMdLine>
                  </Pressable>
                )}
                {/* Set Reminder Link */}
              </MainContainer>
            ) : null}
            {item?.vaccination_opens <= childAgeIndays &&
            item?.vaccination_ends > childAgeIndays ? (
              item?.growthMeasures?.uuid ? (
                <ShiftFromTopBottom10>
                  <Pressable accessibilityLabel={accessibilityLabel(t, 'hcEditHeaderTitle')} accessibilityRole="button" testID={`health-upcoming-${item.id}-edit`}
                    onPress={(): any => {
                      console.log("pressable called");
                      navigation.navigate("AddChildHealthCheckup", {
                        headerTitle: t("hcEditHeaderTitle"),
                        vcPeriod: item,
                        editMeasurementDate: item?.growthMeasures?.dateToMilis,
                      })
                    }}
                  >
                    <ButtonTextMdLine as={UnderlinedText} numberOfLines={2}>
                      {t("hcEditBtn")}
                    </ButtonTextMdLine>
                  </Pressable>
                </ShiftFromTopBottom10>
              ) : (
                <ButtonContainerAuto>
                  <ButtonHealth testID={`health-upcoming-${item.id}-add`}
                    disabled={isFutureDate(activeChild?.birthDate)}
                    onPress={(): any =>
                      navigation.navigate("AddChildHealthCheckup", {
                        headerTitle: t("hcNewHeaderTitle"),
                        vcPeriod: item,
                      })
                    }
                  >
                    <ButtonText numberOfLines={2}>{t("hcNewBtn")}</ButtonText>
                  </ButtonHealth>
                </ButtonContainerAuto>
              )
            ) : null}
          </>
        ) : null}
      </ToolsListOuter>
    </>
  );
};
export default UpcomingHealthCheckup;
