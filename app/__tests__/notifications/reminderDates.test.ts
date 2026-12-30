import {DateTime} from 'luxon';
import {nextFutureReminder, reminderSchedule} from '../../services/reminderDates';
const date=(day:number)=>DateTime.local(2027,1,day,12).toMillis();
const reminder=(uuid:string,day:number,type='healthCheckup')=>({uuid,reminderType:type,
  reminderDate:date(day),reminderTime:date(day),reminderDateDefined:date(day)-60000,reminderTimeDefined:date(day)-60000});
test('expired first records do not expose Add while a future appointment still exists',()=>{
  const reminders=[reminder('expired',2),reminder('later',15),reminder('next',10)];
  expect(nextFutureReminder(reminders,'healthCheckup',date(5)).uuid).toBe('next');
  expect(nextFutureReminder(reminders,'healthCheckup',date(11)).uuid).toBe('later');
  expect(nextFutureReminder(reminders,'healthCheckup',date(16))).toBeUndefined();
  expect(reminders.map(row=>row.uuid)).toEqual(['expired','later','next']);
});
test('legacy multiple records remain manageable in date order without selecting another type',()=>{
  const rows=[reminder('health',10),reminder('second',15,'vaccine'),reminder('first',10,'vaccine')];
  expect(nextFutureReminder(rows,'vaccine',date(5)).uuid).toBe('first');
  expect(nextFutureReminder(rows.filter(row=>row.uuid!=='first'),'vaccine',date(5)).uuid).toBe('second');
});
test('equal and reversed alert times are unusable while valid earlier alerts remain supported',()=>{
  const valid=reminder('valid',15);
  expect(reminderSchedule(valid)).toBeDefined();
  expect(reminderSchedule({...valid,reminderDateDefined:date(15),reminderTimeDefined:date(15)})).toBeUndefined();
  expect(reminderSchedule({...valid,reminderDateDefined:date(16),reminderTimeDefined:date(16)})).toBeUndefined();
});
