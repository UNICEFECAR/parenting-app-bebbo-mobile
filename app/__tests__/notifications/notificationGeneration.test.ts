
import {mergeAutomaticNotificationHistory} from '../../services/notificationHistory';
import {createAllLocalNotificatoins, getVCNotis, getChildNotification, getNextChildNotification, isPeriodsMovedAhead} from '../../services/notificationService';

jest.mock('../../instances', () => ({appConfig: {oneMonthDays: 30, threeeMonthDays: 90, twoMonthDays: 60, afterDays: 1, beforeDays: 5, maxPeriodDays: 3650}}));
jest.mock('uuid', () => ({v4: () => 'uuid'}));
jest.mock('../../services/childCRUD', () => ({
  isFutureDateTime: (value: any) => Number(new Date(value)) > Date.now(),
  isFutureDate: (value: any) => Number(new Date(value)) > Date.now(),
  getCurrentChildAgeInDays: (value: number) => Math.max(0, Math.round((Date.now() - value) / 86400000)),
}));
const ages = [{id: 900, days_from: 0, days_to: 30, name: 'first'}, {id: 100, days_from: 31, days_to: 60, name: 'next'}];
const child = {uuid: 'saved', childName: 'Child', birthDate: '2025-01-01T00:00:00Z', plannedTermDate: '2025-01-01T00:00:00Z', taxonomyData: {id: 900}, measures: []};
const generate = (record: any = child, groups: any = [], ageData: any = ages, vaccines = false) =>
  createAllLocalNotificatoins(record, ageData, true, false, vaccines, (key: string) => key, [], [], [], [], groups).data;
beforeEach(() => {jest.useFakeTimers(); jest.setSystemTime(new Date('2025-01-01T00:00:00Z'));});
afterEach(() => {jest.useRealTimers(); jest.restoreAllMocks();});

test('future developmental periods follow chronological age, not Drupal ID order', () => {
  expect(generate().length).toBe(4);
});

test('notification planning does not mutate shared taxonomy order', () => {
  const input = Object.freeze([...ages].reverse());
  expect(() => generate(child, [], input)).not.toThrow();
});

test('corrected developmental dates use the planned date, not the premature taxonomy ID', () => {
  const record = {...child, plannedTermDate: '2025-01-21T00:00:00Z', taxonomyData: {id: 900, prematureTaxonomyId: 900}};
  const notifications = generate(record);
  expect(notifications.length).toBe(4);
  expect(notifications[0].notiDate.toISODate()).toBe('2025-01-23');
});

test('profiles without a planned-term date still get developmental reminders', () => {
  expect(generate({...child, plannedTermDate: undefined}).length).toBe(4);
});

test('IDs are unique within the newly generated batch', () => {
  jest.spyOn(Math, 'random').mockReturnValue(0);
  const notifications = generate();
  expect(new Set(notifications.map((item: any) => item.notiid)).size).toBe(notifications.length);
});

test('a collision with an existing notification returns a valid replacement ID', () => {
  jest.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValue(0.1);
  const notifications = generate(child, [{key: 'other-child', data: [{notiid: '10000000'}]}]);
  expect(notifications.every((item: any) => Number.isInteger(item.notiid))).toBe(true);
  expect(notifications.some((item: any) => item.notiid === 10000000)).toBe(false);
});

test('empty vaccine catalogues remain a valid notification planning state', () => {
  expect(getVCNotis([], [], child)).toEqual([]);
  expect(() => generate(child, [], ages, true)).not.toThrow();
});


describe('in-app developmental notification dates', () => {
  const currentChild = (overrides: any = {}) => ({...child, isPremature: 'true',
    plannedTermDate: '2025-01-21T00:00:00Z', taxonomyData: {...ages[1], prematureTaxonomyId: 900}, ...overrides});
  const inbox = (record: any, growth = true, development = true) =>
    getChildNotification(record, ages, [], [], [], growth, development, true).gwcdnotis;
  test('active corrected-age taxonomy uses the planned date for development and birth date for growth', () => {
    const messages = inbox(currentChild());
    expect(messages.filter((item: any) => item.type === 'cd').map((item: any) => item.notificationDate.toISODate()))
      .toEqual(['2025-01-23', '2025-02-15']);
    expect(messages.find((item: any) => item.type === 'gw').notificationDate.toISODate()).toBe('2025-03-01');
    const local = generate(currentChild());
    expect(local.slice(0, 2).map((item: any) => item.notiDate.toISODate()))
      .toEqual(messages.filter((item: any) => item.type === 'cd').map((item: any) => item.notificationDate.toISODate()));
  });
  test.each([
    {isPremature: 'false', taxonomyData: ages[0]},
    {isPremature: 'true', taxonomyData: {...ages[0], prematureTaxonomyId: null}},
    {plannedTermDate: undefined, taxonomyData: {...ages[0], prematureTaxonomyId: 900}},
  ])('birth date remains the fallback without an active correction and usable planned date (%j)', overrides => {
    expect(inbox(currentChild(overrides)).filter((item: any) => item.type === 'cd')[0].notificationDate.toISODate())
      .toBe('2025-01-03');
  });
  test('later in-app updates calculate corrected age from the planned date and produce current-year messages', () => {
    jest.setSystemTime(new Date('2025-02-22T00:00:00Z'));
    const record = currentChild({taxonomyData: {...ages[1], prematureTaxonomyId: 100}});
    const result = getNextChildNotification(900, 0, 0, record, ages, [], [], [], true, true, true);
    const messages = result.gwcdnotis.filter((item: any) => item.type === 'cd');
    expect(messages.map((item: any) => item.notificationDate.toISODate())).toEqual(['2025-02-22', '2025-03-17']);
    expect(result.lastgwperiodid).toBe(100);
  });
  test('existing development and growth switches still suppress their respective messages', () => {
    expect(inbox(currentChild(), false, false).every((item: any) => item.isDeleted)).toBe(true);
  });
});


