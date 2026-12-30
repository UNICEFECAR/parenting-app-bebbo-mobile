const mockRegenerateReminders=jest.fn().mockResolvedValue(undefined);
import {validateBackupChildren} from '../../services/backupFormat';
jest.mock('../../services/backupPassword',()=>({requestBackupPassword:jest.fn().mockResolvedValue({protection:'passphrase',passphrase:'a long backup passphrase'}),setBackupOperationBusy:jest.fn()}));
jest.mock('../../services/backupRuntime',()=>({backupRuntime:()=>({context:()=>({flavour:'bebbo',country:'1',language:'en'}),flags:()=>({growthEnabled:true,developmentEnabled:true,vchcEnabled:true}),regenerateReminders:mockRegenerateReminders,applyFlags:jest.fn().mockResolvedValue(undefined),recoveryRequired:jest.fn()})}));
jest.mock('../../services/firebaseAnalytics', () => ({logAnalyticsEvent: jest.fn().mockResolvedValue(undefined)}));
jest.mock('../../services/LocalNotifications',()=>({__esModule:true,default:{restoreChildReminderNotifications:jest.fn().mockResolvedValue(undefined),prepareChildReminderRestore:jest.fn().mockResolvedValue(undefined)}}));
import {Platform} from 'react-native';
import Share from 'react-native-share';
import {normaliseBackupCiphertext, parseBackupChildren} from '../../services/backupFormat';
import { backup } from '../../services/backup';
import { openBackupDocument, saveBackupDocument } from '../../services/backupDocuments';
import { pick, keepLocalCopy, saveDocuments } from '@react-native-documents/picker';
import { googleAuth } from '../../services/googleAuth';
import { googleDrive } from '../../services/googleDrive';
import { userRealmCommon } from '../../database/dbquery/userRealmCommon';
import { safeOpenRealm } from '../../redux/reducers/realmSafe';
import { getChild } from '../../services/Utils';
import * as RNFS from '@dr.pogodin/react-native-fs';
import AesCrypto from 'react-native-aes-crypto';
import { dataRealmCommon } from '../../database/dbquery/dataRealmCommon';
import { getAllChildren, setActiveChild } from '../../services/childCRUD';
import {requestBackupPassword} from '../../services/backupPassword';
import {encryptionsKey} from 'react-native-dotenv';
import LocalNotifications from '../../services/LocalNotifications';

jest.mock('react-native-share', () => ({open: jest.fn()}));
jest.mock('../../services/googleAuth', () => ({ googleAuth: { ensureSignedIn: jest.fn() } }));
jest.mock('../../services/googleDrive', () => ({ googleDrive: {
  findBackupFiles: jest.fn(), safeCreateFolder: jest.fn(), createFileMultipart: jest.fn(),
  deleteFile: jest.fn(), downloadAndReadFile: jest.fn(),
} }));
jest.mock('../../instances', () => ({ appConfig: { backupGDriveFolderName: 'ParentBuddy', backupGDriveFileName: 'mybackup.json' } }));
jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/documents', CachesDirectoryPath: '/cache',
  readFile: jest.fn(), writeFile: jest.fn(), unlink: jest.fn(), stat:jest.fn().mockResolvedValue({size:68,isFile:()=>true}), mkdir:jest.fn(), exists:jest.fn(), readDir:jest.fn().mockResolvedValue([]),
}));
jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(), keepLocalCopy: jest.fn(), saveDocuments: jest.fn(),
  types: { allFiles: '*/*' }, errorCodes: { OPERATION_CANCELED: 'OPERATION_CANCELED' },
  isErrorWithCode: (error: any) => error != null && typeof error === 'object' && 'code' in error,
}));
jest.mock('react-native-aes-crypto', () => ({ encrypt: jest.fn(), decrypt: jest.fn(), randomKey: jest.fn().mockImplementation(async (length: number) => '1'.repeat(length*2)), hmac256: jest.fn().mockResolvedValue('2'.repeat(64)), pbkdf2:jest.fn().mockResolvedValue('ab'.repeat(32)) }));
jest.mock('../../database/dbquery/userRealmCommon', () => ({ userRealmCommon: { openRealm: jest.fn(), exportUserRealmDataToJson: jest.fn() } }));
jest.mock('../../database/dbquery/dataRealmCommon', () => ({ dataRealmCommon: { getFilteredData: jest.fn().mockResolvedValue([]), openRealm:jest.fn().mockResolvedValue({objects:()=>({filtered:()=>[]})}) } }));
jest.mock('../../services/childCRUD', () => ({ getAllChildren: jest.fn().mockResolvedValue([{ uuid: 'child' }]), setActiveChild: jest.fn() }));
jest.mock('../../redux/reducers/realmSafe', () => ({ safeOpenRealm: jest.fn(), safeDeleteRealm: jest.fn() }));
jest.mock('../../services/Utils', () => ({ getChild: jest.fn() }));
jest.mock('../../redux/reducers/utilsSlice', () => ({ setInfoModalOpened: jest.fn() }));

const child = { uuid: 'child', childName: 'Synthetic', gender: 40, autoChild: 'false', birthDate: '2024-01-01T00:00:00Z', createdAt: '2024-01-01T00:00:00Z', updatedAt: '2024-01-01T00:00:00Z' };
const auth = jest.mocked(googleAuth);
const drive = jest.mocked(googleDrive);
const userData = jest.mocked(userRealmCommon);
const crypto = jest.mocked(AesCrypto);
let realm: any;
let navigation: any;
const restore = () => backup.import(navigation, 'en', jest.fn(), [], [], {});

