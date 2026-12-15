import {BACKUP_EXPORT_COMPLETED, BACKUP_RESTORE_COMPLETED} from '../assets/data/firebaseEvents';
import {requestBackupPassword, setBackupOperationBusy} from './backupPassword';
import {encryptProtectedBackup, decryptProtectedBackup, backupProtection, readUnprotectedBackup, backupUtf8Bytes, MAX_BACKUP_TEXT} from './protectedBackupCipher';
import {backupRuntime} from './backupRuntime';
import LocalNotifications from './LocalNotifications';
import {createSnapshot, validateSnapshot, stagePhotos, PortableSnapshot} from './backupSnapshot';
import {commitPortableRestore, readPortableSettings, cleanupUnjournaledBackupPhotos} from './backupRecovery';
import {logAnalyticsEvent} from './firebaseAnalytics';
import type {UpdateMode} from 'realm';
import {googleAuth} from './googleAuth';
import {googleDrive} from './googleDrive';
import * as RNFS from '@dr.pogodin/react-native-fs';
import {userRealmCommon} from '../database/dbquery/userRealmCommon';
import {appConfig} from '../instances';
import {dataRealmCommon} from '../database/dbquery/dataRealmCommon';
import {ConfigSettingsEntity, ConfigSettingsSchema} from '../database/schema/ConfigSettingsSchema';
import {getAllChildren, setActiveChild} from './childCRUD';
import {safeOpenRealm, safeDeleteRealm} from '../redux/reducers/realmSafe';
import {ChildEntitySchema} from '../database/schema/ChildDataSchema';
import {setInfoModalOpened} from '../redux/reducers/utilsSlice';
import {encryptBackup, decryptBackup} from './backupCipher';
import {encryptionsIVKey, encryptionsKey, legacyBackupReadKeys} from 'react-native-dotenv';
import {getChild} from './Utils';
import {openBackupDocument, saveBackupDocument} from './backupDocuments';
import {readLegacyBackup} from './readLegacyBackup';
import {validateBackupChildren} from './backupFormat';

// Preserve the IV normalisation used by historical local-file exports.
const backupIV = encryptionsIVKey?.replace("//:completeSettings = none", "");
let nextImport = 0;
const asError = (error: unknown): Error =>
  error instanceof Error ? error : new Error('Backup operation failed');

class Backup {
  private static instance: Backup;
  private operationRunning = false;

  static getInstance(): Backup {
    if (!Backup.instance) Backup.instance = new Backup();
    return Backup.instance;
  }

  private async exclusive<T>(work: () => Promise<T>): Promise<T> {
    if (this.operationRunning) throw new Error('Backup operation is already running');
    this.operationRunning = true;
    setBackupOperationBusy(true);
    try { return await work(); }
    finally { this.operationRunning = false; setBackupOperationBusy(false); }
  }

  public encryptData = async (text: string, key: string): Promise<{cipher: string}> => ({
    cipher: await encryptBackup(text, key),
  });

  public decryptData = (text: string, key: string): Promise<string> =>
    decryptBackup(text, key, backupIV);

  private async serializedUserData(): Promise<string | null> {
    const choice = await requestBackupPassword('create');
    if (choice.protection === 'cancel') return null;
    if (!(await userRealmCommon.openRealm())) throw new Error('Cannot open user data');
    const data = await dataRealmCommon.openRealm();
    if (!data) throw new Error('Cannot open preferences');
    const snapshot = await createSnapshot(await userRealmCommon.exportUserRealmDataToJson(), readPortableSettings(data), backupRuntime().flags(), backupRuntime().context());
    const text = JSON.stringify(snapshot);
    if (backupUtf8Bytes(text) > MAX_BACKUP_TEXT) throw new Error('Backup exceeds the supported size');
    return choice.protection === 'none'
      ? encryptBackup(text, encryptionsKey)
      : encryptProtectedBackup(text, choice.passphrase);
  }

  private async decodeJson(text: string): Promise<any> {
    const protection = backupProtection(text);
    if (protection === 'none') return validateSnapshot(JSON.parse(readUnprotectedBackup(text)));
    if (protection === 'passphrase') {
      const choice = await requestBackupPassword('unlock');
      if (choice.protection === 'cancel') throw new Error('loginCanceled');
      if (choice.protection !== 'passphrase') throw new Error('Unsupported or damaged backup');
      return validateSnapshot(JSON.parse(await decryptProtectedBackup(text, choice.passphrase)));
    }
    return readLegacyBackup(text, encryptionsKey, backupIV, legacyBackupReadKeys);
  }