describe('calendar and corrected-age regression cases',()=>{
 const taxonomy=require('../../instances/bebbo/assets/offlinecontent/taxonomies').taxonomydata;
 const vaccines=require('../../instances/bebbo/assets/offlinecontent/vaccineData').vaccineData;
 const health=require('../../instances/bebbo/assets/offlinecontent/healthCheckupsData').healthCheckupsData;
 const record=(language:string,birth:string,planned?:string)=>{
  const age=taxonomy[language][0].allData.child_age;
  const days=Math.round((Date.now()-Number(new Date(birth)))/86400000);
  const corrected=planned?Math.round((Date.now()-Number(new Date(planned)))/86400000):days;
  const current=age.find((row:any)=>row.days_from<=days&&row.days_to>=days);
  const cd=age.find((row:any)=>row.days_from<=corrected&&row.days_to>=corrected);
  return {...child,birthDate:birth,plannedTermDate:planned,isPremature:planned?'true':'false',taxonomyData:{...current,prematureTaxonomyId:planned?cd?.id:null}};
 };
 const initial=(language:string,c:any)=>getChildNotification(c,taxonomy[language][0].allData.child_age,health[language],vaccines[language],taxonomy[language][0].allData.growth_period,true,true,true);
 const next=(language:string,c:any,previous:any)=>getNextChildNotification(previous.lastgwperiodid,previous.lastvcperiodid,previous.lasthcperiodid,c,taxonomy[language][0].allData.child_age,health[language],vaccines[language],taxonomy[language][0].allData.growth_period,true,true,true,previous);
 test.each(['gr-el','sk'])('enters the first vaccination period after starting before the calendar in %s',language=>{
  if(!taxonomy[language])throw new Error('Check language fixture '+language);
  jest.setSystemTime(new Date('2027-01-01T00:00:00Z'));
  const first=initial(language,record(language,'2026-12-03T00:00:00Z'));
  expect(first.lastvcperiodid).toBe(0);
  jest.setSystemTime(new Date('2027-02-06T00:00:00Z'));
  expect(next(language,record(language,'2026-12-03T00:00:00Z'),first).vcnotis.length).toBeGreaterThan(0);
 });
 test('adjacent Romanian vaccination and health periods do not overlap at their boundary',()=>{
  jest.setSystemTime(new Date('2027-01-01T00:00:00Z'));
  const c=record('ro-ro','2026-01-01T00:00:00Z'),first=initial('ro-ro',c);
  expect(first.vcnotis).toHaveLength(1);expect(first.hcnotis).toHaveLength(1);
  jest.setSystemTime(new Date('2027-01-02T00:00:00Z'));
  const later=next('ro-ro',record('ro-ro',c.birthDate),first);
  expect(later.vcnotis).toHaveLength(0);expect(later.hcnotis).toHaveLength(0);
 });
 test('development uses corrected labels and catches up distinct periods after long absences',()=>{
  let previous:any;
  for(const date of ['2027-01-05','2027-02-06','2027-03-05','2027-06-10']) {
   jest.setSystemTime(new Date(date+'T00:00:00Z'));
   const c=record('ro-ro','2026-10-20T00:00:00Z','2026-11-29T00:00:00Z');
   const batch=previous?next('ro-ro',c,previous):initial('ro-ro',c);
   if(!previous){
    expect(batch.gwcdnotis.filter((row:any)=>row.type==='cd').every((row:any)=>String(row.growth_period)===String(c.taxonomyData.prematureTaxonomyId))).toBe(true);
   }
   const messages=batch.gwcdnotis.filter((row:any)=>row.type==='cd');
   expect(new Set(messages.map((row:any)=>[row.title,row.days_from,row.days_to,String(row.notificationDate)].join(':'))).size).toBe(messages.length);
   for(const message of messages){
    const period=taxonomy['ro-ro'][0].allData.child_age.find((row:any)=>String(row.id)===String(message.growth_period));
    expect(message.periodName).toBe(period.name);
    expect(message.days_from).toBeGreaterThanOrEqual(Number(period.days_from));
    expect(message.days_to).toBeLessThanOrEqual(Number(period.days_to));
   }
   previous={...batch,gwcdnotis:mergeAutomaticNotificationHistory(batch.gwcdnotis,previous?.gwcdnotis??[])};
  }
 });
 test('corrected-age advancement is detected even when chronological period has not changed',()=>{
  jest.setSystemTime(new Date('2027-01-01T00:00:00Z'));
  const c=record('ro-ro','2026-10-18T00:00:00Z','2026-12-21T00:00:00Z');
  const previous=initial('ro-ro',c);
  jest.setSystemTime(new Date('2027-01-25T00:00:00Z'));
  const updated=record('ro-ro',c.birthDate,c.plannedTermDate);
  expect(isPeriodsMovedAhead(taxonomy['ro-ro'][0].allData.child_age,previous,updated,vaccines['ro-ro'],taxonomy['ro-ro'][0].allData.growth_period,health['ro-ro'])).toBe(true);
  expect(next('ro-ro',updated,previous).gwcdnotis.some((row:any)=>row.type==='cd'&&String(row.growth_period)===String(updated.taxonomyData.prematureTaxonomyId))).toBe(true);
 });
 test('enabled future messages are not hidden by historical cutoffs',()=>{
  jest.setSystemTime(new Date('2027-01-01T00:00:00Z'));
  const messages=initial('ro-ro',record('ro-ro','2026-10-20T00:00:00Z')).gwcdnotis;
  expect(messages.filter((row:any)=>Number(new Date(row.notificationDate))>Date.now()).every((row:any)=>!row.isDeleted)).toBe(true);
 });
});


