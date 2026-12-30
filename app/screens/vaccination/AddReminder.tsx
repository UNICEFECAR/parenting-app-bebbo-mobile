import {markReminderRepairRequired, markReminderDeletionRequired, completeReminderDeletions} from '../../services/reminderRepair';
import {manualReminderId} from '../../services/manualReminderId';
import {accessibilityLabel} from '../../components/shared/accessibilityLabels';
import {useNavigationBackHandler} from "../../customHooks/useNavigationBackHandler";
import {
  HEALTH_CHECKUP_REMINDER_SET,
  VACCINE_REMINDER_SET,
} from "@assets/data/firebaseEvents";
import { appConfig } from "../../instances";
import FocusAwareStatusBar from "@components/FocusAwareStatusBar";
import {
  ButtonColTwo,
  ButtonContainerTwo,
  ButtonSecondary,
  ButtonSecondaryTint,
  ButtonTertiary,
  ButtonText,
} from "@components/shared/ButtonGlobal";
import {
  HeaderActionView,
  HeaderIconPress,
  HeaderIconView,
  HeaderRowView,
  HeaderTitleView,
} from "@components/shared/HeaderContainerStyle";
import Icon, {IconML} from '@components/shared/Icon';
import ModalPopupContainer, {
  ModalPopupContent,
  PopupClose,
  PopupCloseContainer,
  PopupOverlay,
} from "@components/shared/ModalPopupStyle";
import { RootStackParamList } from "@navigation/types";
import { StackNavigationProp } from "@react-navigation/stack";
import {
  Heading2,
  Heading3Center,
  Heading4Regular,
  ShiftFromBottom10,
  ShiftFromBottom20,
  ShiftFromTop20,
  ShiftFromTop30,
  ShiftFromTopBottom10,
} from "@styles/typography";
import { DateTime } from "luxon";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { ScrollView } from "react-native-gesture-handler";
import { v4 as uuid } from "uuid";
import { useAppDispatch, useAppSelector } from "../../../App";
import { userRealmCommon } from "../../database/dbquery/userRealmCommon";
import {
  ChildEntity,
  ChildEntitySchema,
} from "../../database/schema/ChildDataSchema";
import { setActiveChildData } from "../../redux/reducers/childSlice";
import { removeReminderNotifications } from "../../redux/reducers/notificationSlice";
import { setInfoModalOpened } from "../../redux/reducers/utilsSlice";
import LocalNotifications from "../../services/LocalNotifications";
import {
  formatStringDate,
  formatStringTime,
  getDatePickerLocale,
} from "../../services/Utils";
import * as RNLocalize from "react-native-localize";
import useNetInfoHook from "../../customHooks/useNetInfoHook";
import { logEvent } from "../../services/EventSyncService";
import { selectActiveChild } from "../../services/selectors";
import DatePickerField from "./DatePickerField";
import TimePickerField from "./TimePickerField";
// import { fiveYearFromNow } from '@assets/translations/appOfflineData/apiConstants';

type ChildSetupNavigationProp = StackNavigationProp<RootStackParamList>;