  public async exportToFile(): Promise<boolean> {
    return this.exclusive(async () => {
      const cipher = await this.serializedUserData();
      if (cipher == null) return false;
      const saved = await saveBackupDocument(cipher);
      if (saved) void logAnalyticsEvent(BACKUP_EXPORT_COMPLETED, {source: 'local_file'});
      return saved;
    });
  }

  public async export(): Promise<boolean> {
    if (this.operationRunning) return false;
    return this.exclusive(async () => {
      if (!(await googleAuth.ensureSignedIn())) return false;
      const cipher = await this.serializedUserData();
      if (cipher == null) return false;
      const previousFiles = await googleDrive.findBackupFiles();
      if (previousFiles instanceof Error) throw previousFiles;
      const folder = previousFiles[0]?.parents?.[0] || await googleDrive.safeCreateFolder({
        name: appConfig.backupGDriveFolderName, parentFolderId: 'root',
      });
      if (folder instanceof Error) throw folder;
      const uploaded = await googleDrive.createFileMultipart({
        name: appConfig.backupGDriveFileName, content: cipher, parentFolderId: folder, isBase64: false,
      });
      if (uploaded instanceof Error) throw uploaded;
      if (!uploaded) throw new Error('Backup upload was not confirmed');
      // Keep the previous copy until Drive confirms the replacement.
      for (const file of previousFiles.slice(0, 1)) {
        if (file.id === uploaded) continue;
        try {
          const deleted = await googleDrive.deleteFile(file.id);
          if (deleted instanceof Error) throw deleted;
        } catch (error) { console.warn('Previous Drive backup could not be removed', error); }
      }
      void logAnalyticsEvent(BACKUP_EXPORT_COMPLETED, {source: 'drive'});
      return true;
    });
  }

  private async readBackupFile(path: string, name: string): Promise<any[] | PortableSnapshot> {
    if (name.toLowerCase().endsWith('.json')) {
      return this.decodeJson(await RNFS.readFile(path, 'utf8'));
    }
    // Open only a private copy: file-format upgrades cannot alter the original.
    const temporaryRealm = await safeOpenRealm({path});
    if (!temporaryRealm) throw new Error('Backup Realm could not be opened');
    try {
      return validateBackupChildren(JSON.parse(JSON.stringify(temporaryRealm.objects('ChildEntity'))));
    } finally { temporaryRealm.close(); }
  }

  /** Select and detach data; onboarding must not erase anything on preview. */
  public async readLocalBackup(): Promise<any[] | PortableSnapshot | null> {
    return this.exclusive(async () => {
      const document = await openBackupDocument();
      if (!document) return null;
      if (document.name.toLowerCase().endsWith('.json')) {
        try { return await this.decodeJson(document.data); }
        catch (error) { if (error instanceof Error && error.message === 'loginCanceled') return null; throw error; }
      }
      const path = RNFS.CachesDirectoryPath + '/bebbo-import-' + Date.now() + '-' + ++nextImport + '.realm';
      try {
        await RNFS.writeFile(path, document.data, 'base64');
        return await this.readBackupFile(path, document.name);
      } finally { await safeDeleteRealm({path}); }
    });
  }

  private async readDriveBackup(): Promise<any[] | PortableSnapshot> {
    if (!(await googleAuth.ensureSignedIn())) throw new Error('loginCanceled');
    const files = await googleDrive.findBackupFiles();
    if (files instanceof Error) throw files;
    if (!files.length) throw new Error('No accessible Drive backup was found');
    const path = RNFS.CachesDirectoryPath + '/drive-backup-' + Date.now() + '-' + ++nextImport + '.realm';
    try {
      const download = await googleDrive.downloadAndReadFile({fileId: files[0].id, filePath: path});
      if (download?.statusCode !== 200) throw new Error('Backup download failed');
      return await this.readBackupFile(path, files[0].name);
    } finally { await safeDeleteRealm({path}); }
  }

  public async import1(_navigation: any, _langCode: any, _dispatch: any, _childAge: any, _genders: any): Promise<any[] | PortableSnapshot | Error | null> {
    try { return await this.exclusive(() => this.readDriveBackup()); }
    catch (error) { return error instanceof Error && error.message === 'loginCanceled' ? null : asError(error); }
  }

