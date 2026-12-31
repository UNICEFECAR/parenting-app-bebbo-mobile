import {markAutomaticRepairRequired} from './reminderRepair';
import {manualReminderId} from './manualReminderId';
import {PROFILE_CREATED, PROFILE_UPDATED} from '../assets/data/firebaseEvents';
import i18n from 'i18next';
import { returnToScreen } from "../navigation/returnToScreen";
import { CHILD_ADDED_FROM_MANAGE_PROFILE, EXPECTED_CHILD_ENTERED, ONBOARDING_SKIPPED } from '@assets/data/firebaseEvents';
import { appConfig } from '../instances';
import getAllDataToStore from '@assets/translations/appOfflineData/getDataToStore';
import { DateTime } from 'luxon';
import { Alert, Platform } from 'react-native';
import { v4 as uuidv4 } from 'uuid';
import {store} from '../../App';
import { ToastAndroidLocal } from '../android/sharedAndroid.android';
import { dataRealmCommon } from '../database/dbquery/dataRealmCommon';
import { userRealmCommon } from '../database/dbquery/userRealmCommon';
import { ChildEntity, ChildEntitySchema } from '../database/schema/ChildDataSchema';
import { ConfigSettingsEntity, ConfigSettingsSchema } from '../database/schema/ConfigSettingsSchema';
import { setActiveChildData, setAllChildData } from '../redux/reducers/childSlice';
import { removeChildNotificationData, setAllLocalNotificationGenerateType, setAllNotificationData } from '../redux/reducers/notificationSlice';
import { setInfoModalOpened } from '../redux/reducers/utilsSlice';
import { getVariableData } from '../redux/reducers/variableSlice';
import LocalNotifications from './LocalNotifications';
import { logEvent } from './EventSyncService';
import {isPregnancy} from "../services/Utils"
import { setUserProperties } from './firebaseAnalytics';
import {deleteProfileRecord} from './profileDeletion';
export const apiJsonDataGet = (parentGender: any, isDatetimeReq?: any, dateTimeObj?: any): any => {
  const postData = {
    childGender: 'all',
    childAge: "all", //childAge != "" && childAge != undefined && childAge != null ? childAge : "all"
    parentGender: parentGender != "" && parentGender != undefined && parentGender != null ? parentGender : "all",
    category: "all" //articleCategory != undefined && articleCategory != null ? articleCategory : "all"
  }
  return [
    {
      apiEndpoint: appConfig.apiConfig.articles,
      method: 'get',
      postdata: isDatetimeReq == true && dateTimeObj.articlesDatetime != '' ? { ...postData, datetime: dateTimeObj.articlesDatetime } : { ...postData },
      saveinDB: true,
    }
  ];
}
export const getNewChild = async (uuidGet: string, autoChild?: string, isExpected?: any, plannedTermDate?: any, isPremature?: string, birthDate?: any, name?: string, photoUri?: string, gender?: any, createdAt?: any): Promise<ChildEntity> => {
  return {
    uuid: uuidGet ? uuidGet : uuidv4(),
    childName: (name != "" && name != null && name != undefined) ? name.trim() : '',
    photoUri: photoUri ? photoUri : '',
    plannedTermDate: plannedTermDate ? plannedTermDate : null,
    birthDate: birthDate,
    isPremature: (isPremature != '' && isPremature != null && isPremature != undefined) ? isPremature : "false",
    gender: gender ? gender : 0,
    createdAt: createdAt ? createdAt : new Date(),
    updatedAt: new Date(),
    measurementPlace: "doctor",
    isMigrated: false,
    isExpected: (isExpected != '' && isExpected != null && isExpected != undefined) ? isExpected : "false",
    autoChild: (autoChild != '' && autoChild != null && autoChild != undefined) ? autoChild : "false"
  };

}
export const getCurrentChildAgeInDays = (birthDayMillis: number): any => {
  const childBirthDay = birthDayMillis;
  let timeNow: any = DateTime.local().toMillis();
  timeNow = DateTime.fromMillis(timeNow);
  let days = 0;
  if (childBirthDay) {
    const date = DateTime.fromMillis(childBirthDay);
    const convertInDays = timeNow.diff(date, "days").toObject().days;
    if (convertInDays !== undefined && (isPregnancy() || convertInDays > 0)) {
      days = Math.round(convertInDays);
    }
    else {
      days = 0;
    }
  }
  return days;
};
export const between = (x: any, min: any, max: any): any => {
  return x >= min && x <= max;
}
export const checkBetween = async (param: any, users: any, childAge: any): Promise<any> => {
  let ageData: any = [];
  const isPreg = isPregnancy() ? 2 : 1;
  const sortedChildAge = (childAge as any[]).map((item: any) => ({...item})).sort((a, b) =>
    a.name === "Pregnancy" ? 1 : b.name === "Pregnancy" ? -1 : 0
  );
  
  // const isPreg = 1;
  await Promise.all(users.map(async (itemset: any) => {
    if (sortedChildAge.length > 0) {
      if (itemset > sortedChildAge[sortedChildAge.length - isPreg].days_to) {
        if (param == 0) {
          ageData.push(sortedChildAge[sortedChildAge.length - isPreg].id);
        }
        else {
          ageData.push(sortedChildAge[sortedChildAge.length - isPreg]);
        }
      }
      else {
        const result = await Promise.all(sortedChildAge.map((item: any) => {
          if (between(itemset, parseInt(item["days_from"]), parseInt(item["days_to"]))) {
            if (item.id != "446") {
              if(itemset < 0 && isPregnancy()){
                const childTaxonomy = sortedChildAge.find(i=> i.id == appConfig.pregnancyId)
                ageData.push(childTaxonomy || sortedChildAge[0]);
              } else if (param == 0) {
                if (item.age_bracket.length > 0) {
                  item.age_bracket.map((ages: any) => {
                    ageData.push(ages);
                  })
                }
              }
              else {
                  
                 ageData.push(item);
              }
              ageData = [...new Set(ageData)];
            }
          }
          return ageData;
        }));
        return result;
      }
    }

  }));
  return ageData;
}
export const getTaxonomyData = async (param: any, birthDate: any, childAge: any, plannedTermDate: any, isPremature: any): Promise<any> => {
  if (birthDate != null && birthDate != undefined && birthDate != "") {
    const ageLimit = [];
    ageLimit.push(getCurrentChildAgeInDays(DateTime.fromJSDate(new Date(birthDate)).toMillis()));
    const prematureageLimit = [];
    if (isPremature == "true" && plannedTermDate != null && plannedTermDate != undefined && plannedTermDate != "") {
      prematureageLimit.push(getCurrentChildAgeInDays(DateTime.fromJSDate(new Date(plannedTermDate)).toMillis()));
    }
    const taxonomyData = await checkBetween(param, ageLimit, childAge);
    let prematureTaxonomyData: any = [];
    if (prematureageLimit && prematureageLimit.length > 0) {
      prematureTaxonomyData = await checkBetween(param, prematureageLimit, childAge);
    }
    if (taxonomyData?.length > 0) {
      try {
        if (prematureTaxonomyData && prematureTaxonomyData.length > 0) {
          taxonomyData[0].prematureTaxonomyId = prematureTaxonomyData[0]?.id || null;
        }
        else {
          taxonomyData[0].prematureTaxonomyId = null;
        }
        return taxonomyData[0];
      }
      catch(err){
        console.log(taxonomyData,"getAllChildren catch1",err,childAge)
      }
    }
    else {
      return [];
    }
  }
}
export const setActiveChild = async (languageCode: any, uuid: any, dispatch: any, childAge: any, activeset?: any, _boyChildGender?: any): Promise<any> => {

  const userParentalRole = await dataRealmCommon.getFilteredData<ConfigSettingsEntity>(ConfigSettingsSchema, "key='userParentalRole'");
  let userRelationToParent = await dataRealmCommon.getFilteredData<ConfigSettingsEntity>(ConfigSettingsSchema, "key='userRelationToParent'");
  userRelationToParent = userRelationToParent.length > 0 ? userRelationToParent[0].value : ''
  if (uuid != "" && uuid != null && uuid != undefined) {
    await dataRealmCommon.updateSettings<ConfigSettingsEntity>(ConfigSettingsSchema, "currentActiveChildId", uuid);
    let child = await userRealmCommon.getFilteredData<ChildEntity>(ChildEntitySchema, `uuid == '${uuid}'`);
    if (child?.length > 0) {
      child = child.map((item: any) => item)[0];
      if (child?.birthDate != null && child.birthDate != undefined && child.birthDate != "") {
        const ageLimit = [];
        ageLimit.push(getCurrentChildAgeInDays(DateTime.fromJSDate(new Date(child.birthDate)).toMillis()));
        const prematureageLimit = [];
        if (child.isPremature == "true" && child.plannedTermDate != null && child.plannedTermDate != undefined && child.plannedTermDate != "") {
          prematureageLimit.push(getCurrentChildAgeInDays(DateTime.fromJSDate(new Date(child.plannedTermDate)).toMillis()));
        }
        const taxonomyData = await checkBetween(1, ageLimit, childAge);
        let prematureTaxonomyData: any = [];
        if (prematureageLimit && prematureageLimit.length > 0) {
          prematureTaxonomyData = await checkBetween(1, prematureageLimit, childAge);
        }
        if (taxonomyData?.length > 0) {
          if (prematureTaxonomyData && prematureTaxonomyData.length > 0) {
            taxonomyData[0].prematureTaxonomyId = prematureTaxonomyData[0].id;
          }
          else {
            taxonomyData[0].prematureTaxonomyId = null;
          }
          child.taxonomyData = taxonomyData[0];
        }
      }
      if (child && userParentalRole?.length > 0) {
        child.parent_gender = userParentalRole[0].value
      }
      await getAllDataToStore(languageCode,dispatch,"AddEditChild",child);
      dispatch(setActiveChildData(child));
      try {
        await setUserProperties({
          ageid: isFutureDateTime(child.birthDate) ? 'expected' : child.taxonomyData == null ? undefined : String(child.taxonomyData.id),
          is_premature: child.isPremature,
          child_gender: child.gender == appConfig.boyChildGender ? "Boy" : "Girl",
          relationship_with_child: userRelationToParent,
          parent_gender: child.parent_gender,
          auto_child: child.autoChild
        }) // relationship_with_child:monther/father
      } catch (error) {
        console.error('Error setting user properties:', error);
      }

    }
    else {
      let child = await userRealmCommon.getData<ChildEntity>(ChildEntitySchema);
      child = child.find((record: any, index: number) => index === 0);
      if (child?.birthDate != null && child.birthDate != undefined && child.birthDate != "") {
        const ageLimit = [];
        ageLimit.push(getCurrentChildAgeInDays(DateTime.fromJSDate(new Date(child.birthDate)).toMillis()));
        const prematureageLimit = [];
        if (child.isPremature == "true" && child.plannedTermDate != null && child.plannedTermDate != undefined && child.plannedTermDate != "") {
          prematureageLimit.push(getCurrentChildAgeInDays(DateTime.fromJSDate(new Date(child.plannedTermDate)).toMillis()));
        }
        const taxonomyData = await checkBetween(1, ageLimit, childAge);
        let prematureTaxonomyData: any = [];
        if (prematureageLimit && prematureageLimit.length > 0) {
          prematureTaxonomyData = await checkBetween(1, prematureageLimit, childAge);
        }
        if (taxonomyData?.length > 0) {
          if (prematureTaxonomyData && prematureTaxonomyData.length > 0) {
            taxonomyData[0].prematureTaxonomyId = prematureTaxonomyData[0].id;
          }
          else {
            taxonomyData[0].prematureTaxonomyId = null;
          }
          child.taxonomyData = taxonomyData[0];
        }
        //if notif.length>0 child.notifications.append
      }
      if (child && userParentalRole?.length > 0) {
        child.parent_gender = userParentalRole[0].value
      }
      if (child) {
        await getAllDataToStore(languageCode,dispatch,"AddEditChild",child);
        dispatch(setActiveChildData(child));
        await dataRealmCommon.getFilteredData<ConfigSettingsEntity>(ConfigSettingsSchema,"key='autoChild'");
        try {
          await setUserProperties({
            ageid: isFutureDateTime(child.birthDate) ? 'expected' : child.taxonomyData == null ? undefined : String(child.taxonomyData.id),
            is_premature: child.isPremature,
            child_gender: child.gender == appConfig.boyChildGender ? "Boy" : "Girl",
            relationship_with_child: userRelationToParent,
            parent_gender: child.parent_gender,
            auto_child: child.autoChild
          }) // relationship_with_child:monther/father
        } catch (error) {
          console.error('Error setting user properties:', error);
        }
      }
    }
  }
  else {
    let child = await userRealmCommon.getData<ChildEntity>(ChildEntitySchema);
    child = child.find((record: any, index: number) => index === 0);
    if (child?.birthDate != null && child.birthDate != undefined && child.birthDate != "") {
      await dataRealmCommon.updateSettings<ConfigSettingsEntity>(ConfigSettingsSchema, "currentActiveChildId", child.uuid);
      const ageLimit = [];
      ageLimit.push(getCurrentChildAgeInDays(DateTime.fromJSDate(new Date(child.birthDate)).toMillis()));
      const prematureageLimit = [];
      if (child.isPremature == "true" && child.plannedTermDate != null && child.plannedTermDate != undefined && child.plannedTermDate != "") {
        prematureageLimit.push(getCurrentChildAgeInDays(DateTime.fromJSDate(new Date(child.plannedTermDate)).toMillis()));
      }
      const taxonomyData = await checkBetween(1, ageLimit, childAge);
      let prematureTaxonomyData: any = [];
      if (prematureageLimit && prematureageLimit.length > 0) {
        prematureTaxonomyData = await checkBetween(1, prematureageLimit, childAge);
      }
      if (taxonomyData?.length > 0) {
        if (prematureTaxonomyData && prematureTaxonomyData.length > 0) {
          taxonomyData[0].prematureTaxonomyId = prematureTaxonomyData[0].id;
        }
        else {
          taxonomyData[0].prematureTaxonomyId = null;
        }
        child.taxonomyData = taxonomyData[0];
      }
    }
    if (child && userParentalRole?.length > 0) {
      child.parent_gender = userParentalRole[0].value
    }
    if (child) {
      await getAllDataToStore(languageCode,dispatch,"AddEditChild",child);
      await dataRealmCommon.getFilteredData<ConfigSettingsEntity>(ConfigSettingsSchema,"key='autoChild'");
      dispatch(setActiveChildData(child));
      try {
        await setUserProperties({
          ageid: isFutureDateTime(child.birthDate) ? 'expected' : child.taxonomyData == null ? undefined : String(child.taxonomyData.id),
          is_premature: child.isPremature,
          child_gender: child.gender == appConfig.boyChildGender ? "Boy" : "Girl",
          relationship_with_child: userRelationToParent,
          parent_gender: child.parent_gender,
          auto_child: child.autoChild
        }) // relationship_with_child:monther/father
      } catch (error) {
        console.error('Error setting user properties:', error);
      }
    }
  }
  const notiFlagObj = { key: 'generateNotifications', value: true };
  dispatch(setInfoModalOpened(notiFlagObj));
  if (activeset == true) {
    return "activeset";
  }
}

