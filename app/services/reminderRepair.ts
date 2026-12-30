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