test('both calendars enter from zero and catch up each missed non-overlapping period once',()=>{
 const periods=[{id:20,name:'first',vaccination_opens:63},{id:10,name:'second',vaccination_opens:90}];
 const appointments=[{growth_period:20,title:'first'},{growth_period:10,title:'second'}];
 const c={...child,taxonomyData:ages[0]};
 jest.setSystemTime(new Date('2025-01-15T00:00:00Z'));
 const first=getChildNotification(c,ages,appointments,appointments,periods,true,true,true);
 expect(first.lastvcperiodid).toBe(0);expect(first.lasthcperiodid).toBe(0);
 jest.setSystemTime(new Date('2025-04-03T00:00:00Z'));
 const batch=getNextChildNotification(first.lastgwperiodid,0,0,c,ages,appointments,appointments,periods,true,true,true,first);
 expect(batch.vcnotis.map((row:any)=>row.growth_period)).toEqual([20,10]);
 expect(batch.hcnotis.map((row:any)=>row.growth_period)).toEqual([20,10]);
 expect(batch.lastvcperiodid).toBe(10);expect(batch.lasthcperiodid).toBe(10);
});

test('health calendar generation accepts frozen shared input without mutation',()=>{
 const periods=[{id:20,name:'first',vaccination_opens:63},{id:10,name:'second',vaccination_opens:90}];
 const appointments=Object.freeze([Object.freeze({growth_period:10,title:'second'}),Object.freeze({growth_period:20,title:'first'})]);
 expect(()=>getChildNotification({...child,taxonomyData:ages[0]},ages,appointments,[],periods,true,true,true)).not.toThrow();
});


test('growth inbox dates match scheduled growth alerts at the three-month period boundary',()=>{
 const period={id:1,name:'three months',days_from:1,days_to:91};
 const c={...child,taxonomyData:period};
 const inbox=getChildNotification(c,[period],[],[],[],true,true,true).gwcdnotis.filter((row:any)=>row.type==='gw');
 const alarms=createAllLocalNotificatoins(c,[period],true,true,true,(key:string)=>key,[],[],[],[],[]).data.filter((row:any)=>row.type==='gw');
 expect(inbox.map((row:any)=>row.notificationDate.toISODate())).toEqual(alarms.map((row:any)=>row.notiDate.toISODate()));
});


test('repairing an existing development label preserves past visibility when the category is disabled',()=>{
 const c={...child,taxonomyData:ages[0]};
 const previous={lastgwperiodid:900,gwcdnotis:[{type:'cd',title:'cdNoti1',growth_period:900,periodName:'old label',days_from:0,days_to:30,notificationDate:Date.now()-1000,isRead:true,isDeleted:false}]};
 const next=getNextChildNotification(900,0,0,c,ages,[],[],[],true,false,true,previous);
 expect(next.gwcdnotis).toContainEqual(expect.objectContaining({periodName:'first',isRead:true,isDeleted:false}));
});