export const getAge = (childList: any, childAge: any): any => {
  if (childList.length > 0) {
    const promises = childList.map((item: any) => {
      if (item.birthDate != null && item.birthDate != undefined && item.birthDate != "") {
        return getCurrentChildAgeInDays(DateTime.fromJSDate(new Date(item.birthDate)).toMillis());
      }
    })
    return Promise.all(promises).then(async (results: any) => {
      const data = await checkBetween(0, results, childAge);
      return data;
    })
  }
}

export const getDiffinDays = (day1millis: number, day2millis: number): any => {
  let days = 0;
  if (day1millis && day2millis) {
    const date1 = DateTime.fromMillis(day1millis);
    const date2 = DateTime.fromMillis(day2millis);
    let convertInDays = date2.diff(date1, "days").toObject().days;
    if (convertInDays == undefined || convertInDays == null) {
      convertInDays = -1;
    }
    days = Math.round(convertInDays);
  }
  return days;
};

export const getCurrentChildAgeInYears = (birthDayMillis: number): any => {
  const childBirthDay = birthDayMillis;
  let timeNow: any = DateTime.local().toMillis();
  timeNow = DateTime.fromMillis(timeNow);
  let years = 0;
  if (childBirthDay) {
    const date = DateTime.fromMillis(childBirthDay);
    const convertInDays = timeNow.diff(date, "years").toObject().years;
    if (convertInDays !== undefined && convertInDays > 0) {
      years = convertInDays;
    }
    else {
      years = 0;
    }
  }
  return years;
};
export const isFutureDate = (date: Date): any => {
  return new Date(date).setHours(0, 0, 0, 0) > new Date().setHours(0, 0, 0, 0)
};
export const isFutureDateTime = (date: any): any => {
  return new Date(date) > new Date()
};

