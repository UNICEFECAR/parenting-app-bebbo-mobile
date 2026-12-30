import {userRealmCommon} from '../database/dbquery/userRealmCommon';
import {dataRealmCommon} from '../database/dbquery/dataRealmCommon';
import {backupRuntime, BackupPreferences} from './backupRuntime';
import {cleanupRestorePhotos, photoPath, preferenceKeys, validatePreferences} from './backupSnapshot';
import {normaliseBackupReminders, validateBackupChildren} from './backupFormat';
import * as RNFS from '@dr.pogodin/react-native-fs';
import LocalNotifications from './LocalNotifications';
import {REMINDER_REPAIR} from './reminderRepair';
const JOURNAL = '__backup_restore_v1';
type State = {children: any[]; settings: Record<string,string>; preferences: BackupPreferences};
type Journal = {version: 1; direction: 'forward' | 'rollback'; before: State; after: State};
let recovering: Promise<void> | undefined;
export function readPortableSettings(realm: any): Record<string,string> {
  const out: Record<string,string> = {};
  for (const key of preferenceKeys) {
    const row = realm.objects('ConfigSettings').filtered('key == $0',key)[0];
    if (row) out[key] = row.value;
  }
  return out;
}
function writeJournal(realm: any, journal: Journal) {
  realm.write(()=>{
    realm.delete(realm.objects('ConfigSettings').filtered('key == $0', JOURNAL));
    realm.create('ConfigSettings',{key:JOURNAL,value:JSON.stringify(journal),createdAt:new Date(),updatedAt:new Date()});
  });
}
export async function commitPortableRestore(children: any[], settings: Record<string,string>, preferences: BackupPreferences): Promise<void> {
  // Reject malformed input before creating durable recovery work.
  children = children.map(child => ({...child, reminders: normaliseBackupReminders(child.reminders)}));
  validateBackupChildren(children, true);
  validatePreferences(settings, preferences);
  const user = await userRealmCommon.openRealm(), data = await dataRealmCommon.openRealm();
  if (!user || !data) throw new Error('Restore storage unavailable');
  if (data.objects('ConfigSettings').filtered('key == $0', JOURNAL).length) throw new Error('An interrupted restore must finish first');
  const before: State = {children: JSON.parse(JSON.stringify(user.objects('ChildEntity'))),settings:readPortableSettings(data),preferences:backupRuntime().flags()};
  writeJournal(data,{version:1,direction:'forward',before,after:{children,settings,preferences}});
  try {await recoverPendingBackup();}
  catch {backupRuntime().recoveryRequired(); throw new Error('Restore interrupted: retry recovery or keep the previous data');}
}
function stateChildren(children: any[], source: 'backup' | 'local-snapshot'): any[] {
  children = children.map(child => ({...child, reminders: normaliseBackupReminders(child.reminders)}));
  if (children.length) validateBackupChildren(children, true, source);
  return children.map(c=>{
    const child = {...c};
    for (const key of ['birthDate','plannedTermDate','createdAt','updatedAt']) if (child[key]!=null) {child[key]=new Date(child[key]); if(!Number.isFinite(child[key].getTime()))throw new Error('Invalid recovery date');}
    return child;
  });
}
/** Durable roll-forward journal: preparing it never deletes the previous dataset. */
export async function recoverPendingBackup(rollback = false): Promise<void> {
  if (recovering) return recovering;
  recovering = (async()=>{
    const data = await dataRealmCommon.openRealm();
    if (!data) throw new Error('Restore storage unavailable');
    const row = data.objects<{key:string;value:string}>('ConfigSettings').filtered('key == $0',JOURNAL)[0];
    if (!row) {
      const user = await userRealmCommon.openRealm();
      if (user) {
        const children = JSON.parse(JSON.stringify(user.objects('ChildEntity')));
        // Also repair profiles restored by an earlier app run/version.
        try {
          const pendingRepair = data.objects<{key: string}>('ConfigSettings').filtered('key == $0', REMINDER_REPAIR).length > 0;
          const repairRequired = backupRuntime().repairReminders ? false :
            await LocalNotifications.restoreChildReminderNotifications(children.map((child: any) => child.uuid));
          const repair = data.objects<{value: string}>('ConfigSettings').filtered('key == $0', REMINDER_REPAIR)[0];
          if (repair?.value === '1' || !backupRuntime().repairReminders && (pendingRepair || repairRequired)) {
            await backupRuntime().regenerateReminders();
          } else if (backupRuntime().repairReminders) {
            // Realm is authoritative on every startup, even if an old queue write
            // failed before a repair indicator could be updated.
            await backupRuntime().repairReminders!();
          }
          data.write(() => data.delete(data.objects('ConfigSettings').filtered('key == $0', REMINDER_REPAIR)));
        } catch {
          // Without a restore journal the saved profiles are already committed.
          // Retry reminder repair next launch; it must not lock users in recovery.
          console.warn('Startup reminder repair deferred');
        }
        await cleanupRestorePhotos(children).catch(()=>{});
      }
      return;
    }
    const j: Journal = JSON.parse(row.value);
    if (j.version !== 1 || !['forward','rollback'].includes(j.direction)) throw new Error('Restore recovery journal is invalid');
    const direction = rollback ? 'rollback' : j.direction;
    const target = direction==='rollback' ? j.before : j.after;
    validatePreferences(target.settings,target.preferences);
    const children = stateChildren(target.children, direction === 'rollback' ? 'local-snapshot' : 'backup');
    for (const c of children) if (direction !== 'rollback' && c.photoUri && !(await RNFS.exists(photoPath(c.photoUri)))) throw new Error('A restored photo is unavailable');
    const user: any = await userRealmCommon.openRealm(); if(!user)throw new Error('Restore storage unavailable');
    // Validate the chosen target before making that recovery direction durable.
    if (direction !== j.direction) {j.direction=direction; writeJournal(data,j);}
    user.write(()=>{user.deleteAll(); children.forEach(c=>user.create('ChildEntity',c,'modified'));});
    // Persist Redux before clearing the journal. If this fails, replay on restart.
    await backupRuntime().applyFlags(target.preferences);
    // Keep the journal until reminder eligibility is persisted too. Rollback
    // uses its own committed profiles, never the abandoned restore selection.
    const childIds = children.map(child => child.uuid);
    const removedIds = [...new Set([...j.before.children, ...j.after.children]
      .map(child => child.uuid).filter(id => !childIds.includes(id)))];
    await LocalNotifications.prepareChildReminderRestore(childIds, removedIds);
    data.write(()=>{
      for (const key of preferenceKeys) {
        data.delete(data.objects('ConfigSettings').filtered('key == $0',key));
        if (Object.prototype.hasOwnProperty.call(target.settings,key)) data.create('ConfigSettings',{key,value:target.settings[key],createdAt:new Date(),updatedAt:new Date()});
      }
      // This repair marker commits with the profile settings. A process exit or
      // scheduler failure can retry alarms without replaying profile restoration.
      data.delete(data.objects('ConfigSettings').filtered('key == $0', REMINDER_REPAIR));
      data.create('ConfigSettings', {key: REMINDER_REPAIR, value: '1', createdAt: new Date(), updatedAt: new Date()});
      data.delete(data.objects('ConfigSettings').filtered('key == $0',JOURNAL));
    });
    try {
      await backupRuntime().regenerateReminders();
      data.write(() => data.delete(data.objects('ConfigSettings').filtered('key == $0', REMINDER_REPAIR)));
    } catch {
      // Profiles, settings, deletion protection and desired alarm cleanup are
      // committed. A channel/scheduling failure must not lock the restored app.
      console.warn('Restored profiles available; reminder scheduling deferred');
    }
    // Failed orphan cleanup is retried on startup, never reverses a committed restore.
    await cleanupRestorePhotos(children).catch(()=>{});
  })().finally(()=>{recovering=undefined;});
  return recovering;
}

/** Preparation failures have no journal and may safely discard unreferenced staging files. */
export async function cleanupUnjournaledBackupPhotos(): Promise<void> {
  const data = await dataRealmCommon.openRealm(), user = await userRealmCommon.openRealm();
  if (!data || !user || data.objects('ConfigSettings').filtered('key == $0',JOURNAL).length) return;
  await cleanupRestorePhotos(JSON.parse(JSON.stringify(user.objects('ChildEntity'))));
}