beforeEach(() => {
  jest.clearAllMocks(); mockRegenerateReminders.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(Platform, "OS", {value: "android", configurable: true});
  realm = { objects: () => [child], write: jest.fn((callback: () => void) => callback()), deleteAll: jest.fn(), create: jest.fn() };
  let settings: any[] = [{key: 'userName', value: 'Current caregiver'}];
  jest.mocked(dataRealmCommon.openRealm).mockResolvedValue({
    objects: () => ({filtered: (_query: string, key: string) => settings.filter(row => row.key === key)}),
    delete: (rows: any[]) => {settings = settings.filter(row => !rows.includes(row));},
    create: (_schema: string, row: any) => {settings.push(row);},
    write: (work: () => void) => {const before = [...settings]; try {work();} catch (error) {settings = before; throw error;}},
  } as any);
  navigation = { navigate: jest.fn() };
  auth.ensureSignedIn.mockResolvedValue(true);
  userData.openRealm.mockResolvedValue(realm);
  userData.exportUserRealmDataToJson.mockResolvedValue([child]);
  jest.mocked(RNFS.exists).mockResolvedValue(true);
  crypto.encrypt.mockResolvedValue('encrypted');
  crypto.decrypt.mockResolvedValue(JSON.stringify([child]));
  drive.findBackupFiles.mockResolvedValue([{ id: 'old', name: 'mybackup.json', parents: ['folder'] }] as any);
  drive.safeCreateFolder.mockResolvedValue('folder');
  drive.createFileMultipart.mockResolvedValue('new');
  drive.deleteFile.mockResolvedValue(true);
  drive.downloadAndReadFile.mockResolvedValue({ statusCode: 200 });
  jest.mocked(RNFS.readFile).mockImplementation(async (_path,encoding) => encoding==='base64' ? 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9ioAAAAASUVORK5CYII=' : 'encrypted');
  jest.mocked(getChild).mockImplementation(async item => ({ ...item }));
});

test('does not report success or delete the previous backup until upload resolves', async () => {
  let complete!: (id: string) => void;
  drive.createFileMultipart.mockImplementation(() => new Promise(resolve => { complete = resolve; }));
  let finished = false;
  const exporting = backup.export().then(result => { finished = true; return result; });
  // Wait for the mocked upload to start without using timers.
  for (let index = 0; index < 20 && !complete; index++) await Promise.resolve();
  expect(complete).toBeDefined();
  expect(finished).toBe(false);
  expect(drive.deleteFile).not.toHaveBeenCalled();
  await expect(backup.export()).resolves.toBe(false);
  expect(await restore()).toEqual(new Error('Backup operation is already running'));
  expect(drive.createFileMultipart).toHaveBeenCalledTimes(1);
  complete('new');
  await expect(exporting).resolves.toBe(true);
  expect(drive.deleteFile).toHaveBeenCalledWith('old');
});

test('keeps the previous backup when upload fails and releases its operation lock', async () => {
  drive.createFileMultipart.mockResolvedValueOnce(new Error('upload failed'));
  await expect(backup.export()).rejects.toThrow('upload failed');
  expect(drive.deleteFile).not.toHaveBeenCalled();
  await expect(backup.export()).resolves.toBe(true);
});

test('creates a folder only for a new backup', async () => {
  drive.findBackupFiles.mockResolvedValue([]);
  await expect(backup.export()).resolves.toBe(true);
  expect(drive.safeCreateFolder).toHaveBeenCalledTimes(1);
});

test('a cleanup failure retains the confirmed new upload as a successful backup', async () => {
  drive.deleteFile.mockRejectedValueOnce(new Error('cleanup failed'));
  await expect(backup.export()).resolves.toBe(true);
  expect(drive.createFileMultipart).toHaveBeenCalledTimes(1);
});

test('does not turn a listing error into a new backup', async () => {
  drive.findBackupFiles.mockResolvedValue(new Error('permission denied'));
  await expect(backup.export()).rejects.toThrow('permission denied');
  expect(drive.createFileMultipart).not.toHaveBeenCalled();
});

test('does no Drive work after sign-in cancellation', async () => {
  auth.ensureSignedIn.mockResolvedValue(false);
  await expect(backup.export()).resolves.toBe(false);
  const result = await restore();
  expect(result).toEqual(new Error('loginCanceled'));
  expect(drive.findBackupFiles).not.toHaveBeenCalled();
});

test('authorization failure leaves Drive untouched and permits a later backup attempt', async () => {
  auth.ensureSignedIn.mockRejectedValueOnce(new Error('Drive permission denied'));
  await expect(backup.export()).rejects.toThrow('Drive permission denied');
  expect(drive.findBackupFiles).not.toHaveBeenCalled();
  expect(drive.createFileMultipart).not.toHaveBeenCalled();
  expect(drive.deleteFile).not.toHaveBeenCalled();
  await expect(backup.export()).resolves.toBe(true);
});

test('missing backup is a returned error and never creates a restore folder', async () => {
  drive.findBackupFiles.mockResolvedValue([]);
  expect(await restore()).toBeInstanceOf(Error);
  expect(drive.safeCreateFolder).not.toHaveBeenCalled();
  expect(realm.deleteAll).not.toHaveBeenCalled();
});

test.each(['HTTP failure', 'download exception', 'decryption failure', 'invalid JSON', 'invalid children', 'conversion failure'])(
  'leaves local data untouched after %s', async failure => {
    if (failure === 'HTTP failure') drive.downloadAndReadFile.mockResolvedValue({ statusCode: 403 });
    if (failure === 'download exception') drive.downloadAndReadFile.mockRejectedValueOnce(new Error('offline'));
    if (failure === 'decryption failure') crypto.decrypt.mockRejectedValueOnce(new Error('wrong key'));
    if (failure === 'invalid JSON') crypto.decrypt.mockResolvedValueOnce('broken');
    if (failure === 'invalid children') crypto.decrypt.mockResolvedValueOnce('[{}]');
    if (failure === 'conversion failure') jest.mocked(getChild).mockRejectedValueOnce(new Error('bad child'));
    expect(await restore()).toBeInstanceOf(Error);
    expect(realm.write).not.toHaveBeenCalled();
    expect(realm.deleteAll).not.toHaveBeenCalled();
    expect(navigation.navigate).not.toHaveBeenCalled();
  },
);

test('restores all children within one transaction and reports completion', async () => {
  await expect(restore()).resolves.toBe('Imported');
  expect(realm.write).toHaveBeenCalledTimes(1);
  expect(realm.deleteAll).toHaveBeenCalledTimes(1);
  expect(realm.create).toHaveBeenCalledWith('ChildEntity', expect.objectContaining({ birthDate: expect.any(Date) }), 'modified');
  expect(navigation.navigate).toHaveBeenCalledWith('LoadingScreen', { apiJsonData: [], prevPage: 'ImportScreen' });
});

test('returns an insertion failure to the caller instead of navigating as success', async () => {
  realm.create.mockImplementation(() => { throw new Error('schema mismatch'); });
  expect(await restore()).toEqual(new Error('Restore interrupted: retry recovery or keep the previous data'));
  expect(navigation.navigate).not.toHaveBeenCalled();
});

test('onboarding returns detached children without closing or clearing the live Realm', async () => {
  const data = await backup.import1(navigation, 'en', jest.fn(), [], []);
  expect(data).toEqual([child]);
  expect(realm.deleteAll).not.toHaveBeenCalled();
  expect(userData.openRealm).not.toHaveBeenCalled();
});

test('legacy Realm backups are detached and closed without changing live data', async () => {
  drive.findBackupFiles.mockResolvedValue([{ id: 'old', name: 'mybackup.json.realm' }] as any);
  const close = jest.fn();
  jest.mocked(safeOpenRealm).mockResolvedValue({ objects: () => [child], close } as any);
  expect(await backup.import1(navigation, 'en', jest.fn(), [], [])).toEqual([child]);
  expect(close).toHaveBeenCalledTimes(1);
  expect(realm.deleteAll).not.toHaveBeenCalled();
});

test('replaces only the selected previous backup, retaining other matching copies', async () => {
  drive.findBackupFiles.mockResolvedValue([
    { id: 'newest-old', name: 'mybackup.json', parents: ['folder'] },
    { id: 'other-copy', name: 'mybackup.json', parents: ['other-folder'] },
  ] as any);
  await expect(backup.export()).resolves.toBe(true);
  expect(drive.deleteFile).toHaveBeenCalledTimes(1);
  expect(drive.deleteFile).toHaveBeenCalledWith('newest-old');
});

test('reads older decrypted JSON with control characters, as before', async () => {
  crypto.decrypt.mockResolvedValueOnce('\u0000\n' + JSON.stringify([child]) + '\u0000\u007f');
  expect(await backup.import1(navigation, 'en', jest.fn(), [], [])).toEqual([child]);
});

const completeChild = {
  ...child, childName: 'Child', gender: 1, photoUri: 'photo.jpg',
  measures: [{ uuid: 'measurement', weight: '12', height: '85', isChildMeasured: true, measurementPlace: 0, didChildGetVaccines: true, vaccineIds: '1,2' }],
  reminders: [{ uuid: 'reminder', reminderType: 'vaccine', reminderDate: 1700000000000, reminderTime: 1700000060000, reminderDateDefined: 1700000000000, reminderTimeDefined: 1700000000000 }],
  checkedMilestones: [10, 20], favoriteadvices: [100], favoritegames: [200],
  comment: 'Doctor comment', isPremature: 'true', autoChild: 'false',
};

test('exports the same complete child payload to encrypted JSON', async () => {
  userData.exportUserRealmDataToJson.mockResolvedValueOnce([completeChild]);
  await expect(backup.export()).resolves.toBe(true);
  const snapshot=JSON.parse(crypto.encrypt.mock.calls[0][0]);
  expect(snapshot.children).toEqual([{...completeChild,photoUri:'attached'}]);
  expect(snapshot.context).toEqual({flavour:'bebbo',country:'1',language:'en'});
  expect(snapshot.photos.child).toEqual(expect.any(String));
  expect(crypto.encrypt.mock.calls[0][3]).toBe('aes-256-cbc');
  expect(drive.createFileMultipart).toHaveBeenCalledWith(expect.objectContaining({ name: 'mybackup.json', content: expect.stringContaining('\"version\":4'), parentFolderId: 'folder' }));
});

test('retains expected children and nested data when reading an onboarding backup', async () => {
  const expected = { ...child, uuid: 'expected-child', birthDate: '2050-01-01T00:00:00Z', isExpected: 'true' };
  crypto.decrypt.mockResolvedValueOnce(JSON.stringify([completeChild, expected]));
  expect(await backup.import1(navigation, 'en', jest.fn(), [], [])).toEqual([completeChild, expected]);
  expect(navigation.navigate).not.toHaveBeenCalled();
  expect(realm.write).not.toHaveBeenCalled();
});

test('passes the same nested data through the existing child converter for Settings restore', async () => {
  crypto.decrypt.mockResolvedValueOnce(JSON.stringify([completeChild]));
  await expect(restore()).resolves.toBe('Imported');
  expect(getChild).toHaveBeenCalledWith(completeChild, []);
  expect(realm.create).toHaveBeenCalledWith('ChildEntity', expect.objectContaining({
    measures: completeChild.measures, reminders: completeChild.reminders,
    checkedMilestones: completeChild.checkedMilestones, favoriteadvices: [100], favoritegames: [200],
  }), 'modified');
});

test.each([true, false])('preserves active-child selection/fallback after restore (existing child: %s)', async exists => {
  jest.mocked(dataRealmCommon.getFilteredData).mockResolvedValueOnce([{ value: exists ? 'child' : 'missing' }] as any);
  await expect(restore()).resolves.toBe('Imported');
  expect(setActiveChild).toHaveBeenCalledWith('en', exists ? 'child' : '', expect.any(Function), [], false, undefined);
});

test('Settings also restores the older Realm format through the existing child converter', async () => {
  drive.findBackupFiles.mockResolvedValueOnce([{ id: 'old', name: 'mybackup.json.realm' }] as any);
  const close = jest.fn();
  jest.mocked(safeOpenRealm).mockResolvedValueOnce({ objects: () => [completeChild], close } as any);
  await expect(restore()).resolves.toBe('Imported');
  expect(getChild).toHaveBeenCalledWith(completeChild, []);
  expect(close).toHaveBeenCalledTimes(1);
  expect(getAllChildren).toHaveBeenCalled();
});


describe('local backup document selection and saving', () => {
  beforeEach(() => {
    jest.mocked(pick).mockResolvedValue([{ uri: 'content://provider/backup', name: 'mybackup.json' }] as any);
    jest.mocked(keepLocalCopy).mockResolvedValue([{ status: 'success', sourceUri: 'content://provider/backup', localUri: 'file:///cache/import.json' }]);
    jest.mocked(saveDocuments).mockResolvedValue([{ uri: 'content://provider/saved', name: 'mybackup.json', error: null }]);
    jest.mocked(RNFS.writeFile).mockResolvedValue(undefined);
    jest.mocked(RNFS.unlink).mockResolvedValue(undefined);
  });

  test('reads a provider-labelled JSON backup with an encoded cache path and no display name', async () => {
    jest.mocked(pick).mockResolvedValueOnce([{uri:'content://provider/1',name:null,type:'application/json'}] as any);
    jest.mocked(keepLocalCopy).mockResolvedValueOnce([{status:'success',sourceUri:'content://provider/1',localUri:'file:///my%20cache/1.json'}]);
    jest.mocked(RNFS.readFile).mockResolvedValueOnce('legacy ciphertext');
    expect(await openBackupDocument()).toEqual({name:'backup.json',data:'legacy ciphertext'});
    expect(RNFS.readFile).toHaveBeenCalledWith('file:///my cache/1.json','utf8');
  });
  test('reads encrypted JSON unchanged and removes only the temporary local copy', async () => {
    jest.mocked(RNFS.readFile).mockResolvedValue('"encrypted"');
    await expect(openBackupDocument()).resolves.toEqual({ name: 'mybackup.json', data: '"encrypted"' });
    expect(RNFS.readFile).toHaveBeenCalledWith('file:///cache/import.json', 'utf8');
    expect(RNFS.unlink).toHaveBeenCalledWith('file:///cache/import.json');
    expect(pick).toHaveBeenCalledTimes(1);
  });

  test('legacy binary imports use base64 from the same selection, never a second picker', async () => {
    jest.mocked(pick).mockResolvedValue([{ uri: 'content://provider/realm', name: 'backup.realm' }] as any);
    jest.mocked(RNFS.readFile).mockResolvedValue('AAECAw==');
    await expect(openBackupDocument()).resolves.toEqual({ name: 'backup.realm', data: 'AAECAw==' });
    expect(RNFS.readFile).toHaveBeenCalledWith('file:///cache/import.json', 'base64');
    expect(pick).toHaveBeenCalledTimes(1);
  });

  test('uppercase JSON extensions still read as UTF-8', async () => {
    jest.mocked(pick).mockResolvedValue([{ uri: 'content://provider/json', name: 'BACKUP.JSON' }] as any);
    await openBackupDocument();
    expect(RNFS.readFile).toHaveBeenCalledWith(expect.any(String), 'utf8');
  });

  test('cancelling selection is a neutral result and never reads files', async () => {
    jest.mocked(pick).mockRejectedValueOnce({ code: 'OPERATION_CANCELED' });
    await expect(openBackupDocument()).resolves.toBeNull();
    expect(RNFS.readFile).not.toHaveBeenCalled();
    expect(userData.openRealm).not.toHaveBeenCalled();
  });

  test('provider copy failures stop before reading or touching Realm', async () => {
    jest.mocked(keepLocalCopy).mockResolvedValueOnce([{ status: 'error', sourceUri: 'content://provider/backup', copyError: 'Provider offline' }]);
    await expect(openBackupDocument()).rejects.toThrow('Provider offline');
    expect(RNFS.readFile).not.toHaveBeenCalled();
    expect(userData.openRealm).not.toHaveBeenCalled();
  });

  test('read failures still clean the local copy without deleting the original document', async () => {
    jest.mocked(RNFS.readFile).mockRejectedValueOnce(new Error('Read failed'));
    await expect(openBackupDocument()).rejects.toThrow('Read failed');
    expect(RNFS.unlink).toHaveBeenCalledTimes(1);
    expect(RNFS.unlink).toHaveBeenCalledWith('file:///cache/import.json');
  });

  test('Save As preserves the previous Android JSON-quoted ciphertext and filename', async () => {
    await expect(saveBackupDocument('encrypted')).resolves.toBe(true);
    expect(RNFS.writeFile).toHaveBeenCalledWith(expect.any(String), '"encrypted"', 'utf8');
    expect(saveDocuments).toHaveBeenCalledWith({ sourceUris: [expect.stringMatching(/^file:\/\/\/cache\//)], mimeType: 'application/json', fileName: 'mybackup.json' });
    expect(RNFS.unlink).toHaveBeenCalledWith(jest.mocked(RNFS.writeFile).mock.calls[0][0]);
  });

  test('does not clean the export source or report success before the native copy finishes', async () => {
    let finish!: (value: any) => void;
    jest.mocked(saveDocuments).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const result = saveBackupDocument('encrypted');
    for (let index = 0; index < 10 && !finish; index++) await Promise.resolve();
    expect(RNFS.unlink).not.toHaveBeenCalled();
    finish([{ uri: 'content://saved', name: 'mybackup.json', error: null }]);
    await expect(result).resolves.toBe(true);
    expect(RNFS.unlink).toHaveBeenCalledTimes(1);
  });

  test('save cancellation cleans the temporary file and does not report success', async () => {
    jest.mocked(saveDocuments).mockRejectedValueOnce({ code: 'OPERATION_CANCELED' });
    await expect(saveBackupDocument('encrypted')).resolves.toBe(false);
    expect(RNFS.unlink).toHaveBeenCalledTimes(1);
  });

  test('a native write error is a failure even when the provider returned a target URI', async () => {
    jest.mocked(saveDocuments).mockResolvedValueOnce([{ uri: 'content://saved', name: 'mybackup.json', error: 'No space' }]);
    await expect(saveBackupDocument('encrypted')).rejects.toThrow('No space');
    expect(RNFS.unlink).toHaveBeenCalledTimes(1);
  });
});

test.each(['ciphertext', '"ciphertext"', '\uFEFF  "ciphertext"\n'])(
  'accepts historical raw or JSON-quoted ciphertext: %s', input => {
    expect(normaliseBackupCiphertext(input)).toBe('ciphertext');
  },
);

test.each(['', '""', '"unterminated'])('rejects damaged ciphertext without decrypting: %s', input => {
  expect(() => normaliseBackupCiphertext(input)).toThrow();
});

test.each([[child, child], [{...child, birthDate: 'bad date'}], [], {}].map(data => ({data})))(
  'rejects invalid or duplicate child records before opening the live Realm', async ({data}) => {
    await expect(backup.restoreChildren(data, [])).rejects.toThrow();
    expect(userData.openRealm).not.toHaveBeenCalled();
    expect(realm.write).not.toHaveBeenCalled();
  },
);

test('a failure inserting the second child rolls back deletion and earlier insertions', async () => {
  const previous = [{uuid: 'existing-child'}];
  let contents: any[] = [...previous];
  realm.write.mockImplementation((write: () => void) => {
    const snapshot = [...contents];
    try {write();} catch (error) {contents = snapshot; throw error;}
  });
  realm.deleteAll.mockImplementation(() => {contents = [];});
  realm.create.mockImplementation((_schema: string, value: any) => {
    if (value.uuid === 'broken-child') throw new Error('Invalid nested measurement');
    contents.push(value);
  });
  const result = await backup.importFromFile([child, {...child, uuid: 'broken-child'}], navigation, [], jest.fn(), [], 'en');
  expect(result).toEqual(new Error('Restore interrupted: retry recovery or keep the previous data'));
  expect(contents).toEqual(previous);
  expect(realm.write).toHaveBeenCalledTimes(1);
  expect(navigation.navigate).not.toHaveBeenCalled();
});

test('local imports use the same atomic restore and return success to the caller', async () => {
  await expect(backup.importFromFile([completeChild], navigation, [], jest.fn(), [], 'en')).resolves.toBe('Imported');
  expect(realm.write).toHaveBeenCalledTimes(1);
  expect(realm.create).toHaveBeenCalledTimes(1);
  expect(navigation.navigate).toHaveBeenCalledTimes(1);
});

test('conversion does not mutate the selected backup or erase live data if it fails', async () => {
  jest.mocked(getChild).mockImplementationOnce(async item => {
    item.childName = 'mutated';
    throw new Error('conversion failed');
  });
  const source = {...completeChild};
  await expect(backup.restoreChildren([source], [])).rejects.toThrow('conversion failed');
  expect(source.childName).toBe('Child');
  expect(realm.write).not.toHaveBeenCalled();
});

test('local preview accepts Android quoted JSON and never changes the live Realm', async () => {
  jest.mocked(pick).mockResolvedValueOnce([{uri: 'content://backup', name: 'BACKUP.JSON'}] as any);
  jest.mocked(keepLocalCopy).mockResolvedValueOnce([{status: 'success', sourceUri: 'content://backup', localUri: 'file:///cache/selected'}]);
  jest.mocked(RNFS.readFile).mockResolvedValueOnce('"ciphertext"');
  await expect(backup.readLocalBackup()).resolves.toEqual([child]);
  expect(crypto.decrypt.mock.calls[0][0]).toBe('ciphertext');
  expect(crypto.decrypt.mock.calls[0][3]).toBe('aes-256-cbc');
  expect(userData.openRealm).not.toHaveBeenCalled();
});

test.each(['ciphertext', '"ciphertext"'])('main-format file restores through Settings without a passphrase (%s)', async ciphertext => {
  jest.mocked(pick).mockResolvedValueOnce([{uri:'content://backup',name:'mybackup.json'}] as any);
  jest.mocked(keepLocalCopy).mockResolvedValueOnce([{status:'success',sourceUri:'content://backup',localUri:'file:///cache/selected'}]);
  jest.mocked(RNFS.readFile).mockResolvedValueOnce(ciphertext);
  crypto.decrypt.mockResolvedValueOnce(JSON.stringify([completeChild]));
  const preview = await backup.readLocalBackup();
  expect(realm.write).not.toHaveBeenCalled();
  await expect(backup.importFromFile(preview,navigation,[],jest.fn(),[],'en')).resolves.toBe('Imported');
  expect(requestBackupPassword).not.toHaveBeenCalled();
  expect(realm.create).toHaveBeenCalledWith('ChildEntity',expect.objectContaining({uuid:completeChild.uuid}),'modified');
});

test('legacy binary local preview closes its private Realm when validation fails', async () => {
  jest.mocked(pick).mockResolvedValueOnce([{uri: 'content://backup', name: 'backup.realm'}] as any);
  jest.mocked(keepLocalCopy).mockResolvedValueOnce([{status: 'success', sourceUri: 'content://backup', localUri: 'file:///cache/selected'}]);
  const close = jest.fn();
  jest.mocked(safeOpenRealm).mockResolvedValueOnce({objects: () => [{uuid: 'invalid'}], close} as any);
  await expect(backup.readLocalBackup()).rejects.toThrow('invalid child data');
  expect(close).toHaveBeenCalledTimes(1);
  expect(userData.openRealm).not.toHaveBeenCalled();
});

test('cancelled local selection does not open or replace the live database', async () => {
  jest.mocked(pick).mockRejectedValueOnce({code: 'OPERATION_CANCELED'});
  await expect(backup.readLocalBackup()).resolves.toBeNull();
  expect(userData.openRealm).not.toHaveBeenCalled();
  expect(realm.deleteAll).not.toHaveBeenCalled();
});

test('iOS exports the authenticated envelope and awaits the share operation before cleanup', async () => {
  Object.defineProperty(Platform, 'OS', {value: 'ios', configurable: true});
  let finish!: (value: any) => void;
  jest.mocked(Share.open).mockImplementationOnce(() => new Promise(resolve => {finish = resolve;}));
  const result = backup.exportToFile();
  for (let index = 0; index < 30 && !finish; index++) await Promise.resolve();
  expect(finish).toBeDefined();
  expect(RNFS.writeFile).toHaveBeenCalledWith(expect.any(String), expect.stringContaining('\"version\":4'), 'utf8');
  const exportPath = jest.mocked(RNFS.writeFile).mock.calls[0][0];
  expect(exportPath).toMatch(/^\/cache\/backup-export-\d+-\d+\/mybackup\.json$/);
  expect(RNFS.mkdir).toHaveBeenCalledWith(exportPath.slice(0, exportPath.lastIndexOf('/')));
  expect(Share.open).toHaveBeenCalledWith({url: `file://${exportPath}`, saveToFiles: true, failOnCancel: false});
  expect(RNFS.unlink).not.toHaveBeenCalled();
  finish({success: true});
  await expect(result).resolves.toBe(true);
  expect(RNFS.unlink).toHaveBeenCalledTimes(1);
  expect(RNFS.unlink).toHaveBeenCalledWith(exportPath.slice(0, exportPath.lastIndexOf('/')));
  expect(saveDocuments).not.toHaveBeenCalled();
});

test('cancelled iOS share cleans its temporary export and releases the operation lock', async () => {
  Object.defineProperty(Platform, 'OS', {value: 'ios', configurable: true});
  jest.mocked(Share.open).mockRejectedValueOnce({error: {code: 'ECANCELLED500'}});
  await expect(backup.exportToFile()).resolves.toBe(false);
  expect(RNFS.unlink).toHaveBeenCalledTimes(1);
  jest.mocked(Share.open).mockResolvedValueOnce({success: true, message: ''});
  await expect(backup.exportToFile()).resolves.toBe(true);
});


test('each completed restore reports imported records without reporting new profiles', async () => {
  const log = require('../../services/firebaseAnalytics').logAnalyticsEvent;
  await backup.restoreChildren([child], []);
  await backup.restoreChildren([child], []);
  expect(log.mock.calls).toEqual([
    ['backup_restore_completed', {restored_count: 1}], ['backup_restore_completed', {restored_count: 1}],
  ]);
});
test('a failed restore never reports imported records', async () => {
  realm.create.mockImplementationOnce(() => {throw new Error('disk full');});
  await expect(backup.restoreChildren([child], [])).rejects.toThrow('Restore interrupted');
  expect(require('../../services/firebaseAnalytics').logAnalyticsEvent).not.toHaveBeenCalled();
  expect(LocalNotifications.restoreChildReminderNotifications).not.toHaveBeenCalled();
});

test('legacy restore allows reminders only after the profile replacement commits', async () => {
  let committedBeforeGeneration=false;
  mockRegenerateReminders.mockImplementationOnce(async () => {
    committedBeforeGeneration=realm.create.mock.calls.some(([schema,value]:any[])=>schema==='ChildEntity'&&value.uuid==='child');
  });
  await backup.restoreChildren([child], []);
  expect(mockRegenerateReminders).toHaveBeenCalledTimes(1);
  expect(committedBeforeGeneration).toBe(true);
});


test.each([
  {...child, uuid: "child' OR TRUEPREDICATE"},
  {...child, measures: {bad: true}},
  {...child, reminders: 'not JSON'},
  {...child, reminders: [{...completeChild.reminders[0],uuid:'same'}, {...completeChild.reminders[0],uuid:'same'}]},
  {...child, favoritegames: ['12']},
])('rejects malformed nested records or unsafe profile identifiers before live writes', async value => {
  await expect(backup.restoreChildren([value], [])).rejects.toThrow();
  expect(userData.openRealm).not.toHaveBeenCalled();
});
test('invalid control bytes inside text are rejected rather than silently changing records', () => {
  const invalid = JSON.stringify([{...child, childName: 'A B'}]).replace('A B', 'A' + String.fromCharCode(1) + 'B');
  expect(() => parseBackupChildren(invalid)).toThrow();
  expect(parseBackupChildren(JSON.stringify([{...child, comment: 'line 1\nline 2'}]))[0].comment).toBe('line 1\nline 2');
});
test('a large multilingual multi-profile import retains all nested records and is repeatable without duplicates', async () => {
  const data = Array.from({length: 500}, (_, index) => ({...completeChild, uuid: `child-${index}`,
    childName: index % 2 ? 'عائشَہ' : 'فاطِمة', isExpected: index % 2 ? 'true' : 'false'}));
  let saved: any[] = [];
  realm.deleteAll.mockImplementation(() => {saved = [];});
  realm.create.mockImplementation((_schema: string, value: any) => saved.push(JSON.parse(JSON.stringify(value))));
  for (let repeat = 0; repeat < 2; repeat++) {
    await backup.restoreChildren(data, []);
    expect(saved).toHaveLength(500);
    expect(new Set(saved.map(value => value.uuid)).size).toBe(500);
    expect(saved[42].measures).toEqual(data[42].measures);
    expect(saved[43].reminders).toEqual(data[43].reminders);
    expect(saved[43].childName).toBe('عائشَہ');
    expect(saved[43].checkedMilestones).toEqual(data[43].checkedMilestones);
    expect(saved[43].favoriteadvices).toEqual(data[43].favoriteadvices);
  }
});

const modernSnapshot = {
  format: 'bebbo-snapshot', version: 1,
  context: {flavour: 'bebbo', country: '1', language: 'en'},
  children: [{...child, photoUri: ''}], settings: {},
  preferences: {growthEnabled: true, developmentEnabled: true, vchcEnabled: true}, photos: {},
};
const protectedFile = (version: 3 | 4) => JSON.stringify({
  format: 'bebbo-backup', version, ...(version === 4 ? {protection: 'passphrase'} : {}),
  kdf: 'pbkdf2-sha256', iterations: 600000, salt: '1'.repeat(64), iv: '1'.repeat(32),
  cipher: 'AAAA', mac: '2'.repeat(64),
});
function selectJsonFile(text: string) {
  jest.mocked(pick).mockResolvedValueOnce([{uri:'content://backup',name:'mybackup.json'}] as any);
  jest.mocked(keepLocalCopy).mockResolvedValueOnce([{status:'success',sourceUri:'content://backup',localUri:'file:///cache/selected'}]);
  jest.mocked(RNFS.readFile).mockResolvedValueOnce(text);
}

test('Drive export without a passphrase encrypts the full snapshot with the app key',async()=>{
  jest.mocked(requestBackupPassword).mockResolvedValueOnce({protection:'none'});
  await expect(backup.export()).resolves.toBe(true);
  const file=JSON.parse(drive.createFileMultipart.mock.calls[0][0].content);
  expect(file).toMatchObject({format:'bebbo-backup',version:2,cipher:expect.any(String),mac:expect.any(String)});
  expect(file).not.toHaveProperty('payload');
  expect(crypto.encrypt).toHaveBeenCalledWith(expect.any(String),encryptionsKey,file.iv,'aes-256-cbc');
  expect(JSON.parse(crypto.encrypt.mock.calls[0][0])).toMatchObject({format:'bebbo-snapshot',children:[child]});
  expect(crypto.pbkdf2).not.toHaveBeenCalled();
});

test('cancelling the protection choice creates no local file and permits another attempt',async()=>{
  jest.mocked(requestBackupPassword).mockResolvedValueOnce({protection:'cancel'});
  await expect(backup.exportToFile()).resolves.toBe(false);
  expect(userData.openRealm).not.toHaveBeenCalled();
  expect(RNFS.writeFile).not.toHaveBeenCalled();
  expect(saveDocuments).not.toHaveBeenCalled();
  jest.mocked(requestBackupPassword).mockResolvedValueOnce({protection:'none'});
  jest.mocked(saveDocuments).mockResolvedValueOnce([{uri:'content://saved',name:'mybackup.json',error:null}]);
  await expect(backup.exportToFile()).resolves.toBe(true);
  const text=jest.mocked(RNFS.writeFile).mock.calls[0][1] as string;
  const file=JSON.parse(Platform.OS==='android' ? JSON.parse(text) : text);
  expect(file).toMatchObject({version:2,cipher:expect.any(String),mac:expect.any(String)});
  expect(file).not.toHaveProperty('payload');
  expect(crypto.encrypt).toHaveBeenCalledWith(expect.any(String),encryptionsKey,file.iv,'aes-256-cbc');
});

test.each([false,true])('unprotected local backups import without a prompt (Android quoting: %s)',async quoted=>{
  const text=JSON.stringify({format:'bebbo-backup',version:4,protection:'none',payload:modernSnapshot});
  selectJsonFile(quoted ? JSON.stringify(text) : text);
  await expect(backup.readLocalBackup()).resolves.toEqual(modernSnapshot);
  expect(requestBackupPassword).not.toHaveBeenCalled();
  expect(crypto.decrypt).not.toHaveBeenCalled();
  expect(realm.write).not.toHaveBeenCalled();
});

test('unprotected Drive preview imports without a passphrase prompt',async()=>{
  jest.mocked(RNFS.readFile).mockResolvedValueOnce(JSON.stringify({format:'bebbo-backup',version:4,protection:'none',payload:modernSnapshot}));
  await expect(backup.import1(navigation,'en',jest.fn(),[],[])).resolves.toEqual(modernSnapshot);
  expect(requestBackupPassword).not.toHaveBeenCalled();
  expect(crypto.decrypt).not.toHaveBeenCalled();
  expect(realm.write).not.toHaveBeenCalled();
});

test.each([3,4] as const)('protected version %s requests a passphrase and validates the decrypted snapshot',async version=>{
  selectJsonFile(protectedFile(version));
  crypto.decrypt.mockResolvedValueOnce(JSON.stringify(modernSnapshot));
  await expect(backup.readLocalBackup()).resolves.toEqual(modernSnapshot);
  expect(requestBackupPassword).toHaveBeenCalledWith('unlock');
  expect(crypto.decrypt).toHaveBeenCalledTimes(1);
  expect(realm.write).not.toHaveBeenCalled();
});

test('cancelling unlock leaves the selected protected file and device profiles unchanged',async()=>{
  selectJsonFile(protectedFile(4));
  jest.mocked(requestBackupPassword).mockResolvedValueOnce({protection:'cancel'});
  await expect(backup.readLocalBackup()).resolves.toBeNull();
  expect(crypto.decrypt).not.toHaveBeenCalled();
  expect(realm.write).not.toHaveBeenCalled();
});

test('an unprotected choice cannot bypass unlocking a protected backup',async()=>{
  selectJsonFile(protectedFile(4));
  jest.mocked(requestBackupPassword).mockResolvedValueOnce({protection:'none'});
  await expect(backup.readLocalBackup()).rejects.toThrow('Unsupported');
  expect(crypto.decrypt).not.toHaveBeenCalled();
  expect(realm.write).not.toHaveBeenCalled();
});

test('unprotected imports still validate the contents before any profile replacement',async()=>{
  selectJsonFile(JSON.stringify({format:'bebbo-backup',version:4,protection:'none',payload:{...modernSnapshot,children:[{uuid:'invalid'}]}}));
  await expect(backup.readLocalBackup()).rejects.toThrow('invalid child data');
  expect(requestBackupPassword).not.toHaveBeenCalled();
  expect(realm.write).not.toHaveBeenCalled();
});

test.each([false,true])('app-key encrypted local snapshots import without a passphrase (Android quoting: %s)',async quoted=>{
  const text=JSON.stringify({format:'bebbo-backup',version:2,iv:'1'.repeat(32),cipher:'AAAA',mac:'2'.repeat(64)});
  selectJsonFile(quoted ? JSON.stringify(text) : text);
  crypto.decrypt.mockResolvedValueOnce(JSON.stringify(modernSnapshot));
  await expect(backup.readLocalBackup()).resolves.toEqual(modernSnapshot);
  expect(requestBackupPassword).not.toHaveBeenCalled();
  expect(crypto.decrypt).toHaveBeenCalledWith('AAAA',encryptionsKey,'1'.repeat(32),'aes-256-cbc');
  expect(realm.write).not.toHaveBeenCalled();
});

test('app-key encrypted Drive snapshots import without a passphrase',async()=>{
  jest.mocked(RNFS.readFile).mockResolvedValueOnce(JSON.stringify({format:'bebbo-backup',version:2,iv:'1'.repeat(32),cipher:'AAAA',mac:'2'.repeat(64)}));
  crypto.decrypt.mockResolvedValueOnce(JSON.stringify(modernSnapshot));
  await expect(backup.import1(navigation,'en',jest.fn(),[],[])).resolves.toEqual(modernSnapshot);
  expect(requestBackupPassword).not.toHaveBeenCalled();
  expect(realm.write).not.toHaveBeenCalled();
});

test('app-key encrypted imports validate the snapshot before any profile replacement',async()=>{
  selectJsonFile(JSON.stringify({format:'bebbo-backup',version:2,iv:'1'.repeat(32),cipher:'AAAA',mac:'2'.repeat(64)}));
  crypto.decrypt.mockResolvedValueOnce(JSON.stringify({...modernSnapshot,children:[{uuid:'invalid'}]}));
  await expect(backup.readLocalBackup()).rejects.toThrow('invalid child data');
  expect(realm.write).not.toHaveBeenCalled();
});

test.each(['local','drive'])('encryption failure never saves plaintext for a %s export without a passphrase',async destination=>{
  jest.mocked(requestBackupPassword).mockResolvedValueOnce({protection:'none'});
  crypto.encrypt.mockRejectedValueOnce(new Error('Encryption failed'));
  await expect(destination === 'local' ? backup.exportToFile() : backup.export()).rejects.toThrow('Encryption failed');
  expect(RNFS.writeFile).not.toHaveBeenCalled();
  expect(drive.createFileMultipart).not.toHaveBeenCalled();
});


test('legacy Settings imports succeed after profile commit when notification scheduling fails', async () => {
  mockRegenerateReminders.mockRejectedValueOnce(new Error('Channel unavailable'));
  await expect(backup.importFromFile([child], navigation, [], jest.fn(), [], 'en')).resolves.toBe('Imported');
  expect(realm.create).toHaveBeenCalledWith('ChildEntity', expect.objectContaining({uuid: 'child'}), 'modified');
  const data = await dataRealmCommon.openRealm();
  expect(data!.objects('ConfigSettings').filtered('key == $0', 'userName')[0].value).toBe('Current caregiver');
  expect(data!.objects('ConfigSettings').filtered('key == $0', '__backup_restore_v1')).toHaveLength(0);
  expect(data!.objects('ConfigSettings').filtered('key == $0', '__backup_reminder_repair_v1')).toHaveLength(1);
  expect(navigation.navigate).toHaveBeenCalledWith('LoadingScreen', {apiJsonData: [], prevPage: 'ImportScreen'});
});


test.each([true, {}, [], NaN, Infinity])('rejects unsupported measurement-array values (%j) before starting restore recovery', async weight => {
  const source = {...child, measures: [{uuid: 'measurement', weight, height: '40'}]};
  await expect(backup.restoreChildren([source], [])).rejects.toThrow('invalid measurement values');
  expect(userData.openRealm).not.toHaveBeenCalled();
  expect(realm.write).not.toHaveBeenCalled();
});

test('historical JSON-string measurements still accept numeric values for legacy conversion', () => {
  const source = {...child, measures: JSON.stringify([{uuid: 'old', length: 40, weight: 3500}])};
  expect(validateBackupChildren([source])).toEqual([source]);
});


test.each([3.5, 0, null, undefined])('accepts measurement-array values (%j) for string conversion', weight => {
  const source = {...child, measures: [{uuid: 'measurement', weight, height: 40}]};
  expect(validateBackupChildren([source])).toEqual([source]);
});


test.each([[42], {}, true])('invalid historical length is rejected before creating restore recovery (%j)', async length => {
  const source = {...child, measures: JSON.stringify([{length, weight:3500, didChildGetVaccines:false}])};
  await expect(backup.restoreChildren([source], [])).rejects.toThrow('invalid measurement values');
  expect(userData.openRealm).not.toHaveBeenCalled();
});