export {getCurrentChildAgeInMonths, getNotificationDateInString} from './ageLabels';
export const dateTimesAreSameDay = (dateTime1: any, dateTime2: any): any => {
  const month1 = dateTime1.getUTCMonth() + 1; //months from 1-12
  const day1 = dateTime1.getUTCDate();
  const year1 = dateTime1.getUTCFullYear();
  const month2 = dateTime2.getUTCMonth() + 1; //months from 1-12
  const day2 = dateTime2.getUTCDate();
  const year2 = dateTime2.getUTCFullYear();
  return month1 === month2 && year1 === year2 && day1 === day2;
}

export const addChild = async (languageCode: any, editScreen: boolean, param: number, data: any, dispatch: any, navigation: any, childAge: any, relationship?: any, userRelationToParent?: any, netInfo?: any, isDefaultChild?: boolean, isSibling?: boolean, parentName?: any): Promise<any> => {
  let oldBirthDate;
  let developmentChanged = false;
  console.log(editScreen, "..editScreen..", data[0].isExpected);
  if (editScreen) {
    let oldChild = await userRealmCommon.getFilteredData<ChildEntity>(ChildEntitySchema, `uuid == '${data[0].uuid}'`);
    console.log(oldChild, "..oldChild..");
    if (oldChild?.length > 0) {
      oldChild = oldChild.map((item: any) => item)[0];
      oldBirthDate = oldChild.birthDate;
      const day = (value: any): string | null => value ? DateTime.fromJSDate(new Date(value)).toISODate() : null;
      developmentChanged = String(oldChild.isPremature ?? 'false') !== String(data[0].isPremature ?? 'false') ||
        day(oldChild.plannedTermDate) !== day(data[0].plannedTermDate);
    }
    try {
      const birthChanged = !dateTimesAreSameDay(new Date(oldBirthDate), new Date(data[0].birthDate));
      await markAutomaticRepairRequired(data[0].uuid, birthChanged || developmentChanged, new Date(data[0].birthDate).toISOString(),
        developmentChanged && !birthChanged ? {developmentOnly: true, isPremature: String(data[0].isPremature ?? 'false'),
          plannedTermDate: data[0].plannedTermDate ? new Date(data[0].plannedTermDate).toISOString() : null} : undefined);
    } catch {
      Alert.alert('', i18n.t('generalError'));
      return;
    }
    const updated = await userRealmCommon.updateChild<ChildEntity>(ChildEntitySchema, data);
    if (!Array.isArray(updated) || !updated.length) {
      Alert.alert('', i18n.t('generalError'));
      return;
    }
    if (developmentChanged && dateTimesAreSameDay(new Date(oldBirthDate), new Date(data[0].birthDate))) {
      dispatch(setAllNotificationData(store.getState().notificationData.notifications.map((row: any) =>
        row.childuuid === data[0].uuid ? {...row, gwcdnotis: (row.gwcdnotis ?? []).filter((item: any) => item.type !== 'cd')} : row)));
    }
    // Publish the committed profile before returning to Manage Profile. Its
    // idle refresh must not be responsible for making a successful edit visible.
    await getAllChildren(dispatch, childAge, 0, false);
    logEvent({name: PROFILE_UPDATED, params: {source: 'manage_profile'}}, netInfo?.isConnected);
  }
  else {
    if (data[0].isExpected == true || data[0].isExpected == 'true') {
      void logEvent({name: EXPECTED_CHILD_ENTERED}, netInfo?.isConnected);
    }
    try {
      await markAutomaticRepairRequired(data[0].uuid);
      const createdChildren = await userRealmCommon.create<ChildEntity>(ChildEntitySchema, data);
      if (!Array.isArray(createdChildren) || !createdChildren.length) {
        Alert.alert('', i18n.t('generalError'));
        return;
      }
      logEvent({name: PROFILE_CREATED, params: {source: param === 2 ? 'manage_profile' : 'onboarding',
        profile_type: isDefaultChild ? 'placeholder' : 'caregiver_entered'}}, netInfo?.isConnected);
      if (
        Array.isArray(createdChildren) && createdChildren.length > 0 &&
        param === 2 &&
        data[0].isExpected !== true && data[0].isExpected !== 'true'
      ) {
        logEvent({ name: CHILD_ADDED_FROM_MANAGE_PROFILE }, netInfo?.isConnected)
          .catch((error: any) => {
            console.error('Error logging child creation event:', error);
          });
      }
    } catch  {
      Alert.alert('', i18n.t('generalError'));
      return;
    }

  }
  //new child add from 
  if (param == 0) {
    console.log('sssssss')
    if (isDefaultChild) {
      const eventData = { 'name': ONBOARDING_SKIPPED }
      logEvent(eventData, netInfo?.isConnected);
      navigation.navigate('ServiceProviderInfoSetup')
    } else {
      navigation.navigate('ChildSetupList');
    }
    await dataRealmCommon.updateSettings<ConfigSettingsEntity>(ConfigSettingsSchema, "userParentalRole", relationship);
    await dataRealmCommon.updateSettings<ConfigSettingsEntity>(ConfigSettingsSchema, "userRelationToParent", String(userRelationToParent));
    await dataRealmCommon.updateSettings<ConfigSettingsEntity>(ConfigSettingsSchema, "currentActiveChildId", data[0].uuid);
    await dataRealmCommon.updateSettings<ConfigSettingsEntity>(ConfigSettingsSchema, "userEnteredChildData", "true");
    await dataRealmCommon.updateSettings<ConfigSettingsEntity>(ConfigSettingsSchema, "userName", parentName);
    await setActiveChild(languageCode, data[0].uuid, dispatch, childAge, false);
    const localnotiFlagObj = { generateFlag: true, generateType: 'add', childuuid: 'all' };
    dispatch(setAllLocalNotificationGenerateType(localnotiFlagObj));
  }
  //child add from add sibling
  else if (param == 1) {
    let currentActiveChildId = await dataRealmCommon.getFilteredData<ConfigSettingsEntity>(ConfigSettingsSchema, "key='currentActiveChildId'");
    if (currentActiveChildId?.length > 0) {
      currentActiveChildId = currentActiveChildId[0].value;
      if (currentActiveChildId == data[0].uuid) {
        setActiveChild(languageCode, data[0].uuid, dispatch, childAge, false);
      }
    }
    navigation.navigate('ChildSetupList');
  }
  //child add from edit/add expecting
  else {
    let currentActiveChildId = await dataRealmCommon.getFilteredData<ConfigSettingsEntity>(ConfigSettingsSchema, "key='currentActiveChildId'");
    const ageLimit = [];
    const startDate = new Date(oldBirthDate)
    const someDate = new Date(data[0].birthDate)
    if (data[0].birthDate != null && data[0].birthDate != undefined && data[0].birthDate != "" && dateTimesAreSameDay(startDate, someDate) == false) {
      // regenerate notifications for new dob child
      const storedata = store.getState();
      let allchildNotis = storedata.notificationData.notifications;
      const findIfNotisExistForChild = (childuuid: any): any => {
        if (allchildNotis.length > 0) {
          return allchildNotis.find((item: any) => String(item.childuuid) == String(childuuid))
        }
      }
      if (findIfNotisExistForChild(data[0].uuid)) {
        //remove object of current child's notifications from array
        if (allchildNotis.length > 0) {
          allchildNotis = allchildNotis.map((item: any) => String(item.childuuid) === String(data[0].uuid) ?
            {childuuid: item.childuuid, reminderNotis: item.reminderNotis ?? []} : item);
          dispatch(setAllNotificationData(allchildNotis));
        }
      }

      await userRealmCommon.deleteNestedMeasures<ChildEntity>(
        ChildEntitySchema,
        DateTime.fromJSDate(new Date(data[0].birthDate)).toMillis(),
        'uuid ="' + data[0].uuid + '"',
      );
      let oldChild = await userRealmCommon.getFilteredData<ChildEntity>(ChildEntitySchema, `uuid == '${data[0].uuid}'`);
      if (oldChild?.length > 0) {
        oldChild = oldChild.map((item: any) => item)[0];
      }
      const reminderCutoff = Date.now();
      for (const x of oldChild.reminders) {
        const appointment = new Date(x.reminderDate);
        const clock = new Date(x.reminderTime);
        appointment.setHours(clock.getHours(), clock.getMinutes());
        // Future appointments stay in Realm, so retain their existing alarms too.
        if (!Number.isFinite(appointment.getTime()) || appointment.getTime() >= reminderCutoff) continue;
        let previousDTDefined;
        const onlyDateDefined = new Date(x.reminderDateDefined);
        previousDTDefined = onlyDateDefined.setHours(new Date(x.reminderTimeDefined).getHours());
        previousDTDefined = new Date(onlyDateDefined.setMinutes(new Date(x.reminderTimeDefined).getMinutes()));
        await LocalNotifications.cancelReminderLocalNotification(manualReminderId(data[0].uuid, x.uuid), data[0].uuid, DateTime.fromJSDate(new Date(previousDTDefined)).toMillis())
          .catch(() => console.warn('Expired reminder cancellation deferred'));
      }

      await userRealmCommon.deleteNestedReminders<ChildEntity>(
        ChildEntitySchema,
        reminderCutoff,
        'uuid ="' + data[0].uuid + '"',
      );
      ageLimit.push(getCurrentChildAgeInDays(DateTime.fromJSDate(new Date(data[0].birthDate)).toMillis()));
      const taxonomyData = await checkBetween(0, ageLimit, childAge);
      let apiJsonData;
      //  apiJsonData = apiJsonDataGet(String(taxonomyData), "all");
      if (taxonomyData?.length > 0) {
        apiJsonData = apiJsonDataGet("all");
        if (currentActiveChildId?.length > 0) {
          currentActiveChildId = currentActiveChildId[0].value;
          if (currentActiveChildId == data[0].uuid) {
            setActiveChild(languageCode, data[0].uuid, dispatch, childAge, false);
          }
        }
        if (!isSibling) {
          navigation.navigate('LoadingScreen', {
            apiJsonData: apiJsonData,
            prevPage: 'AddEditChild'
          });
        } else {
          returnToScreen(navigation, "ChildProfileScreen");
        }
      }

    }
    else {
      if (currentActiveChildId?.length > 0) {
        currentActiveChildId = currentActiveChildId[0].value;
        if (currentActiveChildId == data[0].uuid) {
          setActiveChild(languageCode, data[0].uuid, dispatch, childAge, false);
        }
      }
      console.log('===>2')
      returnToScreen(navigation, "ChildProfileScreen");
    }
    const notiFlagObj = { key: 'generateNotifications', value: true };
    dispatch(setInfoModalOpened(notiFlagObj));
    const localnotiFlagObj = { generateFlag: true, generateType: 'add', childuuid: data[0].uuid };
    dispatch(setAllLocalNotificationGenerateType(localnotiFlagObj));
  }
}

