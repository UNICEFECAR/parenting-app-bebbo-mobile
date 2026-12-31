jest.mock('../../services/reminderRepair',()=>({markAutomaticRepairRequired:jest.fn().mockResolvedValue(undefined)}));
import {addChild, getAllChildren, getAllChildrenDetails, getTaxonomyData} from '../../services/childCRUD';
import {userRealmCommon} from '../../database/dbquery/userRealmCommon';
import {dataRealmCommon} from '../../database/dbquery/dataRealmCommon';
import getAllDataToStore from '../../assets/translations/appOfflineData/getDataToStore';
import LocalNotifications from '../../services/LocalNotifications';
import {returnToScreen} from '../../navigation/returnToScreen';

jest.mock('uuid', () => ({v4: () => 'new-id'}));
jest.mock('../../instances', () => ({appConfig: {apiConfig:{articles:'/articles'}}}));
let mockNotificationRows:any[]=[];
jest.mock('../../../App', () => ({store: {getState: () => ({selectedCountry: {languageCode: 'en'}, notificationData: {notifications: mockNotificationRows}})}}));
jest.mock('../../assets/translations/appOfflineData/getDataToStore', () => ({__esModule: true, default: jest.fn()}));
jest.mock('../../database/dbquery/userRealmCommon', () => ({userRealmCommon: {getData: jest.fn(), getFilteredData: jest.fn(), updateChild: jest.fn(), deleteNestedMeasures: jest.fn(), deleteNestedReminders: jest.fn()}}));
jest.mock('../../database/dbquery/dataRealmCommon', () => ({dataRealmCommon: {getFilteredData: jest.fn(), updateSettings: jest.fn()}}));
jest.mock('../../redux/reducers/childSlice', () => ({setActiveChildData: (payload: any) => ({type: 'active', payload}), setAllChildData: (payload: any) => ({type: 'list', payload})}));
jest.mock('../../redux/reducers/notificationSlice', () => ({setAllNotificationData: (payload: any) => ({type: 'notificationData', payload}), setAllLocalNotificationGenerateType: (payload: any) => ({type: 'notifications', payload})}));
jest.mock('../../redux/reducers/utilsSlice', () => ({setInfoModalOpened: (payload: any) => ({type: 'modal', payload})}));
jest.mock('../../redux/reducers/variableSlice', () => ({}));
jest.mock('../../navigation/returnToScreen', () => ({returnToScreen: jest.fn()}));
jest.mock('../../services/LocalNotifications', () => ({__esModule:true,default:{cancelReminderLocalNotification:jest.fn().mockResolvedValue(undefined)}}));
jest.mock('../../services/EventSyncService', () => ({logEvent: jest.fn().mockResolvedValue(undefined)}));
jest.mock('../../services/firebaseAnalytics', () => ({setUserProperties: jest.fn()}));
jest.mock('../../services/Utils', () => ({isPregnancy: () => false}));
jest.mock('../../services/profileDeletion', () => ({}));

const child = {uuid: 'active', childName: 'Updated name', gender: 41, birthDate: '2024-11-12', createdAt: '2024-11-12', isPremature: 'false'};
const ages = [{id: 1, name: 'Child', days_from: 0, days_to: 10000, age_bracket:[1]}];
let actions: any[];
const dispatch = (action: any) => actions.push(action);
beforeEach(() => {
  jest.clearAllMocks(); jest.mocked(returnToScreen).mockReset(); actions = []; mockNotificationRows=[];
  jest.mocked(userRealmCommon.getData).mockResolvedValue([{...child}] as any);
  jest.mocked(userRealmCommon.getFilteredData).mockResolvedValue([{...child}] as any);
  jest.mocked(userRealmCommon.updateChild).mockResolvedValue([{...child}] as any);
  jest.mocked(dataRealmCommon.getFilteredData).mockImplementation(async (_schema: any, query: any) =>
    [{value: query.includes('currentActiveChildId') ? 'active' : 'mother'}] as any);
  jest.mocked(getAllDataToStore).mockImplementation(() => new Promise(() => {}));
});

test('saved name and gender reach the list and active profile before navigation even when article loading is pending', async () => {
  jest.mocked(returnToScreen).mockImplementation(() => {
    expect(actions.find(action => action.type === 'active').payload).toMatchObject(child);
    expect(actions.find(action => action.type === 'list').payload[0]).toMatchObject(child);
  });
  await addChild('en', true, 2, [{...child}], dispatch, {}, ages);
  expect(returnToScreen).toHaveBeenCalledTimes(1);
});

test('a normal profile refresh publishes every child before waiting for article content', async () => {
  jest.mocked(userRealmCommon.getData).mockResolvedValue([{...child, uuid: 'sibling'}, {...child}] as any);
  let finish!: () => void;
  jest.mocked(getAllDataToStore).mockImplementation(() => new Promise(resolve => {finish = () => resolve('success');}));
  const refresh = getAllChildren(dispatch, ages, 0);
  for (let i = 0; i < 30; i++) await Promise.resolve();
  expect(actions.find(action => action.type === 'active').payload.uuid).toBe('active');
  expect(actions.find(action => action.type === 'list').payload).toHaveLength(2);
  finish();
  await refresh;
});

test('failed writes do not publish an edited profile or navigate away', async () => {
  const alert = jest.spyOn(require('react-native').Alert, 'alert').mockImplementation(() => {});
  jest.mocked(userRealmCommon.updateChild).mockResolvedValue([] as any);
  await addChild('en', true, 2, [{...child}], dispatch, {}, ages);
  expect(actions).toEqual([]);
  expect(returnToScreen).not.toHaveBeenCalled();
  alert.mockRestore();
});


