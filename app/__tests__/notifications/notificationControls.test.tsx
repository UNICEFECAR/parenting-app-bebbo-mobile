/** @jest-environment-options {"customExportConditions":["node","node-addons"]} */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {ThemeProvider} from 'styled-components/native';
import SettingScreen from '../../screens/home/SettingScreen';
import Notifications from '../../screens/home/Notifications';
import notificationReducer from '../../redux/reducers/notificationSlice';
import LocalNotifications from '../../services/LocalNotifications';
import {getAllChildrenDetails, getAllChildren} from '../../services/childCRUD';
import {logEvent} from '../../services/EventSyncService';
import {appTheme} from '../../instances/bebbo/styles/theme';

let mockState:any;
const mockChildren:any[]=[{uuid:'a',birthDate:'2024-01-01'},{uuid:'b',birthDate:'2024-01-01'}];
const mockNavigation={closeDrawer:jest.fn(),dispatch:jest.fn(),reset:jest.fn(),navigate:jest.fn()};
const mockDispatch=jest.fn((action:any)=>{mockState={...mockState,notificationData:notificationReducer(mockState.notificationData,action)};return action;});
jest.mock('../../../App',()=>({store:{getState:()=>mockState},useAppDispatch:()=>mockDispatch,useAppSelector:(select:any)=>select(mockState)}));
jest.mock('uuid',()=>({v4:()=>String(Math.random())}));
jest.mock('../../instances',()=>({appConfig:{apiConfig:{countryGroups:'/countries'}}}));
jest.mock('@react-navigation/native',()=>({useNavigation:()=>mockNavigation,useIsFocused:()=>true,useFocusEffect:(callback:any)=>require('react').useEffect(callback,[callback]),DrawerActions:{closeDrawer:()=>({type:'close'})}}));
jest.mock('react-i18next',()=>({useTranslation:()=>({t:(key:string)=>key})}));
jest.mock('../../customHooks/useNetInfoHook',()=>()=>({isConnected:false}));
jest.mock('../../customHooks/useNavigationBackHandler',()=>({useNavigationBackHandler:jest.fn()}));
jest.mock('../../customHooks/useBackupOperationBusy',()=>({useBackupOperationBusy:()=>false}));
jest.mock('../../customHooks/useDigitConvert',()=>()=>({convertDigits:String}));
jest.mock('../../services/selectors',()=>({
  selectGrowthEnabledFlag:(s:any)=>s.notificationData.growthEnabled,selectDevelopmentEnabledFlag:(s:any)=>s.notificationData.developmentEnabled,selectVchcEnabledFlag:(s:any)=>s.notificationData.vchcEnabled,
  selectActiveChild:(s:any)=>s.activeChild,selectLocalNotifications:(s:any)=>s.notificationData.localNotifications,selectScheduledLocalNotifications:(s:any)=>s.notificationData.scheduledlocalNotifications,
  selectChildGenders:()=>[],selectChildAge:()=>[],selectTaxonomyIds:()=>({}),selectAllCountries:()=>[],selectLanguageCode:()=> 'en',selectCountryId:()=> '1',selectAllDataDownloadFlag:()=>false,selectMonthlyDownloadDate:()=>'',selectIncrementalSyncDT:()=>({}),selectLowBandwidth:()=>false,
}));
jest.mock('../../services/childCRUD',()=>({getAllChildren:jest.fn(async()=>mockChildren),getAllChildrenDetails:jest.fn(async()=>mockChildren),getCurrentChildAgeInDays:()=>100,isFutureDate:(value:any)=>new Date(value).setHours(0,0,0,0)>new Date().setHours(0,0,0,0),isFutureDateTime:(value:any)=>Number(new Date(value))>Date.now()}));
jest.mock('../../services/Utils',()=>({formatStringDate:String,formatStringTime:String}));
jest.mock('../../services/backup',()=>({backup:{}}));
jest.mock('../../services/confirmBackupReplacement',()=>({confirmBackupReplacement:jest.fn()}));
jest.mock('../../services/backupErrorMessage',()=>({backupErrorMessage:()=>''}));
jest.mock('../../services/firebaseAnalytics',()=>({recordError:jest.fn()}));
jest.mock('../../services/EventSyncService',()=>({logEvent:jest.fn()}));
jest.mock('../../redux/sagaMiddleware/sagaActions',()=>({fetchAPI:jest.fn(()=>({type:'fetch'}))}));
jest.mock('../../redux/reducers/bandwidthSlice',()=>({onNetworkStateChange:jest.fn()}));
jest.mock('../../services/LocalNotifications',()=>({__esModule:true,default:{cancelReminderNotificationsByType:jest.fn(),cancelReminderLocalNotification:jest.fn(),schduleNotification:jest.fn(),replaceSavedChildReminders:jest.fn()}}));
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({bottom:0})}));
jest.mock('react-native-vector-image',()=>()=>null);
jest.mock('../../components/shared/AppActionSheet',()=>()=>null);
jest.mock('../../components/shared/Icon',()=>({__esModule:true,default:()=>null,IconAreaPress:require('react-native').Pressable,OuterIconRow:require('react-native').View,OuterIconSpace:require('react-native').View}));
jest.mock('../../components/shared/ProfileEditIcon',()=>()=>null);
jest.mock('../../components/shared/BurgerIcon',()=>()=>null);
jest.mock('../../components/FocusAwareStatusBar',()=>()=>null);
jest.mock('../../components/OverlayLoadingComponent',()=>()=>null);
jest.mock('../../components/TabScreenHeader',()=>()=>null);
jest.mock('../../components/AlertModal',()=>()=>null);
jest.mock('../../components/HeaderNotiIcon',()=>()=>null);
jest.mock('../../components/HeaderBabyMenu',()=>()=>null);
jest.mock('../../components/NotificationsCategories',()=>()=>null);
jest.mock('../../components/NotificationItem',()=>({__esModule:true,default:(props:any)=>require('react').createElement(require('react-native').View,{...props,testID:'inbox-item'})}));
(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
let renderer:TestRenderer.ReactTestRenderer;
const tree=(screen:'settings'|'inbox')=><ThemeProvider theme={appTheme}>{screen==='settings'?<SettingScreen navigation={mockNavigation}/>:<Notifications/>}</ThemeProvider>;
const control=(id:string)=>renderer.root.findAll(node=>node.props.testID===id&&(typeof node.props.onPress==='function'||typeof node.props.onValueChange==='function'))[0];
const mount=(screen:'settings'|'inbox')=>act(()=>{renderer=TestRenderer.create(tree(screen));});
const press=async(id:string)=>{await act(async()=>{await control(id).props.onPress();for(let i=0;i<30;i++)await Promise.resolve();renderer.update(tree('settings'));});};
beforeEach(()=>{
  jest.clearAllMocks();
  mockChildren.forEach(child=>{child.reminders=[];});
  jest.mocked(getAllChildren).mockReset().mockResolvedValue(mockChildren);
  jest.mocked(getAllChildrenDetails).mockReset().mockResolvedValue(mockChildren);
  jest.mocked(LocalNotifications.cancelReminderNotificationsByType).mockReset().mockResolvedValue(undefined);
  jest.mocked(LocalNotifications.replaceSavedChildReminders).mockReset().mockResolvedValue(undefined);
  const future=new Date(Date.now()+600000).toISOString();
  const row=(uuid:string)=>({childuuid:uuid,gwcdnotis:[{type:'gw',days_from:1,days_to:2,notificationDate:new Date(Date.now()-60000).toISOString(),isDeleted:false}],vcnotis:[],hcnotis:[],reminderNotis:[{uuid:'visit',type:'vcr',subtype:'reminder',notificationDate:future,periodName:Date.now()+3600000,growth_period:Date.now()+3600000,isDeleted:false}]});
  mockState={notificationData:{...notificationReducer(undefined,{type:'init'}),notifications:[row('a'),row('b')]},activeChild:mockChildren[0]};
});
afterEach(()=>{if(renderer)act(()=>renderer.unmount());});

test('master off does not reactivate a category already disabled individually',async()=>{
  mount('settings');
  await press('settings-notifications-health-vaccination');
  expect(mockState.notificationData.vchcEnabled).toBe(false);
  expect(LocalNotifications.cancelReminderNotificationsByType).toHaveBeenCalledWith(['vc','hc','vcr','hcr']);
  jest.mocked(LocalNotifications.schduleNotification).mockClear();
  await act(async()=>{await control('settings-notifications').props.onValueChange(false);renderer.update(tree('settings'));});
  expect([mockState.notificationData.growthEnabled,mockState.notificationData.developmentEnabled,mockState.notificationData.vchcEnabled]).toEqual([false,false,false]);
  expect(LocalNotifications.schduleNotification).not.toHaveBeenCalled();
  expect(mockState.notificationData.notifications.every((row:any)=>row.reminderNotis.every((item:any)=>item.isDeleted))).toBe(true);
});

test.each([0,1,2,3,4,5,6,7])('master switch applies one final state for mixed preference mask %s',async mask=>{
  mockState.notificationData.growthEnabled=Boolean(mask&1);
  mockState.notificationData.developmentEnabled=Boolean(mask&2);
  mockState.notificationData.vchcEnabled=Boolean(mask&4);
  mount('settings');
  await act(async()=>{await control('settings-notifications').props.onValueChange(mask===0);renderer.update(tree('settings'));});
  expect([mockState.notificationData.growthEnabled,mockState.notificationData.developmentEnabled,mockState.notificationData.vchcEnabled]).toEqual([mask===0,mask===0,mask===0]);
  if(mask!==0)expect(LocalNotifications.schduleNotification).not.toHaveBeenCalled();
});

test('individual switch event names retain main-branch dashboard behaviour',async()=>{
  mount('settings');
  for(const [id,event] of [['growth','growth_notification'],['development','development_notification'],['health-vaccination','vc_hc_notification']]){
    jest.mocked(logEvent).mockClear();
    await press('settings-notifications-'+id);
    expect(logEvent).toHaveBeenLastCalledWith({name:event+'_on'},false);
    await press('settings-notifications-'+id);
    expect(logEvent).toHaveBeenLastCalledWith({name:event+'_off'},false);
  }
});

test('switching children clears bulk selection and cannot delete the sibling message',()=>{
  mount('inbox');
  act(()=>control('notifications-select-mode').props.onPress());
  const item=renderer.root.findAll(node=>node.props.testID==='inbox-item')[0];
  act(()=>item.props.onItemChecked(item.props.item,true));
  expect(control('notifications-selection-delete').props.disabled).toBe(false);
  mockState.activeChild=mockChildren[1];
  act(()=>renderer.update(tree('inbox')));
  expect(renderer.root.findAll(node=>node.props.testID==='notifications-selection-delete')).toHaveLength(0);
  expect(mockState.notificationData.notifications.map((row:any)=>row.gwcdnotis[0].isDeleted)).toEqual([false,false]);
});


test('bulk deletion still applies to the child who selected the message',()=>{
  mount('inbox');
  act(()=>control('notifications-select-mode').props.onPress());
  const item=renderer.root.findAll(node=>node.props.testID==='inbox-item')[0];
  act(()=>item.props.onItemChecked(item.props.item,true));
  act(()=>control('notifications-selection-delete').props.onPress());
  expect(mockState.notificationData.notifications.map((row:any)=>row.gwcdnotis[0].isDeleted)).toEqual([true,false]);
});

test.each(['master','growth','development','health-vaccination'])('settings %s handles a manual-only history row during deferred generation',async category=>{
  mockState.notificationData.notifications=mockState.notificationData.notifications.map((row:any)=>({childuuid:row.childuuid,reminderNotis:row.reminderNotis}));
  mount('settings');
  if(category==='master') await act(async()=>{await control('settings-notifications').props.onValueChange(false);});
  else await press('settings-notifications-'+category);
  expect(LocalNotifications.cancelReminderNotificationsByType).toHaveBeenCalled();
  if(category==='master') {
    expect(mockState.notificationData.notifications.every((row:any)=>row.reminderNotis[0].isDeleted)).toBe(true);
    expect(LocalNotifications.schduleNotification).not.toHaveBeenCalled();
  }
});

test.each(['growth','development','health-vaccination'])('disabling %s suppresses messages later today',async category=>{
  jest.useFakeTimers().setSystemTime(new Date('2027-01-01T15:00:00'));
  try {
    const future=new Date('2027-01-01T16:01:00').toISOString();
    mockState.notificationData.notifications=[{childuuid:'a',gwcdnotis:[{type:'gw',notificationDate:future},{type:'cd',notificationDate:future}],vcnotis:[{type:'vc',notificationDate:future}],hcnotis:[{type:'hc',notificationDate:future}],reminderNotis:[]}];
    mount('settings');await press('settings-notifications-'+category);
    const row=mockState.notificationData.notifications[0];
    const affected=category==='growth'?[row.gwcdnotis[0]]:category==='development'?[row.gwcdnotis[1]]:[...row.vcnotis,...row.hcnotis];
    expect(affected.every((item:any)=>item.isDeleted===true)).toBe(true);
  } finally {jest.useRealTimers();}
});


test.each(['vaccine','healthCheckup'])('enabling uses the committed %s appointment when inbox still contains its old alert',async type=>{
 const old=Date.now()+86400000,newAlert=old+90000000,appointment=newAlert+3600000;
 mockChildren[0].reminders=[{uuid:'visit',reminderType:type,reminderDate:appointment,reminderTime:appointment,reminderDateDefined:newAlert,reminderTimeDefined:newAlert}];
 mockState.notificationData.vchcEnabled=false;
 mockState.notificationData.notifications[0].reminderNotis=[{uuid:'visit',type:type==='vaccine'?'vcr':'hcr',subtype:'reminder',notificationDate:old,periodName:old+3600000,growth_period:old+3600000,isDeleted:true}];
 mount('settings');await press('settings-notifications-health-vaccination');
 expect(LocalNotifications.replaceSavedChildReminders).toHaveBeenLastCalledWith([expect.objectContaining({id:'manual:a:visit',timestamp:Math.floor(newAlert/1000)*1000,data:{uuid:'a',notitype:type==='vaccine'?'vcr':'hcr'}})]);
 expect(LocalNotifications.schduleNotification).not.toHaveBeenCalled();
 const alerts=mockState.notificationData.notifications[0].reminderNotis.filter((item:any)=>item.subtype==='reminder');
 expect(alerts).toHaveLength(1);expect(Number(new Date(alerts[0].notificationDate))).toBe(Math.floor(newAlert/1000)*1000);
});

test('enabling schedules a committed appointment even when its inbox has not been generated',async()=>{
 const alert=Date.now()+86400000,appointment=alert+3600000;
 mockChildren[0].reminders=[{uuid:'new',reminderType:'vaccine',reminderDate:appointment,reminderTime:appointment,reminderDateDefined:alert,reminderTimeDefined:alert}];
 mockState.notificationData.vchcEnabled=false;mockState.notificationData.notifications=[];
 mount('settings');await press('settings-notifications-health-vaccination');
 expect(LocalNotifications.replaceSavedChildReminders).toHaveBeenLastCalledWith([expect.objectContaining({id:'manual:a:new'})]);
 expect(mockState.notificationData.notifications.find((row:any)=>row.childuuid==='a').reminderNotis).toHaveLength(3);
});

test.each(['growth','development','health-vaccination'])('an older delayed %s disable cannot override the final enabled preference',async category=>{
 const future=Date.now()+86400000;
 mockState.notificationData.notifications=[{childuuid:'a',gwcdnotis:[{type:'gw',notificationDate:future,isDeleted:false},{type:'cd',notificationDate:future,isDeleted:false}],vcnotis:[{type:'vc',notificationDate:future,isDeleted:false}],hcnotis:[{type:'hc',notificationDate:future,isDeleted:false}],reminderNotis:[{type:'vcr',subtype:'reminder',notificationDate:future,isDeleted:false},{type:'vcr',subtype:'scheduled',notificationDate:future+3600000,isDeleted:false}]}];
 let release!:()=>void;
 jest.mocked(LocalNotifications.cancelReminderNotificationsByType).mockImplementationOnce(()=>new Promise(resolve=>{release=()=>resolve(undefined);}));
 mount('settings');await press('settings-notifications-'+category);
 await press('settings-notifications-'+category);
 await act(async()=>{release();for(let i=0;i<60;i++)await Promise.resolve();});
 const row=mockState.notificationData.notifications[0];
 const messages=category==='growth'?[row.gwcdnotis[0]]:category==='development'?[row.gwcdnotis[1]]:[...row.vcnotis,...row.hcnotis,...row.reminderNotis];
 expect(messages.every((item:any)=>!item.isDeleted)).toBe(true);
});

test.each(['growth','development','health-vaccination'])('re-enabling %s preserves explicitly dismissed messages already due today',async category=>{
 mockState.notificationData.notifications=[{childuuid:'a',gwcdnotis:[{type:'gw',notificationDate:Date.now()-7*3600000,isDeleted:true},{type:'cd',notificationDate:Date.now()-7*3600000,isDeleted:true}],vcnotis:[{type:'vc',notificationDate:Date.now()-7*3600000,isDeleted:true}],hcnotis:[{type:'hc',notificationDate:Date.now()-7*3600000,isDeleted:true}],reminderNotis:[]}];
 mount('settings');await press('settings-notifications-'+category);await press('settings-notifications-'+category);
 const row=mockState.notificationData.notifications[0];
 expect([...row.gwcdnotis,...row.vcnotis,...row.hcnotis].every((item:any)=>item.isDeleted)).toBe(true);
});


test.each(['growth','development','health-vaccination'])('a pending %s cancellation preserves a newer explicit dismissal of an already due message',async category=>{
 const past=Date.now()-60000;
 mockState.notificationData.notifications=[{childuuid:'a',gwcdnotis:[{type:'gw',notificationDate:past,isDeleted:false},{type:'cd',notificationDate:past,isDeleted:false}],vcnotis:[{type:'vc',notificationDate:past,isDeleted:false}],hcnotis:[{type:'hc',notificationDate:past,isDeleted:false}],reminderNotis:[]}];
 let release!:()=>void;
 jest.mocked(LocalNotifications.cancelReminderNotificationsByType).mockImplementationOnce(()=>new Promise(resolve=>{release=()=>resolve(undefined);}));
 mount('settings');await press('settings-notifications-'+category);
 const latest=mockState.notificationData.notifications.map((row:any)=>({...row,gwcdnotis:row.gwcdnotis.map((item:any)=>({...item,isDeleted:true})),vcnotis:row.vcnotis.map((item:any)=>({...item,isDeleted:true})),hcnotis:row.hcnotis.map((item:any)=>({...item,isDeleted:true}))}));
 mockState={...mockState,notificationData:{...mockState.notificationData,notifications:latest}};
 await act(async()=>{release();for(let i=0;i<60;i++)await Promise.resolve();});
 const row=mockState.notificationData.notifications[0];
 expect([...row.gwcdnotis,...row.vcnotis,...row.hcnotis].every((item:any)=>item.isDeleted)).toBe(true);
});

test('an older delayed enable cannot schedule alarms after the category is disabled again',async()=>{
 mockState.notificationData.vchcEnabled=false;
 let release!:(value:any)=>void;
 jest.mocked(getAllChildrenDetails).mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;}));
 mount('settings');await press('settings-notifications-health-vaccination');
 await press('settings-notifications-health-vaccination');
 await act(async()=>{release(mockChildren);for(let i=0;i<60;i++)await Promise.resolve();});
 expect(mockState.notificationData.vchcEnabled).toBe(false);
 expect(LocalNotifications.replaceSavedChildReminders).not.toHaveBeenCalled();
 expect(mockState.notificationData.notifications.every((row:any)=>row.reminderNotis.every((item:any)=>item.isDeleted))).toBe(true);
});