type Props = {
  navigation: ChildSetupNavigationProp;
  route: any;
};
const styles = StyleSheet.create({
  containerView: {
    flex: 1,
  },
  headerActionStyle: {
    padding: 0,
  },
  headerRowHeight: {
    maxHeight: 50,
  },
  pressableStyle: {
    paddingLeft: 10,
    paddingRight: 10,
  },
  scrollViewStyle: {
    flex: 7,
    padding: 15,
  },
});
const AddReminder = ({ route, navigation }: Props): any => {
  const netInfo = useNetInfoHook();
  const { t } = useTranslation();

  const {
    headerTitle,
    buttonTitle,
    titleTxt,
    titleTxt2,
    warningTxt,
    headerColor,
    reminderType,
    editReminderItem,
  } = route.params;

  const dispatch = useAppDispatch();

  const activeChild = useAppSelector(selectActiveChild);

  const vchcEnabledFlag = useAppSelector(
    (state: any) => state.notificationData.vchcEnabled
  );

  const locale = useAppSelector((state: any) =>
    getDatePickerLocale(state.selectedCountry?.languageCode)
  );

  const timeZone = RNLocalize.getTimeZone();

  /**
   * ------------------------------------------------------------------------
   * Helpers
   * ------------------------------------------------------------------------
   */

  const toDateTime = (
    value: number | Date | DateTime | null | undefined
  ): DateTime | null => {
    if (value == null) return null;
    const dateTime = DateTime.isDateTime(value) ? value :
      typeof value === "number" ? DateTime.fromMillis(value) : DateTime.fromJSDate(value);
    return dateTime.isValid ? dateTime.setZone(timeZone) : null;
  };
  /**
   * ------------------------------------------------------------------------
   * Appointment
   * ------------------------------------------------------------------------
   */
  const now = DateTime.local();
  const defaultAppointment = now.plus({ minutes: 30 });
  const defaultReminder = now.plus({ minutes: 1 });

  const [measureDate, setmeasureDate] =
    useState<DateTime>(
      editReminderItem
        ? toDateTime(editReminderItem.reminderDate)!
        : defaultAppointment
    );

  const [measureTime, setmeasureTime] =
    useState<DateTime>(
      editReminderItem
        ? toDateTime(editReminderItem.reminderTime)!
        : defaultAppointment
    );

  /**
   * ------------------------------------------------------------------------
   * Reminder
   * ------------------------------------------------------------------------
   */

  const [measureDateDefined, setmeasureDateDefined] =
    useState<DateTime>(
      editReminderItem
        ? toDateTime(editReminderItem.reminderDateDefined)!
        : defaultReminder
    );

  const [measureTimeDefined, setmeasureTimeDefined] =
    useState<DateTime>(
      editReminderItem
        ? toDateTime(editReminderItem.reminderTimeDefined)!
        : defaultReminder
    );

  /**
   * ------------------------------------------------------------------------
   * Picker State
   * ------------------------------------------------------------------------
   */

  const [showmeasure, setmeasureShow] = useState(false);
  const [showmeasureDefined, setmeasureShowDefined] = useState(false);

  const [showmeasureTime, setmeasureShowTime] = useState(false);
  const [showmeasureTimeDefined, setmeasureShowTimeDefined] =
    useState(false);

  const [isMeasureDatePickerVisible, setMeasureDatePickerVisibility] =
    useState(false);

  const [
    isMeasureDatePickerVisibleDefined,
    setMeasureDatePickerVisibilityDefined,
  ] = useState(false);

  const [isMeasureTimePickerVisible, setMeasureTimePickerVisibility] =
    useState(false);

  const [
    isMeasureTimePickerVisibleDefined,
    setMeasureTimePickerVisibilityDefined,
  ] = useState(false);

  /**
   * ------------------------------------------------------------------------
   * Misc State
   * ------------------------------------------------------------------------
   */

  const [clicked, setClicked] = useState(false);
  const saveInProgress = React.useRef(false);
  const [modalVisible, setModalVisible] = useState(false);

  const [_dateTouched, setDateTouched] = useState(false);
  const [_timeTouched, setTimeTouched] = useState(false);

  const [_dateTouchedDefined, setDateTouchedDefined] =
    useState(false);

  const [_timeTouchedDefined, setTimeTouchedDefined] =
    useState(false);

  const [minmeasureTime, setminmeasureTime] = useState<Date>(
    editReminderItem
      ? new Date(editReminderItem.reminderDate)
      : new Date()
  );

  const [_minmeasureTimeDefined, setminmeasureTimeDefined] =
    useState<Date>(
      editReminderItem
        ? new Date(editReminderItem.reminderDateDefined)
        : new Date()
    );

  /**
   * ------------------------------------------------------------------------
   * Appointment Date
   * ------------------------------------------------------------------------
   */

  const onmeasureChange = (
    _event: any,
    selectedDate?: Date
  ) => {
    setmeasureShow(false);

    if (!selectedDate) {
      return;
    }

    const selected = DateTime.fromJSDate(selectedDate).setZone(timeZone);
    if (!selected.isValid) return;
    const clock = measureTime?.isValid ? measureTime : selected.startOf("day");

    if (!measureDate || !selected.hasSame(measureDate, "day")) {
      setmeasureDate(
        selected.set({
          hour: clock.hour,
          minute: clock.minute,
          second: clock.second,
          millisecond: 0,
        })
      );
      setDateTouched(true);

      setminmeasureTime(selected.hasSame(DateTime.local(), "day") ? new Date() : selected.startOf("day").toJSDate());
    }
  };

  /**
   * ------------------------------------------------------------------------
   * Reminder Date
   * ------------------------------------------------------------------------
   */

  const onmeasureChangeDefined = (
    _event: any,
    selectedDate?: Date
  ) => {
    setmeasureShowDefined(false);

    if (!selectedDate) {
      return;
    }

    const selected = DateTime.fromJSDate(selectedDate).setZone(timeZone);
    if (!selected.isValid) return;
    const clock = measureTimeDefined?.isValid ? measureTimeDefined : selected.startOf("day");

    if (
      !measureDateDefined ||
      !selected.hasSame(measureDateDefined, "day")
    ) {
      // setmeasureDateDefined(selected);
      setmeasureDateDefined(
        selected.set({
          hour: clock.hour,
          minute: clock.minute,
          second: clock.second,
          millisecond: 0,
        })
      );
      setDateTouchedDefined(true);

      setminmeasureTimeDefined(selected.hasSame(DateTime.local(), "day") ? new Date() : selected.startOf("day").toJSDate());
    }
  };

  /**
   * ------------------------------------------------------------------------
   * Appointment Time
   * ------------------------------------------------------------------------
   */

  const onmeasureTimeChange = (
    _event: any,
    selectedTime?: Date
  ) => {
    setmeasureShowTime(false);

    if (!selectedTime) return;

    setmeasureTime(
      DateTime.fromJSDate(selectedTime).setZone(timeZone)
    );

    setTimeTouched(true);
  };

  /**
   * ------------------------------------------------------------------------
   * Reminder Time
   * ------------------------------------------------------------------------
   */

  const onmeasureTimeChangeDefined = (
    _event: any,
    selectedTime?: Date
  ) => {
    setmeasureShowTimeDefined(false);

    if (!selectedTime) return;

    setmeasureTimeDefined(
      DateTime.fromJSDate(selectedTime).setZone(timeZone)
    );

    setTimeTouchedDefined(true);
  };

  /**
   * ------------------------------------------------------------------------
   * Picker Helpers
   * ------------------------------------------------------------------------
   */

  const showmeasureDatepicker = () => {
    setmeasureShow(true);

    if (Platform.OS === "ios") {
      setMeasureDatePickerVisibility(true);
    }
  };

  const showmeasureDatepickerDefined = () => {
    setmeasureShowDefined(true);

    if (Platform.OS === "ios") {
      setMeasureDatePickerVisibilityDefined(true);
    }
  };

  const handleMeasureDateConfirm = (date: Date) => {
    onmeasureChange(null, date);
    setMeasureDatePickerVisibility(false);
  };

  const handleMeasureDateConfirmDefined = (date: Date) => {
    onmeasureChangeDefined(null, date);
    setMeasureDatePickerVisibilityDefined(false);
  };

  const showmeasureTimepicker = () => {
    setmeasureShowTime(true);

    if (Platform.OS === "ios") {
      setMeasureTimePickerVisibility(true);
    }
  };

  const showmeasureTimepickerDefined = () => {
    setmeasureShowTimeDefined(true);

    if (Platform.OS === "ios") {
      setMeasureTimePickerVisibilityDefined(true);
    }
  };

  const handleMeasureTimeConfirm = (time: Date) => {
    onmeasureTimeChange(null, time);
    setMeasureTimePickerVisibility(false);
  };

  const handleMeasureTimeConfirmDefined = (time: Date) => {
    onmeasureTimeChangeDefined(null, time);
    setMeasureTimePickerVisibilityDefined(false);
  };

  /**
   * ------------------------------------------------------------------------
   * Form
   * ------------------------------------------------------------------------
   */

  const isFormDisabled = () =>
    !(
      measureDate &&
      measureTime &&
      measureDateDefined &&
      measureTimeDefined &&
      !clicked
    );
  const getReminderNotificationDateTime = (
    reminderDate: number,
    reminderTime: number
  ): DateTime => {
    const date = DateTime.fromMillis(reminderDate);
    const time = DateTime.fromMillis(reminderTime);
    if (!date.isValid || !time.isValid) return !date.isValid ? date : time;

    return date.set({
      hour: time.hour,
      minute: time.minute,
      second: time.second,
      millisecond: 0,
    });
  };
  const deleteReminder = async (): Promise<boolean> => {
    if (!editReminderItem?.uuid) return false;

    try {
    await markReminderDeletionRequired(activeChild.uuid, editReminderItem.uuid);
    const result = await userRealmCommon.deleteChildReminders<ChildEntity>(
      ChildEntitySchema,
      editReminderItem,
      `uuid ="${activeChild.uuid}"`,
      () => completeReminderDeletions([{childUuid: activeChild.uuid, reminderUuid: editReminderItem.uuid}])
    );

    if (!result) throw new Error("Reminder deletion failed");

    if (editReminderItem) {
      const previousReminder =
        getReminderNotificationDateTime(
          editReminderItem.reminderDateDefined,
          editReminderItem.reminderTimeDefined
        );

      LocalNotifications.cancelReminderLocalNotification(
        manualReminderId(activeChild.uuid, editReminderItem.uuid), activeChild.uuid, previousReminder.isValid ? previousReminder.toMillis() : undefined
      );
    }

    activeChild.reminders = result;
    dispatch(removeReminderNotifications({
      childUuid: activeChild.uuid,
      reminderUuid: editReminderItem.uuid,
    }));

    dispatch(
      setInfoModalOpened({
        key: "generateNotifications",
        value: true,
      })
    );

    dispatch(setActiveChildData(activeChild));
    return true;
    } catch {
      Alert.alert("", t("generalError"));
      return false;
    }
  };
  const saveReminder = async (): Promise<void> => {
    if (saveInProgress.current) return;
    if (
      !measureDate ||
      !measureTime ||
      !measureDateDefined ||
      !measureTimeDefined
    ) {
      return;
    }

    setClicked(true);

    const appointmentDateTime = measureDate.set({
      hour: measureTime.hour,
      minute: measureTime.minute,
      second: measureTime.second,
      millisecond: 0,
    });

    const reminderDateTime = measureDateDefined.set({
      hour: measureTimeDefined.hour,
      minute: measureTimeDefined.minute,
      second: measureTimeDefined.second,
      millisecond: 0,
    });

    const now = DateTime.now();

    if (appointmentDateTime <= now) {
      setClicked(false);
      Alert.alert("", t("reminderalertText"));
      return;
    }

    if (
      reminderDateTime <= now ||
      reminderDateTime >= appointmentDateTime
    ) {
      setClicked(false);
      Alert.alert("", t("reminderalertTextDefined"));
      return;
    }

    const reminderValues = {
      uuid: editReminderItem ? editReminderItem.uuid : uuid(),

      reminderType,

      reminderDate: measureDate.toMillis(),

      reminderTime: measureTime.toMillis(),

      reminderDateDefined: measureDateDefined.toMillis(),

      reminderTimeDefined: measureTimeDefined.toMillis(),
    };

    saveInProgress.current = true;
    let saved = false;
    try {
      await markReminderRepairRequired();
      const result =
        await userRealmCommon.updateChildReminders<ChildEntity>(
          ChildEntitySchema,
          reminderValues,
          `uuid ="${activeChild.uuid}"`
        );

      if (!result?.length) throw new Error("Reminder save failed");

      activeChild.reminders = result;

      const reminderDateTimeText =
        `${formatStringDate(measureDate)},${formatStringTime(
          measureTime.toMillis()
        )}`;

      const message =
        reminderType === "vaccine"
          ? t("vcrNoti2", {
            reminderDateTime: reminderDateTimeText,
          })
          : t("hcrNoti2", {
            reminderDateTime: reminderDateTimeText,
          });

      if (editReminderItem) {
        const previousReminder =
          getReminderNotificationDateTime(
            editReminderItem.reminderDateDefined,
            editReminderItem.reminderTimeDefined
          );

        LocalNotifications.cancelReminderLocalNotification(
          manualReminderId(activeChild.uuid, editReminderItem.uuid), activeChild.uuid, previousReminder.isValid ? previousReminder.toMillis() : undefined
        );
      }

      if (vchcEnabledFlag) {
        LocalNotifications.schduleNotification(
          reminderDateTime.toJSDate(),
          t("remindersAlertTitle"),
          message,
          manualReminderId(activeChild.uuid, reminderValues.uuid),
          reminderType === "vaccine" ? "vcr" : "hcr",
          activeChild.uuid
        );
      }

      dispatch(setActiveChildData(activeChild));

      dispatch(
        setInfoModalOpened({
          key: "generateNotifications",
          value: true,
        })
      );

      saved = true;
      navigation.goBack();

      logEvent(
        {
          name:
            reminderType === "vaccine"
              ? VACCINE_REMINDER_SET
              : HEALTH_CHECKUP_REMINDER_SET,
        },
        netInfo.isConnected
      );
    } catch {
      Alert.alert("", t("generalError"));
    } finally {
      if (!saved) {
        saveInProgress.current = false;
        setClicked(false);
      }
    }
  };
  const onBackPress = (): any => {
    navigation.goBack();
    return true;
  };
  useNavigationBackHandler(navigation, onBackPress);
  const todayStart = React.useMemo(
    () => DateTime.local().startOf("day").toJSDate(),
    []
  );
  return (
    <View
      style={[
        styles.containerView,
        {
          backgroundColor: headerColor,
        },
      ]}
    >
      <FocusAwareStatusBar
        animated
        backgroundColor={headerColor}
      />

      {/* Header */}

      <HeaderRowView
        style={[
          styles.headerRowHeight,
          {
            backgroundColor: headerColor,
          },
        ]}
      >
        <HeaderIconView>
          <HeaderIconPress accessibilityLabel={accessibilityLabel(t, 'a11yBack')} accessibilityRole="button" testID="reminder-back" onPress={navigation.goBack}>
            <IconML
              name="ic_back"
              color="#000"
              size={15}
            />
          </HeaderIconPress>
        </HeaderIconView>

        <HeaderTitleView>
          <Heading2 numberOfLines={1}>
            {headerTitle}
          </Heading2>
        </HeaderTitleView>

        {editReminderItem && (
          <HeaderActionView
            style={styles.headerActionStyle}
          >
            <Pressable accessibilityLabel={accessibilityLabel(t, 'a11yDeleteReminder')} accessibilityRole="button" testID="reminder-delete-open"
              style={styles.pressableStyle}
              onPress={() => setModalVisible(true)}
            >
              <Icon
                name="ic_trash"
                size={20}
                color="#000"
              />
            </Pressable>
          </HeaderActionView>
        )}
      </HeaderRowView>

      <ScrollView style={styles.scrollViewStyle}>
        {/* Appointment */}

        <ShiftFromBottom10>
          <Heading4Regular>{titleTxt}</Heading4Regular>
        </ShiftFromBottom10>

        <DatePickerField testID="reminder-date"
          value={measureDate}
          placeholder={t("vcReminderDate")}
          locale={locale}
          minimumDate={todayStart}
          maximumDate={appConfig.fiveYearFromNow}
          showPicker={showmeasure}
          iosVisible={isMeasureDatePickerVisible}
          onPress={showmeasureDatepicker}
          onAndroidChange={onmeasureChange}
          onIOSConfirm={handleMeasureDateConfirm}
          onIOSCancel={() =>
            setMeasureDatePickerVisibility(false)
          }
        />

        <ShiftFromTop20>
          <TimePickerField testID="reminder-time"
            value={measureTime}
            placeholder={t("vcReminderTime")}
            locale={locale}
            minimumDate={minmeasureTime}
            showPicker={showmeasureTime}
            iosVisible={isMeasureTimePickerVisible}
            onPress={showmeasureTimepicker}
            onAndroidChange={onmeasureTimeChange}
            onIOSConfirm={handleMeasureTimeConfirm}
            onIOSCancel={() =>
              setMeasureTimePickerVisibility(false)
            }
          />
        </ShiftFromTop20>

        <ShiftFromBottom20 />

        {/* Reminder */}

        <ShiftFromBottom10>
          <Heading4Regular>
            {titleTxt2}
          </Heading4Regular>
        </ShiftFromBottom10>

        <DatePickerField testID="reminder-followup-date"
          value={measureDateDefined}
          placeholder={t("vcReminderDate")}
          locale={locale}
          minimumDate={todayStart}
          maximumDate={
            measureDate
              ? measureDate.toJSDate()
              : appConfig.fiveYearFromNow
          }
          showPicker={showmeasureDefined}
          iosVisible={
            isMeasureDatePickerVisibleDefined
          }
          onPress={showmeasureDatepickerDefined}
          onAndroidChange={onmeasureChangeDefined}
          onIOSConfirm={
            handleMeasureDateConfirmDefined
          }
          onIOSCancel={() =>
            setMeasureDatePickerVisibilityDefined(
              false
            )
          }
        />

        <ShiftFromTop20>
          <TimePickerField testID="reminder-followup-time"
            value={measureTimeDefined}
            placeholder={t("vcReminderTime")}
            locale={locale}
            minimumDate={
              measureDateDefined &&
                measureDateDefined.toISODate() === DateTime.local().toISODate()
                ? new Date()
                : measureDateDefined
                  ? measureDateDefined.startOf("day").toJSDate()
                  : undefined
            }
            maximumDate={
              measureDate && measureTime
                ? measureDate
                  .set({
                    hour: measureTime.hour,
                    minute: measureTime.minute,
                    second: measureTime.second,
                    millisecond: 0,
                  })
                  .toJSDate()
                : undefined
            }
            showPicker={showmeasureTimeDefined}
            iosVisible={
              isMeasureTimePickerVisibleDefined
            }
            onPress={showmeasureTimepickerDefined}
            onAndroidChange={
              onmeasureTimeChangeDefined
            }
            onIOSConfirm={
              handleMeasureTimeConfirmDefined
            }
            onIOSCancel={() =>
              setMeasureTimePickerVisibilityDefined(
                false
              )
            }
          />
        </ShiftFromTop20>

        <ShiftFromTop30>
          <ButtonTertiary testID="reminder-save"
            disabled={isFormDisabled()}
            onPress={saveReminder}
          >
            <ButtonText numberOfLines={2}>
              {buttonTitle}
            </ButtonText>
          </ButtonTertiary>
        </ShiftFromTop30>

        <Modal
          transparent
          animationType="none"
          visible={modalVisible}
          onRequestClose={() =>
            setModalVisible(false)
          }
          onDismiss={() =>
            setModalVisible(false)
          }
        >
          <PopupOverlay>
            <ModalPopupContainer>
              <PopupCloseContainer>
                <PopupClose accessibilityLabel={accessibilityLabel(t, 'close')} accessibilityRole="button" testID="reminder-delete-close"
                  onPress={() =>
                    setModalVisible(false)
                  }
                >
                  <Icon
                    name="ic_close"
                    size={16}
                    color="#000"
                  />
                </PopupClose>
              </PopupCloseContainer>

              <ShiftFromTopBottom10>
                <ModalPopupContent>
                  <Heading3Center>
                    {warningTxt}
                  </Heading3Center>
                </ModalPopupContent>
              </ShiftFromTopBottom10>

              <ButtonContainerTwo>
                <ButtonColTwo>
                  <ButtonSecondaryTint testID="reminder-delete-cancel"
                    onPress={() =>
                      setModalVisible(false)
                    }
                  >
                    <ButtonText numberOfLines={2}>
                      {t("growthDeleteOption1")}
                    </ButtonText>
                  </ButtonSecondaryTint>
                </ButtonColTwo>

                <ButtonColTwo>
                  <ButtonSecondary testID="reminder-delete-confirm"
                    onPress={async () => {
                      setModalVisible(false);
                      if (await deleteReminder()) navigation.goBack();
                    }}
                  >
                    <ButtonText numberOfLines={2}>
                      {t("growthDeleteOption2")}
                    </ButtonText>
                  </ButtonSecondary>
                </ButtonColTwo>
              </ButtonContainerTwo>
            </ModalPopupContainer>
          </PopupOverlay>
        </Modal>
      </ScrollView>
    </View>
  );
};

export default AddReminder;
