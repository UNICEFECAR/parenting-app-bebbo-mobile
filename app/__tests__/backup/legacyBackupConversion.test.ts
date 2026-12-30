import * as RNFS from '@dr.pogodin/react-native-fs';
jest.mock('../../../App',()=>({store:{getState:jest.fn()}}));
jest.mock('@dr.pogodin/react-native-fs',()=>({exists:jest.fn().mockResolvedValue(false)}));
jest.mock('react-native-permissions',()=>({requestNotifications:jest.fn()}));
jest.mock('uuid',()=>({v4:()=> 'converted-measure'}));
jest.mock('../../instances',()=>({appConfig:{}}));
jest.mock('../../database/dbquery/dataRealmCommon',()=>({dataRealmCommon:{}}));
jest.mock('../../redux/sagaMiddleware/sagaSlice',()=>({receiveAPIFailure:jest.fn()}));
jest.mock('../../services/childCRUD',()=>({isFutureDate:jest.fn(()=>false)}));
jest.mock('../../services/LocalNotifications',()=>({__esModule:true,default:{}}));
jest.mock('@app-types/types',()=>({CHILDREN_PATH:'/children/'}));
import {getChild} from '../../services/Utils';
import {validateBackupChildren} from '../../services/backupFormat';
import {isFutureDate} from '../../services/childCRUD';
import {DateTime, Settings} from 'luxon';
const child={uuid:'one',childName:'Synthetic',gender:40,birthDate:'2024-01-01T00:00:00Z',createdAt:'2024-01-01T00:00:00Z',updatedAt:'2024-01-01T00:00:00Z',reminders:[],favoriteadvices:[],favoritegames:[]};
test.each([
  ['', '', '', ''],
  [null, null, '', ''],
  ['85', '', '85.00', ''],
  ['', '12000', '', '12.00'],
])('legacy vaccination/partial measurement remains restorable (%s / %s)',async(length,weight,height,expectedWeight)=>{
  const restored=await getChild({...child,measures:JSON.stringify([{uuid:'old',length,weight,didChildGetVaccines:true,vaccineIds:[5],measurementPlace:'doctor',doctorComment:'Synthetic record'}])},[]);
  const measure=restored.measures[0];
  expect(measure.height).toBe(height);expect(measure.weight).toBe(expectedWeight);expect(measure.isChildMeasured).toBe(false);
  expect(measure.vaccineIds).toBe('[{"uuid":5}]');expect(measure.doctorComment).toBe('Synthetic record');expect(measure.measurementPlace).toBe(0);
  expect(measure).not.toHaveProperty('length');
  expect(() => validateBackupChildren([restored], true)).not.toThrow();
});
test('current array-format measurements retain their stored units and fields',async()=>{
  const measures=[{uuid:'current',weight:'12',height:'85',isChildMeasured:true,didChildGetVaccines:false,measurementPlace:0}];
  const restored=await getChild({...child,measures},[]);expect(restored.measures).toEqual(measures);
  expect(() => validateBackupChildren([restored], true)).not.toThrow();
});

test('a complete historical measurement passes restore validation after its existing unit conversion', async () => {
  const restored = await getChild({...child, measures: JSON.stringify([{
    length: '50.5', weight: '3500', didChildGetVaccines: false, measurementPlace: 'doctor',
  }])}, []);
  expect(restored.measures[0]).toMatchObject({height: '50.50', weight: '3.50', isChildMeasured: true, measurementPlace: 0});
  expect(() => validateBackupChildren([restored], true)).not.toThrow();
});

test('a past-due pregnancy retains its explicitly stored expected-child flag',async()=>{
  const restored=await getChild({...child,measures:[],isExpected:'true'},[]);expect(restored.isExpected).toBe('true');
});
test('an explicit born-child flag is not overwritten by a date-based guess',async()=>{
  jest.mocked(isFutureDate).mockReturnValueOnce(true);
  const restored=await getChild({...child,measures:[],isExpected:'false'},[]);expect(restored.isExpected).toBe('false');
});
test('legacy boolean profile flags are normalised without losing their meaning',async()=>{
  const restored=await getChild({...child,measures:[],isExpected:true,isPremature:true,autoChild:true},[]);
  expect(restored).toMatchObject({isExpected:'true',isPremature:'true',autoChild:'true'});
});

