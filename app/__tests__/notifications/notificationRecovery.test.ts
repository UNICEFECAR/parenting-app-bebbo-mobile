/** @jest-environment-options {"customExportConditions":["node","node-addons"]} */
import notificationReducer, {requestStartupNotificationGeneration, removeChildNotificationData, toggleNotificationFlags, setAllNotificationData} from '../../redux/reducers/notificationSlice';
import {repairSavedNotifications} from '../../services/repairSavedNotifications';
import {AUTOMATIC_REPAIR, automaticRepairToken, markAutomaticRepairRequired, completeAutomaticRepair, markReminderDeletionRequired, pendingReminderDeletions} from '../../services/reminderRepair';
import {completeReminderDeletions} from '../../services/reminderRepair';
import {userRealmCommon} from '../../database/dbquery/userRealmCommon';
import {openUserRealm} from '../../database/config/dbConfig';
import {ChildEntitySchema} from '../../database/schema/ChildDataSchema';
import {dataRealmCommon} from '../../database/dbquery/dataRealmCommon';
import LocalNotifications from '../../services/LocalNotifications';

jest.mock('../../services/childCRUD',()=>({getDiffinDays:jest.fn()}));
jest.mock('../../database/config/dbConfig',()=>({openUserRealm:jest.fn(),deleteUserRealm:jest.fn()}));
jest.mock('../../instances',()=>({appConfig:{}}));
jest.mock('uuid',()=>({v4:()=>String(Math.random())}));
jest.mock('../../database/dbquery/dataRealmCommon',()=>({dataRealmCommon:{openRealm:jest.fn()}}));
jest.mock('../../services/LocalNotifications',()=>({__esModule:true,default:{prepareChildReminderRestore:jest.fn(),replaceSavedChildReminders:jest.fn()}}));
let rows:any[], state:any;
const flags={growthEnabled:true,developmentEnabled:true,vchcEnabled:true};
const reminder=()=>{const time=Date.now()+3600000;return {uuid:'visit',reminderType:'vaccine',reminderDate:time,reminderTime:time,reminderDateDefined:time-60000,reminderTimeDefined:time-60000};};
const child=()=>({uuid:'a',birthDate:'2024-01-01',reminders:[reminder()]});
const dispatch=(action:any)=>{state=notificationReducer(state,action);};
const input=(children=[child()])=>({children,flags,history:state.notifications,dispatch,flush:jest.fn(async()=>{}),t:(key:string)=>key,formatDate:String,formatTime:String});
beforeEach(()=>{
 jest.clearAllMocks();userRealmCommon.realm=null;rows=[];state=notificationReducer(undefined,{type:'init'});
 const realm={objects:()=>({filtered:(_query:string,key:string)=>rows.filter(row=>row.key===key)}),write:(work:()=>void)=>work(),create:(_schema:string,row:any)=>rows.push({...row}),delete:(deleted:any[])=>{rows=rows.filter(row=>!deleted.includes(row));}};
 jest.mocked(dataRealmCommon.openRealm).mockResolvedValue(realm as any);
 jest.mocked(LocalNotifications.prepareChildReminderRestore).mockResolvedValue(undefined);
 jest.mocked(LocalNotifications.replaceSavedChildReminders).mockResolvedValue(undefined);
});

test('startup preserves a pending full-generation request and regenerates an unexpectedly empty collection',()=>{
 const pending={generateFlag:true,generateType:'add',childuuid:'all'};
 state={...state,localNotificationGenerateType:pending};
 dispatch(requestStartupNotificationGeneration());expect(state.localNotificationGenerateType).toEqual(pending);
 state={...state,localNotificationGenerateType:{...pending,generateFlag:false}};
 dispatch(requestStartupNotificationGeneration());expect(state.localNotificationGenerateType).toEqual(pending);
});

