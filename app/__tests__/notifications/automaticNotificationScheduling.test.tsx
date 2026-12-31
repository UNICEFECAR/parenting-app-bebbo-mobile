/** @jest-environment-options {"customExportConditions":["node","node-addons"]} */
import React from 'react';
import TestRenderer,{act} from 'react-test-renderer';
import {Provider} from 'react-redux';
import {configureStore} from '@reduxjs/toolkit';
import HeaderNotiIcon from '../../components/HeaderNotiIcon';
import notificationReducer,{requestStartupNotificationGeneration,setAllLocalNotificationGenerateType,setAllNotificationData,toggleNotificationFlags} from '../../redux/reducers/notificationSlice';
import LocalNotifications from '../../services/LocalNotifications';
import {createAllLocalNotificatoins} from '../../services/notificationService';
import {getAllChildrenDetails} from '../../services/childCRUD';
import {userRealmCommon} from '../../database/dbquery/userRealmCommon';
import {setInfoModalOpened} from '../../redux/reducers/utilsSlice';
import {completeAutomaticRepair} from '../../services/reminderRepair';

let mockStore:any, mockToken:string|undefined;
let mockTasks:Array<{run:()=>void;cancelled:boolean}>;
const mockFlush=jest.fn(async()=>{});
const mockT=(key:string)=>key;
const mockChild={uuid:'a',birthDate:'2024-01-01',reminders:[]};
const mockAges:any[]=[];
const mockTaxonomy={growth_period:[]};
const mockNavigate=jest.fn();
const mockDesired=[{notiid:101,notiDate:new Date(Date.now()+3600000).toISOString(),notiMsg:'Localized alert',type:'gw',childUuid:'a'}];
jest.mock('../../../App',()=>({store:{getState:()=>mockStore.getState()},useAppDispatch:()=>require('react-redux').useDispatch(),useAppSelector:(select:any)=>require('react-redux').useSelector(select)}));
jest.mock('../../services/Utils',()=>({formatStringDate:String,formatStringTime:String}));
jest.mock('react-native-popup-menu',()=>{const View=require('react-native').View;return {Menu:View,MenuOption:View,MenuOptions:View,MenuTrigger:View,renderers:{Popover:View}};});
jest.mock('uuid',()=>({v4:()=>String(Math.random())}));
jest.mock('../../instances',()=>({appConfig:{}}));
jest.mock('react-i18next',()=>({useTranslation:()=>({t:mockT})}));
jest.mock('@react-navigation/native',()=>({useNavigation:()=>({navigate:mockNavigate}),useFocusEffect:(callback:any)=>require('react').useEffect(callback,[callback])}));
jest.mock('../../services/selectors',()=>({selectActiveChild:()=>mockChild,selectChildAge:()=>mockAges,selectHealthCheckupsData:()=>mockAges,selectAllTaxonomyData:()=>mockTaxonomy,selectVaccineData:()=>mockAges}));
jest.mock('../../services/scheduleIdleTask',()=>({scheduleIdleTask:(run:()=>void)=>{const task={run,cancelled:false};mockTasks.push(task);return {cancel:()=>{task.cancelled=true;}};}}));
jest.mock('../../services/childCRUD',()=>({getAllChildrenDetails:jest.fn(async()=>[mockChild]),isFutureDate:()=>false,isFutureDateTime:(date:any)=>Number(date)>Date.now()}));
jest.mock('../../services/notificationService',()=>({createAllLocalNotificatoins:jest.fn(async()=>({key:'a',data:mockDesired})),getChildReminderNotifications:(_child:any,previous:any[])=>previous,getChildNotification:()=>({}),getNextChildNotification:()=>({}),getVaccinesForPeriodCount:()=>0,isPeriodsMovedAhead:()=>false}));
jest.mock('../../database/dbquery/userRealmCommon',()=>({userRealmCommon:{openRealm:jest.fn(async()=>({objects:()=>[mockChild]})),getFilteredData:jest.fn(async()=>[])}}));
jest.mock('../../services/reminderRepair',()=>({automaticRepairToken:jest.fn(async()=>mockToken),completeAutomaticRepair:jest.fn(async()=>{mockToken=undefined;})}));
jest.mock('../../services/backupRuntime',()=>({backupRuntime:()=>({flushNotifications:mockFlush})}));
jest.mock('../../services/LocalNotifications',()=>({__esModule:true,default:{replaceAutomaticNotificationSchedule:jest.fn(),cancelReminderLocalNotification:jest.fn(),removeAllDeliveredLocalNotifications:jest.fn()}}));
jest.mock('../../customHooks/useDigitConvert',()=>()=>({convertDigits:String}));
jest.mock('../../components/shared/Icon',()=>()=>null);
(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
let renderer:TestRenderer.ReactTestRenderer;
const settle=async()=>{for(let round=0;round<12;round++)await act(async()=>{const tasks=mockTasks.splice(0);for(const task of tasks)if(!task.cancelled)task.run();for(let i=0;i<30;i++)await Promise.resolve();});};
beforeEach(()=>{
 jest.clearAllMocks();mockTasks=[];mockToken=undefined;
 jest.mocked(getAllChildrenDetails).mockReset().mockResolvedValue([mockChild]);
 jest.mocked(userRealmCommon.openRealm).mockReset().mockResolvedValue({objects:()=>[mockChild]} as any);
 jest.mocked(createAllLocalNotificatoins).mockReset().mockResolvedValue({key:'a',data:mockDesired});
 const initial={...notificationReducer(undefined,{type:'init'}),localNotificationGenerateType:{generateFlag:false,generateType:'add',childuuid:'all'},localNotifications:[{key:'a',data:mockDesired}],scheduledlocalNotifications:[]};
 mockStore=configureStore({reducer:{notificationData:notificationReducer,utilsData:(state:any={generateNotifications:false},action:any)=>action.type==='utilsData/setInfoModalOpened'?{...state,[action.payload.key]:action.payload.value}:state,selectedCountry:(state={pluralShow:false})=>state},preloadedState:{notificationData:initial},middleware:getDefault=>getDefault({serializableCheck:false})});
 jest.mocked(LocalNotifications.replaceAutomaticNotificationSchedule).mockResolvedValue([{notiid:'101',notiDate:mockDesired[0].notiDate}]);
});
afterEach(()=>{if(renderer)act(()=>renderer.unmount());});
const mount=()=>act(()=>{renderer=TestRenderer.create(<Provider store={mockStore}><HeaderNotiIcon isVisibleIcon={false}/></Provider>);});

test('a failed durable automatic queue write is not recorded as scheduled and the next startup retries it',async()=>{
 const warn=jest.spyOn(console,'warn').mockImplementation(()=>{});
 try {
  jest.mocked(LocalNotifications.replaceAutomaticNotificationSchedule).mockRejectedValueOnce(new Error('queue storage failure'));
  mount();await settle();
  expect(mockStore.getState().notificationData.scheduledlocalNotifications).toEqual([]);
  await act(async()=>{mockStore.dispatch(requestStartupNotificationGeneration());});await settle();
  expect(mockStore.getState().notificationData.scheduledlocalNotifications).toHaveLength(1);
  expect(LocalNotifications.replaceAutomaticNotificationSchedule).toHaveBeenLastCalledWith([expect.objectContaining({id:101,data:{notitype:'gw',uuid:'a'}})]);
 } finally {warn.mockRestore();}
});

test('startup cannot replace pending restored generation and repair clears only after queue and Redux persistence succeed',async()=>{
 mockToken='restore-token';
 mockStore.dispatch(setAllLocalNotificationGenerateType({generateFlag:true,generateType:'add',childuuid:'all'}));
 mockStore.dispatch(requestStartupNotificationGeneration());
 expect(mockStore.getState().notificationData.localNotificationGenerateType.generateType).toBe('add');
 mockFlush.mockImplementationOnce(async()=>{expect(mockStore.getState().notificationData.scheduledlocalNotifications).toHaveLength(1);expect(completeAutomaticRepair).not.toHaveBeenCalled();});
 mount();await settle();
 expect(LocalNotifications.replaceAutomaticNotificationSchedule).toHaveBeenCalled();
 expect(completeAutomaticRepair).toHaveBeenCalledWith('restore-token');
 expect(mockToken).toBeUndefined();
});

test('a replacement header rebuilds an older collection before completing a newly recorded profile-edit repair',async()=>{
 let release!:(value:any)=>void;
 jest.mocked(createAllLocalNotificatoins).mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;}));
 mockToken='new-profile-edit';
 mount();await settle();
 expect(LocalNotifications.replaceAutomaticNotificationSchedule).not.toHaveBeenCalled();
 expect(completeAutomaticRepair).not.toHaveBeenCalled();
 const replacement={key:'a',data:[{...mockDesired[0],notiid:202}]};
 await act(async()=>{release(replacement);});await settle();
 expect(LocalNotifications.replaceAutomaticNotificationSchedule).toHaveBeenCalledWith([expect.objectContaining({id:202})]);
 expect(completeAutomaticRepair).toHaveBeenCalledWith('new-profile-edit');
});