test('an unavailable appointment database does not schedule from stale inbox history or erase dismissals',async()=>{
 const warn=jest.spyOn(console,'warn').mockImplementation(()=>{});
 try {
  mockState.notificationData.vchcEnabled=false;
  const before=mockState.notificationData.notifications;
  jest.mocked(getAllChildrenDetails).mockRejectedValueOnce(new Error('Realm unavailable'));
  mount('settings');await press('settings-notifications-health-vaccination');
  expect(mockState.notificationData.notifications).toBe(before);
  expect(mockState.notificationData.vchcEnabled).toBe(true);
  expect(LocalNotifications.replaceSavedChildReminders).not.toHaveBeenCalled();
  expect(LocalNotifications.schduleNotification).not.toHaveBeenCalled();
 } finally {warn.mockRestore();}
});

test.each([false,true])('rapid master toggles retain the final enabled=%s state while cancellation is delayed',async enabled=>{
 let release!:()=>void;
 jest.mocked(LocalNotifications.cancelReminderNotificationsByType).mockImplementationOnce(()=>new Promise(resolve=>{release=()=>resolve(undefined);}));
 mount('settings');
 await act(async()=>{void control('settings-notifications').props.onValueChange(false);for(let i=0;i<30;i++)await Promise.resolve();renderer.update(tree('settings'));});
 await act(async()=>{void control('settings-notifications').props.onValueChange(true);for(let i=0;i<30;i++)await Promise.resolve();renderer.update(tree('settings'));});
 if(!enabled)await act(async()=>{void control('settings-notifications').props.onValueChange(false);for(let i=0;i<30;i++)await Promise.resolve();renderer.update(tree('settings'));});
 await act(async()=>{release();for(let i=0;i<100;i++)await Promise.resolve();renderer.update(tree('settings'));});
 expect([mockState.notificationData.growthEnabled,mockState.notificationData.developmentEnabled,mockState.notificationData.vchcEnabled]).toEqual([enabled,enabled,enabled]);
 expect(mockState.notificationData.notifications.flatMap((row:any)=>row.reminderNotis).every((item:any)=>item.isDeleted===!enabled)).toBe(true);
});