test('automatic intent survives deferred native work and only its own completed schedule can clear it',async()=>{
 await markAutomaticRepairRequired('a',true);const first=await automaticRepairToken();
 await repairSavedNotifications(input());
 expect(await automaticRepairToken()).toBe(first);
 expect(state.localNotificationGenerateType).toEqual({generateFlag:true,generateType:'add',childuuid:'all'});
 await markAutomaticRepairRequired('b',true);const newer=await automaticRepairToken();
 await completeAutomaticRepair(first);expect(await automaticRepairToken()).toBe(newer);
 await completeAutomaticRepair(newer);expect(await automaticRepairToken()).toBeUndefined();
});

test('an interrupted profile edit regenerates alarms while preserving sibling and name-only notification history',async()=>{
 const history=[{childuuid:'a',lastgwperiodid:1,gwcdnotis:[{isRead:true,isDeleted:true}],reminderNotis:[]},{childuuid:'b',lastgwperiodid:2,gwcdnotis:[{isRead:true,isDeleted:true}],reminderNotis:[]}];
 state={...state,notifications:history};
 await markAutomaticRepairRequired('a',false);
 await repairSavedNotifications(input([child(),{...child(),uuid:'b'}]));
 expect(state.notifications.map((row:any)=>row.gwcdnotis)).toEqual(history.map(row=>row.gwcdnotis));
 await markAutomaticRepairRequired('a',true);
 await repairSavedNotifications(input([child(),{...child(),uuid:'b'}]));
 expect(state.notifications[0].gwcdnotis).toBeUndefined();
 expect(state.notifications[1].gwcdnotis).toEqual(history[1].gwcdnotis);
 expect(LocalNotifications.prepareChildReminderRestore).toHaveBeenLastCalledWith(['a','b'],[],false,[]);
});

test('full restore enables future reminder messages without reviving dismissed history',async()=>{
 await repairSavedNotifications(input());
 const original=state.notifications[0].reminderNotis;
 state={...state,notifications:[{childuuid:'a',reminderNotis:original.map((item:any)=>({...item,isDeleted:true,isRead:true}))}]};
 const work=input();
 jest.mocked(LocalNotifications.replaceSavedChildReminders).mockRejectedValueOnce(new Error('native outage'));
 await expect(repairSavedNotifications(work,true)).rejects.toThrow('native outage');
 const messages=state.notifications[0].reminderNotis;
 expect(messages.find((item:any)=>item.subtype==='start').isDeleted).toBe(true);
 expect(messages.filter((item:any)=>item.subtype!=='start').every((item:any)=>!item.isDeleted)).toBe(true);
 expect(work.flush).toHaveBeenCalled();expect(rows.some(row=>row.key===AUTOMATIC_REPAIR)).toBe(true);
});

test('deletion intent removes interrupted deletion history while preserving naturally expired appointments',async()=>{
 await repairSavedNotifications(input());
 const original=state.notifications[0].reminderNotis;
 const old={...original.find((item:any)=>item.subtype==='start'),uuid:'naturally-expired',notificationDate:new Date(Date.now()-60000).toISOString()};
 state={...state,notifications:[{childuuid:'a',reminderNotis:[...original,old]}]};
 await markReminderDeletionRequired('a','visit');
 const empty={...child(),reminders:[]};
 const work=input([empty]);work.flush.mockRejectedValueOnce(new Error('persistence failed'));
 await expect(repairSavedNotifications(work)).rejects.toThrow('persistence failed');
 expect(await pendingReminderDeletions()).toHaveLength(1);
 await repairSavedNotifications(input([empty]));
 expect(state.notifications[0].reminderNotis.map((item:any)=>item.uuid)).toEqual(['naturally-expired']);
 expect(await pendingReminderDeletions()).toEqual([]);
});

test('a failed appointment deletion does not remove its still-committed history',async()=>{
 await repairSavedNotifications(input());
 await markReminderDeletionRequired('a','visit');
 await repairSavedNotifications(input());
 expect(state.notifications[0].reminderNotis.some((item:any)=>item.uuid==='visit')).toBe(true);
});