test('failed backup conversion preserves the error for recovery without logging private file paths', async () => {
  const failure = new Error('Cannot read /children/private-child-photo.jpg for Synthetic Child');
  jest.mocked(RNFS.exists).mockRejectedValueOnce(failure);
  const logged = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  try {
    await expect(getChild({...child, measures: []}, [])).rejects.toBe(failure);
    expect(logged).toHaveBeenCalledTimes(1);
    const detail = logged.mock.calls[0][1] as Error;
    expect(detail.message).toBe('Application operation failed');
    expect(detail.stack).not.toMatch(/private-child-photo|Synthetic Child|\/children\//);
  } finally { logged.mockRestore(); }
});

test.each([[706,40], ['711',41], ['boy',40], [41,41], [0,0]])('maps known source gender %s into the target taxonomy', async (gender,expected) => {
  const target = [{unique_name:'girl',id:41},{unique_name:'boy',id:40}];
  expect((await getChild({...child,gender,measures:[]},target)).gender).toBe(expected);
});


test.each([
  [false, 3.5, 40, '3.5', '40'],
  [false, 0, 0, '0', '0'],
  [false, null, undefined, '', ''],
  [true, 3.5, 40, '3.5', '40'],
  [true, 0, 0, '0', '0'],
  [true, null, null, '', ''],
])('normalises measurement values without changing units or source data (JSON: %s, %s/%s)', async (json, weight, height, expectedWeight, expectedHeight) => {
  const measure = Object.freeze({uuid: 'current', weight, height, doctorComment: 'Keep this'});
  const measures = Object.freeze([measure]);
  const restored = await getChild({...child, measures: json ? JSON.stringify(measures) : measures}, []);
  expect(restored.measures[0]).toMatchObject({weight: expectedWeight, height: expectedHeight, doctorComment: 'Keep this'});
  if (!json) expect(restored.measures[0]).toEqual({...measure, weight: expectedWeight, height: expectedHeight});
  expect(restored.measures[0]).not.toBe(measure);
  expect(measure.weight).toBe(weight);
  expect(measure.height).toBe(height);
});

test.each([true, {}, [], NaN, Infinity])('rejects invalid measurement values during conversion (%j)', async weight => {
  await expect(getChild({...child, measures: [{uuid: 'bad', weight, height: '40'}]}, [])).rejects.toThrow('invalid measurement values');
});


test.each([[42], {}, true])('malformed legacy length is rejected rather than coerced (%j)', async length => {
  await expect(getChild({...child, measures: JSON.stringify([{length, weight: 3500, didChildGetVaccines:false}])}, [])).rejects.toThrow('invalid measurement values');
});

 test.each([['4O','3500'],['40,5','3500'],['40','3500xx']])('malformed legacy measurement %s/%s is rejected without prefix conversion',async(length,weight)=>{
  await expect(getChild({...child,measures:JSON.stringify([{length,weight,didChildGetVaccines:false,measurementPlace:'doctor'}])},[])).rejects.toThrow('invalid measurement values');
 });

test.each([true,false])('rejects malformed nonlegacy-unit values in either measurement representation (JSON: %s)', async json => {
  for(const [weight,height] of [['3.5xx','40'],['3.5','4O'],['3.5','40,5']]){
    const measures=[{uuid:'m',weight,height,isChildMeasured:true,didChildGetVaccines:false,measurementPlace:0}];
    await expect(getChild({...child,measures:json?JSON.stringify(measures):measures},[])).rejects.toThrow('invalid measurement values');
  }
});
test('historical empty-string reminders become an empty list',async()=>{
  expect((await getChild({...child,measures:[],reminders:''},[])).reminders).toEqual([]);
});

const validAlarm = {uuid:'alarm',reminderType:'healthCheckup',
  reminderDate:1700000000000,reminderTime:1700000060000,
  reminderDateDefined:1700000000000,reminderTimeDefined:1700000000000};
test.each([
  {format:'historical JSON',reminders:JSON.stringify([{uuid:'alarm',date:'1700000000000',time:'1700000060000'}])},
  {format:'current JSON',reminders:JSON.stringify([validAlarm])},
  {format:'current array',reminders:[validAlarm]},
])('valid $format reminders retain alarm values through normalized validation',async({reminders})=>{
  const restored=await getChild({...child,measures:[],reminders},[]);
  expect(restored.reminders).toEqual([validAlarm]);
  expect(()=>validateBackupChildren([restored],true)).not.toThrow();
});

test.each(['historical JSON','current JSON','current array'])('midnight fallback alert uses the preceding day (%s)',async format=>{
  const zone=Settings.defaultZone;Settings.defaultZone='Africa/Nairobi';
  try {
    const date=DateTime.fromISO('2027-01-15T00:00:00').toMillis();
    const time=DateTime.fromISO('2000-01-01T00:00:00').toMillis();
    const reminder={uuid:'midnight',reminderType:'healthCheckup',reminderDate:date,reminderTime:time};
    const reminders=format==='historical JSON'?JSON.stringify([{uuid:'midnight',date,time}]):format==='current JSON'?JSON.stringify([reminder]):[reminder];
    const restored=await getChild({...child,measures:[],reminders},[]);
    const expected=DateTime.fromISO('2027-01-14T23:59:00').toMillis();
    expect(restored.reminders[0]).toMatchObject({reminderDate:date,reminderTime:time,reminderDateDefined:expected,reminderTimeDefined:expected});
  } finally {Settings.defaultZone=zone;}
});

test.each(['', ' ', null, undefined])('blank historical reminder time %j is skipped while a valid alarm is retained',async time=>{
  const input={...child,measures:[],reminders:JSON.stringify([validAlarm,{uuid:'bad',date:1700000000000,time}])};
  expect(()=>validateBackupChildren([input])).not.toThrow();
  const restored=await getChild(input,[]);
  expect(restored.reminders).toEqual([validAlarm]);
});
test('an empty reminder ID is filtered before duplicate checks without rejecting the profile',async()=>{
  const input={...child,measures:[],reminders:JSON.stringify([validAlarm,{...validAlarm,uuid:''}])};
  expect(()=>validateBackupChildren([input])).not.toThrow();
  expect((await getChild(input,[])).reminders).toEqual([validAlarm]);
});
test('an explicitly stored zero clock timestamp is not treated as a blank value',async()=>{
  const restored=await getChild({...child,measures:[],reminders:JSON.stringify([{uuid:'zero-clock',date:1700000000000,time:0}])},[]);
  expect(restored.reminders).toHaveLength(1);expect(restored.reminders[0].reminderTime).toBe(0);
});
test.each(['reminderDateDefined','reminderTimeDefined'])('an incomplete alert pair derives both fallback fields together (missing %s)',async key=>{
  const date=DateTime.local(2027,1,15,0,0).toMillis();
  const reminder:any={...validAlarm,reminderDate:date,reminderTime:date,reminderDateDefined:date,reminderTimeDefined:date};delete reminder[key];
  const restored=await getChild({...child,measures:[],reminders:[reminder]},[]);
  const expected=DateTime.fromMillis(date).minus({minutes:1}).toMillis();
  expect(restored.reminders[0]).toMatchObject({reminderDateDefined:expected,reminderTimeDefined:expected});
});

test.each(['reminderDate','reminderTime','reminderDateDefined','reminderTimeDefined'])(
  'out-of-range %s is skipped without rejecting the child or a usable alarm', async key => {
    for (const value of [Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER]) {
      const input={...child,measures:[],reminders:[validAlarm,{...validAlarm,uuid:'invalid-date',[key]:value}]};
      expect(()=>validateBackupChildren([input])).not.toThrow();
      const restored=await getChild(input,[]);
      expect(restored.reminders).toEqual([validAlarm]);
      expect(()=>validateBackupChildren([restored],true)).not.toThrow();
    }
  },
);

test('an explicit custom alert on a different day remains unchanged',async()=>{
  const appointment=DateTime.local(2027,1,15,0,0).toMillis();
  const alert=DateTime.local(2027,1,12,9,30).toMillis();
  const reminder={...validAlarm,reminderDate:appointment,reminderTime:appointment,reminderDateDefined:alert,reminderTimeDefined:alert};
  const restored=await getChild({...child,measures:[],reminders:[reminder]},[]);
  expect(restored.reminders).toEqual([reminder]);
});


test.each([false,true])('unsupported reminder types are skipped before duplicate-ID checks (same ID: %s)',async sameId=>{
  const reminder={...validAlarm,uuid:sameId?validAlarm.uuid:'unsupported',reminderType:'check'};
  const input={...child,measures:[],reminders:[reminder,validAlarm]};
  expect(()=>validateBackupChildren([input])).not.toThrow();
  expect((await getChild(input,[])).reminders).toEqual([validAlarm]);
});


test.each([true,false])('chronologically invalid reminders are skipped before duplicate checks (same ID: %s)',async sameId=>{
  const invalid={...validAlarm,uuid:sameId?validAlarm.uuid:'bad-order',reminderDateDefined:validAlarm.reminderDate+86400000,reminderTimeDefined:validAlarm.reminderTime};
  const input={...child,measures:[],reminders:[invalid,validAlarm]};
  expect(()=>validateBackupChildren([input])).not.toThrow();
  expect((await getChild(input,[])).reminders).toEqual([validAlarm]);
});