test.each([true,false])('health check-up message opens the existing appointment for editing when present (%s)',async hasReminder=>{
 const {ThemeProvider}=require('styled-components/native');
 const {appTheme}=require('../../instances/bebbo/styles/theme');
 const NotificationItem=require('../../components/NotificationItem').default;
 const time=Date.now()+3600000;
 const visit={uuid:'existing',reminderType:'healthCheckup',reminderDate:time,reminderTime:time};
 const item={type:'hc',days_from:1,days_to:2,title:'hcNoti1',isRead:false,notificationDate:Date.now()-1000,periodName:'1'};
 await act(async()=>{renderer=TestRenderer.create(<Provider store={mockStore}><ThemeProvider theme={appTheme}><NotificationItem item={item} activeChild={{...mockChild,reminders:hasReminder?[visit]:[]}} onItemReadMarked={jest.fn()} onItemDeleteMarked={jest.fn()} isDeleteEnabled={false}/></ThemeProvider></Provider>);});
 const action=renderer.root.findAll(node=>node.props.testID==='notification-hc-1-2-open'&&typeof node.props.onPress==='function')[0];
 act(()=>action.props.onPress());
 expect(mockNavigate).toHaveBeenCalledWith('AddReminder',expect.objectContaining({reminderType:'healthCheckup',editReminderItem:hasReminder?visit:undefined,headerTitle:hasReminder?'vcEditReminderHeading':'vcReminderHeading'}));
});