export const updateActiveChild = async (child: any, key: any, value: any, dispatch: any, userRelationToParent: any, _boyChildGender: any): Promise<any> => {
  child[key] = value;
  dispatch(setActiveChildData(child));
  try {
    await setUserProperties({
      ageid: isFutureDateTime(child.birthDate) ? 'expected' : child.taxonomyData == null ? undefined : String(child.taxonomyData.id),
      is_premature: child.isPremature,
      child_gender: child.gender == appConfig.boyChildGender ? "Boy" : "Girl",
      relationship_with_child: userRelationToParent,
      parent_gender: child.parent_gender,
      auto_child: child.autoChild
    }) // relationship_with_child:monther/father
  } catch (error) {
    console.error('Error setting user properties:', error);
  }
}
export const getAllConfigData = async (dispatch: any): Promise<any> => {
  const allJsonDatanew = await dataRealmCommon.getData<ConfigSettingsEntity>(ConfigSettingsSchema);
  allJsonDatanew?.removeAllListeners?.();
  const configAllData: any = [];
  allJsonDatanew.map((value: ConfigSettingsEntity) => {
    configAllData.push(value);
  })
  dispatch(getVariableData(configAllData));
}
export const calc = async (value: any, childAge: any): Promise<any> => {
  value.taxonomyData = await getTaxonomyData(1, value.birthDate, childAge, value.plannedTermDate, value.isPremature);
  return value;
};

