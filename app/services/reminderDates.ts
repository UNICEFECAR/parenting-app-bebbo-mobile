import {DateTime} from 'luxon';

/** The date picker supplies the day; the time picker supplies the clock. */
export function reminderDateTime(date: number, time: number): DateTime {
  const day = DateTime.fromMillis(date), clock = DateTime.fromMillis(time);
  if (!day.isValid || !clock.isValid) return !day.isValid ? day : clock;
  return day.set({hour: clock.hour, minute: clock.minute, second: clock.second, millisecond: 0});
}

export function reminderSchedule(reminder: any): {appointment: DateTime; alert: DateTime} | undefined {
  if (!['reminderDate', 'reminderTime', 'reminderDateDefined', 'reminderTimeDefined'].every(key => Number.isSafeInteger(reminder[key]))) return;
  const appointment = reminderDateTime(reminder.reminderDate, reminder.reminderTime);
  const alert = reminderDateTime(reminder.reminderDateDefined, reminder.reminderTimeDefined);
  if (appointment.isValid && alert.isValid && alert.toMillis() < appointment.toMillis()) return {appointment, alert};
}

export function nextFutureReminder(reminders: any[], type: string, now = Date.now()): any {
  return (reminders ?? []).filter(reminder => reminder.reminderType === type &&
    Number.isSafeInteger(reminder.reminderDate) && Number.isSafeInteger(reminder.reminderTime))
    .map(reminder => ({reminder, time: reminderDateTime(reminder.reminderDate, reminder.reminderTime).toMillis()}))
    .filter(item => item.time > now).sort((a, b) => a.time - b.time)[0]?.reminder;
}