test.each(['profile edit','backup restore'])('a replacement header completes %s scheduling after its originating header unmounts',async source=>{
 mockToken='pending-generation';
 mockStore.dispatch(setAllLocalNotificationGenerateType({generateFlag:true,generateType:'add',childuuid:source==='profile edit'?'a':'all'}));
 mount();
 // Run generation, but leave the newly queued scheduling callback deferred.
 for(let round=0;round<4&&mockStore.getState().notificationData.localNotificationGenerateType.generateFlag;round++) await act(async()=>{const first=mockTasks.splice(0);for(const task of first)if(!task.cancelled)task.run();for(let i=0;i<40;i++)await Promise.resolve();});
 expect(mockStore.getState().notificationData.localNotificationGenerateType.generateFlag).toBe(false);
 expect(LocalNotifications.replaceAutomaticNotificationSchedule).not.toHaveBeenCalled();
 act(()=>renderer.unmount());mount();await settle();
 expect(LocalNotifications.replaceAutomaticNotificationSchedule).toHaveBeenCalled();
 expect(mockStore.getState().notificationData.scheduledlocalNotifications).toHaveLength(1);
 expect(completeAutomaticRepair).toHaveBeenCalledWith('pending-generation');
});


test('an unmounted generation job cannot publish over a newer profile-edit repair',async()=>{
 let release!:(value:any)=>void;
 jest.mocked(createAllLocalNotificatoins).mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;}));
 mockToken='first-edit';
 mockStore.dispatch(setAllLocalNotificationGenerateType({generateFlag:true,generateType:'add',childuuid:'all'}));
 mount();await settle();
 act(()=>renderer.unmount());mockToken='second-edit';
 jest.mocked(createAllLocalNotificatoins).mockResolvedValue({key:'a',data:[{...mockDesired[0],notiid:303}]});
 mount();await settle();
 await act(async()=>{release({key:'a',data:[{...mockDesired[0],notiid:202}]});});await settle();
 expect(mockStore.getState().notificationData.localNotifications[0].data[0].notiid).toBe(303);
 expect(LocalNotifications.replaceAutomaticNotificationSchedule).not.toHaveBeenCalledWith([expect.objectContaining({id:202})]);
});


test.each(['b','all'])('consecutive pending saves retain every changed child (first %s)',async first=>{
 const children=[mockChild,{...mockChild,uuid:'b'}];
 jest.mocked(getAllChildrenDetails).mockResolvedValue(children);
 jest.mocked(userRealmCommon.openRealm).mockResolvedValue({objects:()=>children} as any);
 jest.mocked(createAllLocalNotificatoins).mockImplementation(async(child:any)=>({key:child.uuid,data:[{...mockDesired[0],childUuid:child.uuid,notiid:child.uuid==='a'?101:102}]}));
 mockToken='latest-save';
 mockStore.dispatch(setAllLocalNotificationGenerateType({generateFlag:true,generateType:'add',childuuid:first}));
 mockStore.dispatch(setAllLocalNotificationGenerateType({generateFlag:true,generateType:'add',childuuid:'a'}));
 mount();await settle();
 expect(mockStore.getState().notificationData.localNotifications.map((row:any)=>row.key).sort()).toEqual(['a','b']);
 expect(LocalNotifications.replaceAutomaticNotificationSchedule).toHaveBeenLastCalledWith(expect.arrayContaining([
  expect.objectContaining({data:{notitype:'gw',uuid:'a'}}),expect.objectContaining({data:{notitype:'gw',uuid:'b'}}),
 ]));
});

