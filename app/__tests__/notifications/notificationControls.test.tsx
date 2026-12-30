/** @jest-environment-options {"customExportConditions":["node","node-addons"]} */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {ThemeProvider} from 'styled-components/native';
import SettingScreen from '../../screens/home/SettingScreen';
import Notifications from '../../screens/home/Notifications';
import notificationReducer from '../../redux/reducers/notificationSlice';
import LocalNotifications from '../../services/LocalNotifications';
import {logEvent} from '../../services/EventSyncService';
import {appTheme} from '../../instances/bebbo/styles/theme';

let mockState:any;
const mockChildren=[{uuid:'a',birthDate:'2024-01-01'},{uuid:'b',birthDate:'2024-01-01'}];
const mockNavigation={closeDrawer:jest.fn(),dispatch:jest.fn(),reset:jest.fn(),navigate:jest.fn()};
const mockDispatch=jest.fn((action:any)=>{mockState={...mockState,notificationData:notificationReducer(mockState.notificationData,action)};return action;});
jest.mock('../../../App',()=>({store:{getState:()=>mockState},useAppDispatch:()=>mockDispatch,useAppSelector:(select:any)=>select(mockState)}));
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
jest.mock('../../services/childCRUD',()=>({getAllChildren:jest.fn(async()=>mockChildren),getCurrentChildAgeInDays:()=>100,isFutureDate:(value:any)=>new Date(value).setHours(0,0,0,0)>new Date().setHours(0,0,0,0),isFutureDateTime:(value:any)=>Number(new Date(value))>Date.now()}));
jest.mock('../../services/Utils',()=>({formatStringDate:String,formatStringTime:String}));
jest.mock('../../services/backup',()=>({backup:{}}));
jest.mock('../../services/confirmBackupReplacement',()=>({confirmBackupReplacement:jest.fn()}));
jest.mock('../../services/backupErrorMessage',()=>({backupErrorMessage:()=>''}));
jest.mock('../../services/firebaseAnalytics',()=>({recordError:jest.fn()}));
jest.mock('../../services/EventSyncService',()=>({logEvent:jest.fn()}));
jest.mock('../../redux/sagaMiddleware/sagaActions',()=>({fetchAPI:jest.fn(()=>({type:'fetch'}))}));
jest.mock('../../redux/reducers/bandwidthSlice',()=>({onNetworkStateChange:jest.fn()}));
jest.mock('../../services/LocalNotifications',()=>({__esModule:true,default:{cancelReminderNotificationsByType:jest.fn(),cancelReminderLocalNotification:jest.fn(),schduleNotification:jest.fn()}}));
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
