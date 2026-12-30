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
  const disabledTypes = [...(!flags.growthEnabled ? ['gw'] : []),
    ...(!flags.developmentEnabled ? ['cd'] : []), ...(!flags.vchcEnabled ? ['vc', 'hc', 'vcr', 'hcr'] : [])];
  await LocalNotifications.prepareChildReminderRestore(children.map(child => child.uuid), [], fullRestore, disabledTypes);
  dispatch(setAllNotificationData(children.map(child => {
    const previous = input.history.find(row => row.childuuid === child.uuid);
    const future = (rows: any[], enabled: boolean) => rows.map(item => !enabled && Number(new Date(item.notificationDate)) > Date.now() ? {...item, isDeleted: true} : item);
    if (fullRestore) return {childuuid: child.uuid,
      reminderNotis: getChildReminderNotifications(child, previous?.reminderNotis ?? [], flags.vchcEnabled)};
    return {...previous, childuuid: child.uuid,
      gwcdnotis: (previous?.gwcdnotis ?? []).map((item: any) => future([item], item.type === 'gw' ? flags.growthEnabled : flags.developmentEnabled)[0]),
      vcnotis: future(previous?.vcnotis ?? [], flags.vchcEnabled), hcnotis: future(previous?.hcnotis ?? [], flags.vchcEnabled),
      reminderNotis: getChildReminderNotifications(child, previous?.reminderNotis ?? [], flags.vchcEnabled)};
  })));
  if (fullRestore) {
    // Old automatic identifiers must not survive alongside their replacements.
    dispatch(setAllLocalNotificationData([]));
    dispatch(setAllScheduledLocalNotificationData([]));
    dispatch(setInfoModalOpened({key: 'generateNotifications', value: true}));
    dispatch(setAllLocalNotificationGenerateType({generateFlag: true, generateType: 'add', childuuid: 'all'}));
  }
  await input.flush();
  // Native outages must not prevent committed preferences/history from updating.
  await restoreSavedReminders(children, flags.vchcEnabled, input.t, input.formatDate, input.formatTime);
}
