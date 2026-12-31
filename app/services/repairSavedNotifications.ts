import {type AutomaticHistoryReset, automaticRepairToken, markAutomaticRepairRequired, pendingReminderDeletions, completeReminderDeletions} from './reminderRepair';
import LocalNotifications from './LocalNotifications';
import {restoreSavedReminders} from './restoreSavedReminders';
import {getChildReminderNotifications} from './reminderNotifications';
import {setAllNotificationData, setAllLocalNotificationData, setAllScheduledLocalNotificationData, setAllLocalNotificationGenerateType} from '../redux/reducers/notificationSlice';
import {setInfoModalOpened} from '../redux/reducers/utilsSlice';
import type {BackupPreferences} from './backupRuntime';

type Input = {children: any[]; flags: BackupPreferences; history: any[]; dispatch: (action: any) => any;
  flush: () => Promise<void>; t: (key: string, values?: any) => any;
  formatDate: (value: any) => string; formatTime: (value: any) => string};

/** Reconcile from committed profiles, not a possibly stale notification cache. */
export async function repairSavedNotifications(input: Input, fullRestore = false): Promise<void> {
  const {children, flags, dispatch} = input;
  if (fullRestore && !(await automaticRepairToken())) await markAutomaticRepairRequired();
  const automatic = await automaticRepairToken();
  const rebuildAutomatic = fullRestore || Boolean(automatic);
  const resetChildren: AutomaticHistoryReset[] = automatic ? JSON.parse(automatic).resetChildren : [];
  const deletions = await pendingReminderDeletions();
  const disabledTypes = [...(!flags.growthEnabled ? ['gw'] : []),
    ...(!flags.developmentEnabled ? ['cd'] : []), ...(!flags.vchcEnabled ? ['vc', 'hc', 'vcr', 'hcr'] : [])];
  // Routine startup/profile repair keeps eligible alarms until their replacement
  // is durable. Full backup replacement still retires the previous dataset.
  await LocalNotifications.prepareChildReminderRestore(children.map(child => child.uuid), [], fullRestore, disabledTypes);
  dispatch(setAllNotificationData(children.map(child => {
    const previous = input.history.find(row => row.childuuid === child.uuid);
    const reminderHistory = (previous?.reminderNotis ?? []).filter((item: any) => !deletions.some(deletion =>
      deletion.childUuid === child.uuid && deletion.reminderUuid === item.uuid &&
      !(child.reminders ?? []).some((reminder: any) => reminder.uuid === item.uuid)));
    const future = (rows: any[], enabled: boolean) => rows.map(item => Number(new Date(item.notificationDate)) > Date.now() ? {...item, isDeleted: !enabled} : item);
    const reset = resetChildren.filter(item => item.uuid === child.uuid &&
      (!item.birthDate || Number(new Date(item.birthDate)) === Number(new Date(child.birthDate))) &&
      (!item.developmentOnly || (String(child.isPremature ?? 'false') === item.isPremature &&
        (child.plannedTermDate ? new Date(child.plannedTermDate).toISOString() : null) === item.plannedTermDate)));
    if (fullRestore || reset.some(item => !item.developmentOnly)) return {childuuid: child.uuid,
      reminderNotis: getChildReminderNotifications(child, reminderHistory, flags.vchcEnabled, true)};
    return {...previous, childuuid: child.uuid,
      gwcdnotis: (previous?.gwcdnotis ?? []).filter((item: any) => !reset.length || item.type !== 'cd').map((item: any) => future([item], item.type === 'gw' ? flags.growthEnabled : flags.developmentEnabled)[0]),
      vcnotis: future(previous?.vcnotis ?? [], flags.vchcEnabled), hcnotis: future(previous?.hcnotis ?? [], flags.vchcEnabled),
      reminderNotis: getChildReminderNotifications(child, reminderHistory, flags.vchcEnabled, true)};
  })));
  if (rebuildAutomatic) {
    // Old automatic identifiers must not survive alongside their replacements.
    dispatch(setAllLocalNotificationData([]));
    dispatch(setAllScheduledLocalNotificationData([]));
    dispatch(setInfoModalOpened({key: 'generateNotifications', value: true}));
    dispatch(setAllLocalNotificationGenerateType({generateFlag: true, generateType: 'add', childuuid: 'all'}));
  }
  await input.flush();
  await completeReminderDeletions(deletions);
  // Native outages must not prevent committed preferences/history from updating.
  await restoreSavedReminders(children, flags.vchcEnabled, input.t, input.formatDate, input.formatTime);
}
