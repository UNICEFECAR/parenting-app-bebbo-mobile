import {DateTime} from 'luxon';
import LocalNotifications from './LocalNotifications';
import {isSupportedReminderType} from './backupFormat';
import {manualReminderId} from './manualReminderId';

// Manual appointments live in the child backup; automatic reminders do not
// include them. Rebuild their native alarms before completing a restore.
export async function restoreSavedReminders(
  children: any[], enabled: boolean, t: (key: string, values?: any) => any,
  formatDate: (value: any) => string, formatTime: (value: any) => string,
): Promise<void> {
  const reminders: any[] = [];
  if (enabled) {
    for (const child of children) {
      for (const reminder of child.reminders ?? []) {
        if (!isSupportedReminderType(reminder.reminderType) ||
          !DateTime.fromMillis(Number(reminder.reminderDate)).isValid ||
          !DateTime.fromMillis(Number(reminder.reminderTime)).isValid) continue;
        const clock = DateTime.fromMillis(Number(reminder.reminderTimeDefined));
        const day = DateTime.fromMillis(Number(reminder.reminderDateDefined));
        if (!day.isValid || !clock.isValid) continue;
        const alert = day.set({
          hour: clock.hour, minute: clock.minute, second: clock.second, millisecond: 0,
        });
        if (!alert.isValid || alert.toMillis() <= Date.now()) continue;
        const vaccine = reminder.reminderType === 'vaccine';
        reminders.push({
          id: manualReminderId(child.uuid, reminder.uuid), timestamp: alert.toMillis(), title: t('remindersAlertTitle'),
          body: t(vaccine ? 'vcrNoti2' : 'hcrNoti2', {
            reminderDateTime: `${formatDate(reminder.reminderDate)},${formatTime(reminder.reminderTime)}`,
          }),
          data: {notitype: vaccine ? 'vcr' : 'hcr', uuid: child.uuid},
        });
      }
    }
  }
  await LocalNotifications.replaceSavedChildReminders(reminders);
}