  private async replaceChildren(data: unknown, genders: any, caregiver?: Record<string,string>): Promise<any[]> {
    // Detach before the legacy converter mutates records. Convert every child
    // before the transaction; a conversion failure cannot affect live data.
    const snapshot = !Array.isArray(data) ? validateSnapshot(data) : undefined;
    const staged = snapshot ? await stagePhotos(snapshot) : undefined;
    try {
    const detached = JSON.parse(JSON.stringify(validateBackupChildren(staged?.children ?? data)));
    const children = await Promise.all(detached.map((child: any) => getChild({
      ...child, measures: child.measures ?? [], reminders: child.reminders ?? [],
    }, genders)));
    for (const child of children) {
      for (const field of ['createdAt', 'updatedAt', 'birthDate', 'plannedTermDate']) {
        if (child[field] != null) {
          child[field] = new Date(child[field]);
          if (!Number.isFinite(child[field].getTime())) throw new Error('Invalid backup date');
        }
      }
    }
    const realm = await userRealmCommon.openRealm();
    if (!realm) throw new Error('Cannot open user data');
    // A bad nested record rolls back the deletion and preceding insertions.
    if (snapshot || caregiver) {
      const settingsRealm = !snapshot && await dataRealmCommon.openRealm();
      if (!snapshot && !settingsRealm) throw new Error('Cannot open preferences');
      const settings = snapshot?.settings ?? readPortableSettings(settingsRealm);
      await commitPortableRestore(children, {...settings, ...caregiver}, snapshot?.preferences ?? backupRuntime().flags());
    }
    else {
      realm.write(() => {
        realm.deleteAll();
        children.forEach(child => realm.create(ChildEntitySchema.name, child, 'modified' as UpdateMode));
      });
      await LocalNotifications.restoreChildReminderNotifications(children.map(child => child.uuid));
      await backupRuntime().regenerateReminders();
    }
    void logAnalyticsEvent(BACKUP_RESTORE_COMPLETED, {restored_count: children.length});
    return children;
    } finally { if (staged) await cleanupUnjournaledBackupPhotos().catch(() => {}); }
  }

  /** Atomic replacement shared by onboarding, local documents and Drive. */
  public async restoreChildren(data: unknown, genders: any, caregiver?: Record<string,string>): Promise<any[]> {
    return this.exclusive(() => this.replaceChildren(data, genders, caregiver));
  }

  private async finishRestore(navigation: any, langCode: any, dispatch: any, childAge: any, taxonomyIds?: any): Promise<'Imported'> {
    const allChildren = await getAllChildren(dispatch, childAge, 1);
    if (!allChildren?.length) throw new Error('Restored children could not be loaded');
    const settings = await dataRealmCommon.getFilteredData<ConfigSettingsEntity>(
      ConfigSettingsSchema, "key='currentActiveChildId'",
    );
    const previousId = settings?.[0]?.value;
    const childId = allChildren.some((child: any) => child.uuid === previousId) ? previousId : '';
    await setActiveChild(langCode, childId, dispatch, childAge, false, taxonomyIds?.boyChildGender);
    dispatch(setInfoModalOpened({key: 'generateNotifications', value: true}));
    navigation.navigate('LoadingScreen', {apiJsonData: [], prevPage: 'ImportScreen'});
    return 'Imported';
  }

  public async importFromFile(data: unknown, navigation: any, genders: any, dispatch: any,
    childAge: any, langCode: any, taxonomyIds?: any): Promise<'Imported' | Error> {
    try {
      return await this.exclusive(async () => {
        await this.replaceChildren(data, genders);
        return this.finishRestore(navigation, langCode, dispatch, childAge, taxonomyIds);
      });
    } catch (error) { return asError(error); }
  }

  public async import(navigation: any, langCode: any, dispatch: any, childAge: any,
    genders: any, taxonomyIds?: any): Promise<'Imported' | Error> {
    try {
      return await this.exclusive(async () => {
        await this.replaceChildren(await this.readDriveBackup(), genders);
        return this.finishRestore(navigation, langCode, dispatch, childAge, taxonomyIds);
      });
    } catch (error) { return asError(error); }
  }
}

export const backup = Backup.getInstance();