test('confirmed child deletion releases both Redux collections without touching sibling history',()=>{
 state={...state,notifications:[{childuuid:'a'},{childuuid:'b'}],localNotifications:[{key:'a',data:[{notiid:1}]},{key:'b',data:[{notiid:2}]}],scheduledlocalNotifications:[{notiid:1},{notiid:2}]};
 dispatch(removeChildNotificationData('a'));
 expect(state.notifications).toEqual([{childuuid:'b'}]);expect(state.localNotifications).toEqual([{key:'b',data:[{notiid:2}]}]);expect(state.scheduledlocalNotifications).toEqual([{notiid:2}]);
});

test('a failed birth-date write does not discard history for the previously committed profile',async()=>{
 const history={childuuid:'a',lastgwperiodid:1,gwcdnotis:[{isRead:true,isDeleted:true}],reminderNotis:[]};
 state={...state,notifications:[history]};
 await markAutomaticRepairRequired('a',true,'2024-02-01T00:00:00.000Z');
 // The profile write failed, so Realm still contains its original January date.
 await repairSavedNotifications(input());
 expect(state.notifications[0].gwcdnotis).toEqual(history.gwcdnotis);
});


test('a failed explicit deletion cannot later erase naturally expired history',async()=>{
 await repairSavedNotifications(input());
 const original=state.notifications[0].reminderNotis;
 await markReminderDeletionRequired('a','visit');
 jest.mocked(openUserRealm).mockResolvedValueOnce(undefined);
 const discard=()=>completeReminderDeletions([{childUuid:'a',reminderUuid:'visit'}]);
 await expect((userRealmCommon.deleteChildReminders as any)(ChildEntitySchema,{uuid:'visit'},'uuid == "a"',discard)).resolves.toBeNull();
 expect(await pendingReminderDeletions()).toEqual([]);
 const clock=jest.spyOn(Date,'now').mockReturnValue(Date.now()+7200000);
 try {
  await repairSavedNotifications(input([{...child(),reminders:[]}]));
  expect(state.notifications[0].reminderNotis.map((item:any)=>item.subtypeid)).toEqual(original.map((item:any)=>item.subtypeid));
 } finally {clock.mockRestore();}
});

test.each([false,true])('deletion intent is cleared only when the Realm write did not commit (committed: %s)',async committed=>{
 await markReminderDeletionRequired('a','visit');
 const discard=()=>completeReminderDeletions([{childUuid:'a',reminderUuid:'visit'}]);
 const row={get reminders():any[]{throw new Error('result unavailable');}};
 const realm={objects:()=>({filtered:()=>[row]}),write:(_work:()=>void)=>{if(!committed)throw new Error('transaction rolled back');}};
 jest.mocked(openUserRealm).mockResolvedValueOnce(realm as any);
 await expect(userRealmCommon.deleteChildReminders(ChildEntitySchema,{uuid:'visit'},'uuid == "a"',discard)).resolves.toBeNull();
 expect(await pendingReminderDeletions()).toHaveLength(committed?1:0);
});


test.each(['open','query'])('strict notification profile reads report %s failures instead of an empty database',async failure=>{
 const realm={objects:()=>{throw new Error('query unavailable');}};
 jest.mocked(openUserRealm).mockResolvedValue((failure==='open'?undefined:realm) as any);
 await expect(userRealmCommon.getData(ChildEntitySchema,true)).rejects.toThrow();
 // Existing callers retain their previous optional-read behaviour.
 await expect(userRealmCommon.getData(ChildEntitySchema)).resolves.toEqual([]);
});

test('strict notification profile reads accept a successfully verified empty database',async()=>{
 jest.mocked(openUserRealm).mockResolvedValue({objects:()=>[]} as any);
 await expect(userRealmCommon.getData(ChildEntitySchema,true)).resolves.toEqual([]);
});