export const getAllChildrenDetails = async (dispatch: any, childAge: any, param: any, requireAvailable = false): Promise<any> => {
  const allJsonDatanew = await userRealmCommon.getData<ChildEntity>(ChildEntitySchema, requireAvailable);
  let childId = await dataRealmCommon.getFilteredData<ConfigSettingsEntity>(ConfigSettingsSchema, "key='currentActiveChildId'");
  allJsonDatanew?.removeAllListeners?.();
  let childAllData: any = [];
  if (allJsonDatanew?.length > 0) {
    childAllData = [];
    const p = allJsonDatanew.map(async (n: any) => {
      const value = await calc(n, childAge);
      const userParentalRole = await dataRealmCommon.getFilteredData<ConfigSettingsEntity>(ConfigSettingsSchema, "key='userParentalRole'");
      if (childId?.length > 0) {
        childId = childId[0].value;
        if (childId === n.uuid) {
          const activeChild: any = value;
          if (userParentalRole?.length > 0) {
            activeChild.parent_gender = userParentalRole[0].value
          }
        }
      }
      childAllData.push(value);
      return value;
    });
    await Promise.all(p);
    childAllData = childAllData.sort((a: any, b: any) => {
      DateTime.fromISO(a.createdAt).diff(DateTime.fromISO(b.createdAt));
      const keyA = new Date(a.createdAt),
        keyB = new Date(b.createdAt);
      if (keyA < keyB) return -1;
      if (keyA > keyB) return 1;
      return 0;
    });
  }
  if (param == 1) return childAllData;
}
export const getAllChildren = async (dispatch: any, childAge: any, param: any, reloadContent = true): Promise<any> => {
  try {
    const allJsonDatanew = await userRealmCommon.getData<ChildEntity>(ChildEntitySchema);
    const childSettings = await dataRealmCommon.getFilteredData<ConfigSettingsEntity>(ConfigSettingsSchema, "key='currentActiveChildId'");
    const childId = childSettings?.[0]?.value;
    const userParentalRole = await dataRealmCommon.getFilteredData<ConfigSettingsEntity>(ConfigSettingsSchema, "key='userParentalRole'");
    let activeChildToRefresh: any;
    allJsonDatanew?.removeAllListeners?.();
    let childAllData: any = [];
    if (allJsonDatanew?.length > 0) {
      childAllData = [];
      const p = allJsonDatanew.map(async (n: any) => {
        const value = await calc(n, childAge);
        if (childId === n.uuid) {
          const activeChild: any = value;
          if (userParentalRole?.length > 0) {
            activeChild.parent_gender = userParentalRole[0].value;
          }
          activeChildToRefresh = activeChild;
          dispatch(setActiveChildData(activeChild));
        }
        childAllData.push(value);
        return value;
      });
      await Promise.all(p);
      childAllData = childAllData.sort((a: any, b: any) => {
        DateTime.fromISO(a.createdAt).diff(DateTime.fromISO(b.createdAt));
        const keyA = new Date(a.createdAt),
          keyB = new Date(b.createdAt);
        if (keyA < keyB) return -1;
        if (keyA > keyB) return 1;
        return 0;
      });
      dispatch(setAllChildData(childAllData));
      if (reloadContent && activeChildToRefresh) {
        const storedata = store.getState();
        await getAllDataToStore(storedata.selectedCountry.languageCode, dispatch, "AddEditChild", activeChildToRefresh);
      }
      if (param == 1) {
        return childAllData;
      }
    }
  } catch (error) {
    console.log('getAllChildren catch', error)
  }
}


export const deleteChild = async (navigation: any, languageCode: any, _index: number, dispatch: any, schemaName: string, recordId: any, filterCondition: any, resolve: any, _reject: any, childAge: any, t: any, _childList: any): Promise<boolean> => {
  const deleted = await deleteProfileRecord(schemaName, recordId, filterCondition);
  if (deleted) {
    dispatch(removeChildNotificationData(String(recordId)));
    dispatch(setAllLocalNotificationGenerateType({generateFlag: true, generateType: 'add', childuuid: 'all'}));
    if (Platform.OS === 'android') {
      ToastAndroidLocal.showWithGravityAndOffset(
        t('deleteSuccess'),
        ToastAndroidLocal.LONG,
        ToastAndroidLocal.BOTTOM,
        25,
        50
      );
    }
    else {
      Alert.alert(t('deleteSuccess'))
    }
    resolve("success");
    return true;
  }
  else {
    if (Platform.OS === 'android') {
      ToastAndroidLocal.showWithGravityAndOffset(
        t('deleteError'),
        ToastAndroidLocal.LONG,
        ToastAndroidLocal.BOTTOM,
        25,
        50
      );
    }
    else {
      Alert.alert(t('deleteError'));
    }
    resolve("error");
    return false;
  }
}