test.each(['isDeleted','isRead'])('history generation preserves the latest %s action during a pending profile read',async flag=>{
 const message={uuid:'visit',subtypeid:'start',isDeleted:false,isRead:false};
 mockStore.dispatch(setAllNotificationData([{childuuid:'a',reminderNotis:[message]}]));
 mockStore.dispatch(setInfoModalOpened({key:'generateNotifications',value:true}));
 let release!:(value:any)=>void;
 jest.mocked(getAllChildrenDetails).mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;}));
 mount();await settle();
 act(()=>mockStore.dispatch(setAllNotificationData([{childuuid:'a',reminderNotis:[{...message,[flag]:true}]}])));
 await act(async()=>release([mockChild]));await settle();
 expect(mockStore.getState().notificationData.notifications[0].reminderNotis[0][flag]).toBe(true);
});

test('failed profile read leaves inbox history and generation pending until a successful retry',async()=>{
 const history=[{childuuid:'a',reminderNotis:[{uuid:'visit',subtypeid:'start',isDeleted:true}]}];
 mockStore.dispatch(setAllNotificationData(history));
 mockStore.dispatch(setInfoModalOpened({key:'generateNotifications',value:true}));
 // Defensively reject an unavailable result instead of publishing empty history.
 jest.mocked(getAllChildrenDetails).mockResolvedValueOnce(undefined);
 jest.mocked(userRealmCommon.openRealm).mockResolvedValueOnce(undefined);
 mount();await settle();
 expect(mockStore.getState().notificationData.notifications).toEqual(history);
 expect(mockStore.getState().utilsData.generateNotifications).toBe(true);
 act(()=>renderer.unmount());mount();await settle();
 expect(mockStore.getState().notificationData.notifications).toEqual(history);
 expect(mockStore.getState().utilsData.generateNotifications).toBe(false);
});

test('a newer preference request survives an older child collection waiting to publish',async()=>{
 mockStore.dispatch(toggleNotificationFlags({key:'growthEnabled',value:false}));
 mockStore.dispatch(setAllLocalNotificationGenerateType({generateFlag:true,generateType:'add',childuuid:'a'}));
 jest.mocked(createAllLocalNotificatoins).mockImplementation(async(_child:any,_ages:any,_development:any,growth:any)=>({key:'a',data:growth?mockDesired:[]}));
 mount();
 // Run one idle batch: the old implementation defers child publication again.
 await act(async()=>{const tasks=mockTasks.splice(0);for(const task of tasks)if(!task.cancelled)task.run();for(let i=0;i<40;i++)await Promise.resolve();});
 act(()=>{
  mockStore.dispatch(toggleNotificationFlags({key:'growthEnabled',value:true}));
  mockStore.dispatch(setAllLocalNotificationGenerateType({generateFlag:true,generateType:'add',childuuid:'all'}));
 });
 await settle();
 expect(mockStore.getState().notificationData.localNotifications[0].data).toHaveLength(1);
 expect(LocalNotifications.replaceAutomaticNotificationSchedule).toHaveBeenLastCalledWith([expect.objectContaining({id:101})]);
});


test('two completed child updates in the same header both publish without a second idle publication',async()=>{
 mockStore.dispatch(setAllLocalNotificationGenerateType({generateFlag:true,generateType:'add',childuuid:'a'}));
 mount();await settle();
 expect(mockStore.getState().notificationData.localNotifications[0].data[0].notiid).toBe(101);
 jest.mocked(createAllLocalNotificatoins).mockResolvedValue({key:'a',data:[{...mockDesired[0],notiid:202}]});
 act(()=>mockStore.dispatch(setAllLocalNotificationGenerateType({generateFlag:true,generateType:'add',childuuid:'a'})));
 await settle();
 expect(mockStore.getState().notificationData.localNotifications[0].data[0].notiid).toBe(202);
});

test('an unmounted inbox generation cannot overwrite history published by its replacement header',async()=>{
 mockStore.dispatch(setInfoModalOpened({key:'generateNotifications',value:true}));
 let release!:(value:any)=>void;
 jest.mocked(getAllChildrenDetails).mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;}));
 mount();await settle();act(()=>renderer.unmount());
 const history=[{childuuid:'a',reminderNotis:[{uuid:'visit',subtypeid:'start',isDeleted:true}]}];
 mockStore.dispatch(setAllNotificationData(history));mount();await settle();
 const published=mockStore.getState().notificationData.notifications;
 await act(async()=>release([]));await settle();
 expect(mockStore.getState().notificationData.notifications).toBe(published);
 expect(published[0].reminderNotis[0].isDeleted).toBe(true);
});

