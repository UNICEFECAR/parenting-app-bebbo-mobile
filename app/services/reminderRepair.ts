import {dataRealmCommon} from '../database/dbquery/dataRealmCommon';
export const REMINDER_REPAIR = '__backup_reminder_repair_v1';

/** Persist intent before a profile/appointment mutation; startup rebuilds from Realm. */
export async function markReminderRepairRequired(): Promise<void> {
  const realm = await dataRealmCommon.openRealm();
  if (!realm) throw new Error('Reminder repair storage unavailable');
  realm.write(() => {
    const rows = realm.objects<any>('ConfigSettings').filtered('key == $0', REMINDER_REPAIR);
    if (rows.length) return; // Preserve a pending full-restore repair.
    realm.create('ConfigSettings', {key: REMINDER_REPAIR, value: 'manual', createdAt: new Date(), updatedAt: new Date()});
  });
}

// These are local recovery records, never portable backup fields.
export const AUTOMATIC_REPAIR = '__automatic_notification_repair_v1';
const REMINDER_DELETIONS = '__reminder_deletions_v1';
export async function automaticRepairToken(): Promise<string | undefined> {
  const realm = await dataRealmCommon.openRealm();
  if (!realm) throw new Error('Notification repair storage unavailable');
  return realm.objects<any>('ConfigSettings').filtered('key == $0', AUTOMATIC_REPAIR)[0]?.value;
}
export type AutomaticHistoryReset = {uuid: string; birthDate?: string; developmentOnly?: boolean; isPremature?: string; plannedTermDate?: string | null};
export async function markAutomaticRepairRequired(childUuid?: string, resetHistory = false, birthDate?: string,
  development?: Omit<AutomaticHistoryReset, 'uuid' | 'birthDate'>): Promise<void> {
  const realm = await dataRealmCommon.openRealm();
  if (!realm) throw new Error('Notification repair storage unavailable');
  realm.write(() => {
    const rows = realm.objects<any>('ConfigSettings').filtered('key == $0', AUTOMATIC_REPAIR);
    const resetChildren: AutomaticHistoryReset[] = rows[0]?.value ? JSON.parse(rows[0].value).resetChildren : [];
    if (childUuid && resetHistory) resetChildren.push({uuid: childUuid, birthDate, ...development});
    realm.delete(rows);
    realm.create('ConfigSettings', {key: AUTOMATIC_REPAIR, value: JSON.stringify({token: `${Date.now()}:${Math.random()}`, resetChildren}), createdAt: new Date(), updatedAt: new Date()});
  });
}
/** An older scheduling job must never clear a newer profile edit's repair. */
export async function completeAutomaticRepair(token: string | undefined): Promise<void> {
  if (!token) return;
  const realm = await dataRealmCommon.openRealm();
  if (!realm) throw new Error('Notification repair storage unavailable');
  realm.write(() => {
    const rows = realm.objects<any>('ConfigSettings').filtered('key == $0', AUTOMATIC_REPAIR);
    if (rows[0]?.value === token) realm.delete(rows);
  });
}
export type ReminderDeletion = {childUuid: string; reminderUuid: string};
export async function pendingReminderDeletions(): Promise<ReminderDeletion[]> {
  const realm = await dataRealmCommon.openRealm();
  if (!realm) throw new Error('Reminder repair storage unavailable');
  const value = realm.objects<any>('ConfigSettings').filtered('key == $0', REMINDER_DELETIONS)[0]?.value;
  return value ? JSON.parse(value) : [];
}
export async function markReminderDeletionRequired(childUuid: string, reminderUuid: string): Promise<void> {
  await markReminderRepairRequired();
  const realm = await dataRealmCommon.openRealm();
  if (!realm) throw new Error('Reminder repair storage unavailable');
  realm.write(() => {
    const rows = realm.objects<any>('ConfigSettings').filtered('key == $0', REMINDER_DELETIONS);
    const pending: ReminderDeletion[] = rows[0]?.value ? JSON.parse(rows[0].value) : [];
    if (!pending.some(item => item.childUuid === childUuid && item.reminderUuid === reminderUuid)) pending.push({childUuid, reminderUuid});
    realm.delete(rows);
    realm.create('ConfigSettings', {key: REMINDER_DELETIONS, value: JSON.stringify(pending), createdAt: new Date(), updatedAt: new Date()});
  });
}
export async function completeReminderDeletions(completed: ReminderDeletion[]): Promise<void> {
  if (!completed.length) return;
  const realm = await dataRealmCommon.openRealm();
  if (!realm) throw new Error('Reminder repair storage unavailable');
  realm.write(() => {
    const rows = realm.objects<any>('ConfigSettings').filtered('key == $0', REMINDER_DELETIONS);
    if (!rows[0]) return;
    const remaining = (JSON.parse(rows[0].value) as ReminderDeletion[]).filter(item => !completed.some(done => done.childUuid === item.childUuid && done.reminderUuid === item.reminderUuid));
    if (remaining.length) rows[0].value = JSON.stringify(remaining);
    else realm.delete(rows);
  });
}