test('preference, pending regeneration and future visibility persist together before asynchronous reads',async()=>{
 await repairSavedNotifications(input());
 const dismissed=JSON.parse(JSON.stringify(state.notifications[0].reminderNotis.find((row:any)=>row.subtype==='start')));
 state={...state,localNotificationGenerateType:{generateFlag:false,generateType:'add',childuuid:'all'}};
 dispatch(toggleNotificationFlags({key:'vchcEnabled',value:false}));
 dispatch(toggleNotificationFlags({key:'vchcEnabled',value:true}));
 // Simulate the process closing immediately after the preference reducer.
 state=JSON.parse(JSON.stringify(state));
 expect(state.localNotificationGenerateType).toEqual({generateFlag:true,generateType:'add',childuuid:'all'});
 await repairSavedNotifications({...input(),flags:{...flags,vchcEnabled:state.vchcEnabled}});
 expect(state.notifications[0].reminderNotis.filter((row:any)=>row.subtype!=='start').every((row:any)=>!row.isDeleted)).toBe(true);
 expect(state.notifications[0].reminderNotis.find((row:any)=>row.subtype==='start')).toEqual(dismissed);
});


test('automatic history deduplication preserves dismissal and read flags across repeated regeneration',()=>{
 const message={type:'vc',title:'vcNoti1',growth_period:6532,days_from:365,days_to:1460,isRead:false,isDeleted:false};
 dispatch(setAllNotificationData([{childuuid:'a',vcnotis:[message,{...message,isRead:true,isDeleted:true}],hcnotis:[],gwcdnotis:[],reminderNotis:[]}]));
 expect(state.notifications[0].vcnotis).toEqual([{...message,isRead:true,isDeleted:true}]);
 dispatch(setAllNotificationData([{...state.notifications[0],vcnotis:[message,...state.notifications[0].vcnotis]}]));
 expect(state.notifications[0].vcnotis).toHaveLength(1);expect(state.notifications[0].vcnotis[0]).toMatchObject({isRead:true,isDeleted:true});
});

test.each([false,true])('interrupted prematurity-only edits reset development only after the intended profile commits (%s)',async committed=>{
 const current={...child(),isPremature:committed?'true':'false',plannedTermDate:committed?'2024-02-01':null};
 const history={childuuid:'a',lastgwperiodid:1,gwcdnotis:[{type:'gw',isRead:true},{type:'cd',isDeleted:true}],vcnotis:[{type:'vc',isDeleted:true}],reminderNotis:[]};
 state={...state,notifications:[history]};
 await markAutomaticRepairRequired('a',true,current.birthDate,{developmentOnly:true,isPremature:'true',plannedTermDate:'2024-02-01T00:00:00.000Z'});
 await repairSavedNotifications(input([current] as any));
 expect(state.notifications[0].gwcdnotis).toEqual(committed?[{type:'gw',isRead:true}]:history.gwcdnotis);
 expect(state.notifications[0].vcnotis).toEqual(history.vcnotis);
 expect(await automaticRepairToken()).toBeDefined();
});


test('ordinary startup reconciles enabled future visibility without reviving already-due dismissals',async()=>{
 await repairSavedNotifications(input());
 const reminders=state.notifications[0].reminderNotis.map((row:any)=>({...row,isRead:true,isDeleted:true}));
 state={...state,notifications:[{childuuid:'a',gwcdnotis:[{type:'gw',notificationDate:Date.now()+3600000,isDeleted:true},{type:'cd',notificationDate:Date.now()-60000,isDeleted:true}],reminderNotis:reminders}]};
 await repairSavedNotifications(input());
 expect(state.notifications[0].gwcdnotis.map((row:any)=>row.isDeleted)).toEqual([false,true]);
 expect(state.notifications[0].reminderNotis.find((row:any)=>row.subtype==='start').isDeleted).toBe(true);
 expect(state.notifications[0].reminderNotis.filter((row:any)=>row.subtype!=='start').every((row:any)=>!row.isDeleted&&row.isRead)).toBe(true);
});