test('a verified empty profile list clears obsolete history successfully',async()=>{
 mockStore.dispatch(setAllNotificationData([{childuuid:'removed',reminderNotis:[]}]));
 mockStore.dispatch(setInfoModalOpened({key:'generateNotifications',value:true}));
 jest.mocked(getAllChildrenDetails).mockResolvedValue([]);
 jest.mocked(userRealmCommon.openRealm).mockResolvedValue({objects:()=>[]} as any);
 mount();await settle();
 expect(mockStore.getState().notificationData.notifications).toEqual([]);
 expect(mockStore.getState().utilsData.generateNotifications).toBe(false);
});


test('full generation reserves identifiers produced for earlier siblings in the same refresh',async()=>{
 const children=[mockChild,{...mockChild,uuid:'b'}];
 jest.mocked(getAllChildrenDetails).mockResolvedValue(children);
 jest.mocked(userRealmCommon.openRealm).mockResolvedValue({objects:()=>children} as any);
 jest.mocked(createAllLocalNotificatoins).mockImplementation(async(child:any,...args:any[])=>{
  const existing=args[9];const used=new Set(existing.flatMap((row:any)=>row.data.map((item:any)=>item.notiid)));
  let id=34773989;while(used.has(id))id++;
  return {key:child.uuid,data:[{...mockDesired[0],childUuid:child.uuid,notiid:id}]};
 });
 mockStore.dispatch(setAllLocalNotificationGenerateType({generateFlag:true,generateType:'add',childuuid:'all'}));
 mount();await settle();
 const ids=mockStore.getState().notificationData.localNotifications.flatMap((row:any)=>row.data.map((item:any)=>item.notiid));
 expect(ids).toHaveLength(2);expect(new Set(ids).size).toBe(2);
 expect(LocalNotifications.replaceAutomaticNotificationSchedule).toHaveBeenLastCalledWith(expect.arrayContaining([expect.objectContaining({id:34773989}),expect.objectContaining({id:34773990})]));
});


test('real Romanian multi-child generation remains unique under repeated colliding random outputs',async()=>{
 const taxonomy=require('../../instances/bebbo/assets/offlinecontent/taxonomies').taxonomydata['ro-ro'][0].allData;
 const vaccines=require('../../instances/bebbo/assets/offlinecontent/vaccineData').vaccineData['ro-ro'];
 const health=require('../../instances/bebbo/assets/offlinecontent/healthCheckupsData').healthCheckupsData['ro-ro'];
 const config=require('../../instances').appConfig;
 Object.assign(config,{oneMonthDays:30,twoMonthDays:60,threeeMonthDays:90,afterDays:5,beforeDays:6,maxPeriodDays:2920});
 const birth=new Date(Date.now()-14*86400000).toISOString();
 const children=['a','b'].map(uuid=>({uuid,childName:uuid,birthDate:birth,isPremature:'false',taxonomyData:taxonomy.child_age.find((row:any)=>row.days_from<=14&&row.days_to>=14),measures:[],reminders:[]}));
 jest.mocked(getAllChildrenDetails).mockResolvedValue(children);
 jest.mocked(userRealmCommon.openRealm).mockResolvedValue({objects:()=>children} as any);
 const actual=jest.requireActual('../../services/notificationService').createAllLocalNotificatoins;
 const random=jest.spyOn(Math,'random').mockReturnValueOnce(0.27526654976783926).mockReturnValue(0.27526655386236154);
 try {
  jest.mocked(createAllLocalNotificatoins).mockImplementation((child:any,...args:any[])=>actual(child,taxonomy.child_age,true,true,true,(key:string)=>key,vaccines,taxonomy.growth_period,health,vaccines,args[9]));
  mockStore.dispatch(setAllLocalNotificationGenerateType({generateFlag:true,generateType:'add',childuuid:'all'}));
  mount();await settle();
  const records=mockStore.getState().notificationData.localNotifications;
  const ids=records.flatMap((row:any)=>row.data.map((item:any)=>item.notiid));
  expect(records.every((row:any)=>row.data.length>0)).toBe(true);
  expect(ids.length).toBeGreaterThan(55);expect(new Set(ids).size).toBe(ids.length);
 } finally {random.mockRestore();Object.keys(config).forEach(key=>delete config[key]);}
});
