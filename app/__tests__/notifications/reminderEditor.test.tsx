/** @jest-environment-options {"customExportConditions":["node","node-addons"]} */
jest.mock('../../services/reminderRepair',()=>({markReminderRepairRequired:jest.fn().mockResolvedValue(undefined),markAutomaticRepairRequired:jest.fn().mockResolvedValue(undefined),markReminderDeletionRequired:jest.fn().mockResolvedValue(undefined),completeReminderDeletions:jest.fn().mockResolvedValue(undefined)}));
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Platform, Text, Alert} from 'react-native';
import {ThemeProvider} from 'styled-components/native';
import {DateTime} from 'luxon';
import AddReminder from '../../screens/vaccination/AddReminder';
import LocalNotifications from '../../services/LocalNotifications';
import {userRealmCommon} from '../../database/dbquery/userRealmCommon';
import {appTheme} from '../../instances/bebbo/styles/theme';

jest.mock('uuid',()=>({v4:()=> 'new-reminder'}));
jest.mock('../../../App',()=>({useAppDispatch:()=>jest.fn(),useAppSelector:(select:any)=>select({notificationData:{vchcEnabled:true},selectedCountry:{languageCode:'en'}})}));
jest.mock('../../services/selectors',()=>({selectActiveChild:()=>({uuid:'child',reminders:[]})}));
jest.mock('../../instances',()=>({appConfig:{fiveYearFromNow:new Date('2032-01-01')}}));
jest.mock('react-i18next',()=>({useTranslation:()=>({t:(key:string)=>key})}));
jest.mock('react-native-localize',()=>({getTimeZone:()=> 'UTC'}));
jest.mock('../../customHooks/useNavigationBackHandler',()=>({useNavigationBackHandler:jest.fn()}));
jest.mock('../../customHooks/useNetInfoHook',()=>()=>({isConnected:false}));
jest.mock('../../services/EventSyncService',()=>({logEvent:jest.fn()}));
jest.mock('../../components/FocusAwareStatusBar',()=>()=>null);
jest.mock('../../components/shared/Icon',()=>({__esModule:true,default:()=>null,IconML:()=>null,IconViewBorder:()=>null}));
jest.mock('@react-native-community/datetimepicker',()=>()=>null);
jest.mock('react-native-modal-datetime-picker',()=>()=>null);
jest.mock('react-native-gesture-handler',()=>({ScrollView:require('react-native').ScrollView}));
jest.mock('../../database/dbquery/userRealmCommon',()=>({userRealmCommon:{updateChildReminders:jest.fn(),deleteChildReminders:jest.fn()}}));
jest.mock('../../services/LocalNotifications',()=>({__esModule:true,default:{cancelReminderLocalNotification:jest.fn(),schduleNotification:jest.fn()}}));
jest.mock('../../services/Utils',()=>({getDatePickerLocale:()=> 'en',formatStringDate:(value:any)=>require('luxon').DateTime.fromMillis(Number(value)).toISODate(),formatStringTime:(value:any)=>require('luxon').DateTime.fromMillis(Number(value),{zone:'UTC'}).toFormat('HH:mm')}));
(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
let renderer:TestRenderer.ReactTestRenderer;
beforeEach(()=>{jest.useFakeTimers();jest.setSystemTime(new Date('2027-01-01T00:00:00Z'));jest.clearAllMocks();});
afterEach(()=>{if(renderer)act(()=>renderer.unmount());jest.useRealTimers();});
const date=(day:number)=>DateTime.utc(2027,1,day).toMillis();
const mockGoBack=jest.fn();
const mount=(clock:any, changes:any={})=>{
  const reminder={uuid:'imported',reminderType:'healthCheckup',reminderDate:date(15),reminderTime:clock,reminderDateDefined:date(14),reminderTimeDefined:clock,...changes};
  act(()=>{renderer=TestRenderer.create(<ThemeProvider theme={appTheme}><AddReminder navigation={{goBack:mockGoBack} as any} route={{params:{reminderType:'healthCheckup',editReminderItem:reminder}}}/></ThemeProvider>);});
};
const field=(id:string)=>renderer.root.findAll(node=>node.props.testID===id&&typeof node.props.onAndroidChange==='function')[0];
const change=(id:string,os:string,day:number)=>act(()=>{
  const props=field(id).props;
  if(os==='android')props.onAndroidChange({},new Date(date(day)));else props.onIOSConfirm(new Date(date(day)));
});
const save=()=>renderer.root.findAll(node=>node.props.testID==='reminder-save'&&typeof node.props.onPress==='function')[0];

describe.each(['android','ios'])('%s imported reminder editing',os=>{
  beforeEach(()=>Object.defineProperty(Platform,'OS',{configurable:true,value:os}));
  test('numeric zero clocks remain displayed, editable and saveable after either date changes',async()=>{
    mount(0);
    expect(field('reminder-time').props.value.isValid).toBe(true);
    expect(field('reminder-followup-time').props.value.isValid).toBe(true);
    expect(renderer.root.findAllByType(Text).some(node=>node.props.children==='00:00')).toBe(true);
    change('reminder-date',os,17);change('reminder-followup-date',os,16);
    expect(field('reminder-date').props.value.hour).toBe(0);
    expect(field('reminder-followup-date').props.value.hour).toBe(0);
    expect(save().props.disabled).toBe(false);
    jest.mocked(userRealmCommon.updateChildReminders).mockImplementation(async(_schema:any,reminder:any)=>[reminder] as any);
    await act(async()=>{await save().props.onPress();});
    expect(userRealmCommon.updateChildReminders).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({reminderTime:0,reminderTimeDefined:0}),expect.anything());
  });
  test('an old invalid alert clock can be corrected and saved without failing cancellation',async()=>{
    mount(Number.MAX_SAFE_INTEGER);
    for(const id of ['reminder-time','reminder-followup-time']){
      act(()=>{
        const props=field(id).props;
        const time=new Date(DateTime.utc(2027,1,1,9).toMillis());
        if(os==='android')props.onAndroidChange({},time);else props.onIOSConfirm(time);
      });
    }
    jest.mocked(userRealmCommon.updateChildReminders).mockImplementation(async(_schema:any,reminder:any)=>[reminder] as any);
    await act(async()=>{await save().props.onPress();});
    expect(userRealmCommon.updateChildReminders).toHaveBeenCalledTimes(1);
    expect(LocalNotifications.cancelReminderLocalNotification).toHaveBeenCalledWith('manual:child:imported','child',undefined);
  });
  test.each([30,59])('changing only dates to today preserves selected future clocks at 10:%s',async minute=>{
    jest.setSystemTime(new Date(DateTime.utc(2027,1,1,10,minute).toMillis()));
    mount(DateTime.utc(2027,1,15,16).toMillis(),{reminderTimeDefined:DateTime.utc(2027,1,14,15).toMillis()});
    change('reminder-date',os,1);change('reminder-followup-date',os,1);
    expect(field('reminder-time').props.value.hour).toBe(16);
    expect(field('reminder-followup-time').props.value.hour).toBe(15);
    jest.mocked(userRealmCommon.updateChildReminders).mockImplementation(async(_schema:any,reminder:any)=>[reminder] as any);
    await act(async()=>{await save().props.onPress();});
    expect(userRealmCommon.updateChildReminders).toHaveBeenCalledTimes(1);
    expect(LocalNotifications.schduleNotification).toHaveBeenCalledWith(new Date(DateTime.utc(2027,1,1,15).toMillis()),expect.anything(),expect.anything(),expect.anything(),expect.anything(),expect.anything());
  });
  test('failed writes show the existing error and keep the editor open',async()=>{
    const alert=jest.spyOn(Alert,'alert').mockImplementation(()=>{});
    try{
      mount(0);
      jest.mocked(userRealmCommon.updateChildReminders).mockResolvedValue([] as any);
      await act(async()=>{await save().props.onPress();});
      expect(alert).toHaveBeenLastCalledWith('','generalError');expect(mockGoBack).not.toHaveBeenCalled();
      jest.mocked(userRealmCommon.deleteChildReminders).mockResolvedValue(null);
      act(()=>renderer.root.findAll(node=>node.props.testID==='reminder-delete-open'&&typeof node.props.onPress==='function')[0].props.onPress());
      const confirm=renderer.root.findAll(node=>node.props.testID==='reminder-delete-confirm'&&typeof node.props.onPress==='function')[0];
      await act(async()=>{await confirm.props.onPress();});
      expect(alert).toHaveBeenCalledTimes(2);expect(mockGoBack).not.toHaveBeenCalled();
      expect(userRealmCommon.deleteChildReminders).toHaveBeenCalledWith(expect.anything(),expect.anything(),expect.anything(),expect.any(Function));
    }finally{alert.mockRestore();}
  });
  test('missing clocks allow date selection but require a time before saving',()=>{
    mount(null);
    expect(()=>{change('reminder-date',os,17);change('reminder-followup-date',os,16);}).not.toThrow();
    expect(save().props.disabled).toBe(true);
    expect(userRealmCommon.updateChildReminders).not.toHaveBeenCalled();
  });
});