test('failed enabling still retains a full regeneration request and future visibility for startup',async()=>{
 const warn=jest.spyOn(console,'warn').mockImplementation(()=>{});
 try {
  mockState.notificationData.localNotificationGenerateType={generateFlag:false,generateType:'add',childuuid:'all'};
  mount('settings');await press('settings-notifications-health-vaccination');
  jest.mocked(getAllChildrenDetails).mockRejectedValueOnce(new Error('temporary Realm failure'));
  await press('settings-notifications-health-vaccination');
  const persisted=JSON.parse(JSON.stringify(mockState.notificationData));
  expect(persisted.vchcEnabled).toBe(true);
  expect(persisted.localNotificationGenerateType).toEqual({generateFlag:true,generateType:'add',childuuid:'all'});
  expect(persisted.notifications.every((row:any)=>row.reminderNotis.every((item:any)=>!item.isDeleted))).toBe(true);
 }finally{warn.mockRestore();}
});

test.each(['vc','hc','gw'])('repeated deletion cannot revive an inherited duplicate %s message',type=>{
 const message={type,title:type+'Noti1',growth_period:1,days_from:1,days_to:2,notificationDate:Date.now()-60000,isRead:false,isDeleted:false};
 mockState.notificationData.notifications=[{childuuid:'a',gwcdnotis:type==='gw'?[message,{...message}]:[],vcnotis:type==='vc'?[message,{...message}]:[],hcnotis:type==='hc'?[message,{...message}]:[],reminderNotis:[]}];
 mount('inbox');
 const item=renderer.root.findAll(node=>node.props.testID==='inbox-item')[0];
 const dismiss=item.props.onItemDeleteMarked,messageToDelete=item.props.item;
 for(let i=0;i<3;i++)act(()=>dismiss(messageToDelete));
 const row=mockState.notificationData.notifications[0];
 const collection=type==='gw'?row.gwcdnotis:type==='vc'?row.vcnotis:row.hcnotis;
 expect(collection).toHaveLength(1);expect(collection[0].isDeleted).toBe(true);
});