test.each([true,false])('birth-date editing cancels only expired appointments and preserves future sibling alarms (DOB changed: %s)',async changed=>{
  const now=Date.now();
  const alarm=(uuid:string,offset:number)=>({uuid,reminderType:'vaccine',reminderDate:now+offset,reminderTime:now+offset,reminderDateDefined:now+offset-60000,reminderTimeDefined:now+offset-60000});
  const history=[{uuid:'future',type:'vcr',subtype:'start',subtypeid:'original',isDeleted:true,isRead:true}];
  mockNotificationRows=[{childuuid:'active',reminderNotis:history,lastgwperiodid:1,gwcdnotis:[{type:'gw'}]}];
  const old={...child,reminders:[alarm('past',-86400000),alarm('future',86400000)]};
  const sibling={...child,uuid:'sibling',reminders:[alarm('sibling-future',172800000)]};
  const alarms=new Set(['manual:active:past','manual:active:future','manual:sibling:sibling-future']);
  jest.mocked(LocalNotifications.cancelReminderLocalNotification).mockImplementation(async(id:any)=>{alarms.delete(id);});
  jest.mocked(userRealmCommon.getFilteredData).mockResolvedValue([old] as any);
  jest.mocked(userRealmCommon.getData).mockResolvedValue([old,sibling] as any);
  jest.mocked(userRealmCommon.deleteNestedReminders).mockImplementation(async()=>{old.reminders=old.reminders.filter(r=>r.uuid!=='past');return old.reminders as any;});
  jest.mocked(dataRealmCommon.getFilteredData).mockResolvedValue([] as any);
  const navigation={navigate:jest.fn()};
  await addChild('en',true,2,[{...child,birthDate:changed?'2024-11-13':child.birthDate}],dispatch,navigation,ages);
  expect(alarms.has('manual:active:future')).toBe(true);
  expect(alarms.has('manual:sibling:sibling-future')).toBe(true);
  expect(LocalNotifications.cancelReminderLocalNotification).toHaveBeenCalledTimes(changed?1:0);
  if(changed){
    expect(actions.find(action=>action.type==='notificationData').payload[0]).toEqual({childuuid:'active',reminderNotis:history});
    expect(alarms.has('manual:active:past')).toBe(false);
    expect(old.reminders.map(r=>r.uuid)).toEqual(['future']);
    expect(navigation.navigate).toHaveBeenCalledWith('LoadingScreen',expect.objectContaining({prevPage:'AddEditChild'}));
  }
});


test('notification profile lookup propagates unavailable storage and distinguishes verified zero children',async()=>{
 jest.mocked(userRealmCommon.getData).mockRejectedValueOnce(new Error('user database unavailable'));
 await expect(getAllChildrenDetails(dispatch,ages,1,true)).rejects.toThrow('user database unavailable');
 expect(userRealmCommon.getData).toHaveBeenLastCalledWith(expect.objectContaining({name:'ChildEntity'}),true);
 jest.mocked(userRealmCommon.getData).mockResolvedValueOnce([]);
 await expect(getAllChildrenDetails(dispatch,ages,1,true)).resolves.toEqual([]);
});


test('two premature profiles receive isolated corrected-age taxonomy data',async()=>{
 jest.useFakeTimers().setSystemTime(new Date('2027-01-01T00:00:00Z'));
 try {
  const age=require('../../instances/bebbo/assets/offlinecontent/taxonomies').taxonomydata['ro-ro'][0].allData.child_age;
  const before=JSON.stringify(age);
  const [a,b]=await Promise.all([getTaxonomyData(1,'2026-10-18',age,'2026-12-21','true'),getTaxonomyData(1,'2026-10-20',age,'2026-11-29','true')]);
  expect(String(a.prematureTaxonomyId)).toBe('43');expect(String(b.prematureTaxonomyId)).toBe('44');
  expect(a).not.toBe(b);expect(JSON.stringify(age)).toBe(before);
 }finally{jest.useRealTimers();}
});

test.each([
 ['false',undefined,'true','2024-12-20'],
 ['true','2024-12-20','false','2024-12-20'],
 ['true','2024-12-20','true','2024-12-25'],
])('changing prematurity/planned term (%s %s to %s %s) preserves other history',async(oldPremature,oldPlanned,newPremature,newPlanned)=>{
 const old={...child,isPremature:oldPremature,plannedTermDate:oldPlanned,reminders:[]};
 mockNotificationRows=[{childuuid:'active',lastgwperiodid:1,gwcdnotis:[{type:'cd',isDeleted:true},{type:'gw',isRead:true}],vcnotis:[{type:'vc',isDeleted:true}],hcnotis:[],reminderNotis:[{uuid:'manual',isDeleted:true}]}];
 jest.mocked(userRealmCommon.getFilteredData).mockResolvedValue([old] as any);
 await addChild('en',true,2,[{...child,isPremature:newPremature,plannedTermDate:newPlanned}],dispatch,{},ages);
 const reset=actions.find(action=>action.type==='notificationData')?.payload[0];
 expect(reset?.gwcdnotis).toEqual([{type:'gw',isRead:true}]);
 expect(reset?.vcnotis).toEqual(mockNotificationRows[0].vcnotis);expect(reset?.reminderNotis).toEqual(mockNotificationRows[0].reminderNotis);
 expect(userRealmCommon.deleteNestedMeasures).not.toHaveBeenCalled();expect(userRealmCommon.deleteNestedReminders).not.toHaveBeenCalled();
});
