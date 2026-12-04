import {createInstance} from 'i18next';
import {existsSync, readdirSync} from 'node:fs';
import {join, resolve} from 'node:path';
import en from '../../instances/bebboDev/assets/locale/en';
import {backupErrorMessage} from '../../services/backupErrorMessage';

const i18n = createInstance();
beforeAll(async () => {
  await i18n.init({lng: 'en', fallbackLng: false, resources: {en}});
});

const ordinaryFailures = [
  'Cannot unlock legacy backup',
  'Unsupported or damaged backup',
  'Backup exceeds the supported size',
  'A profile photo is missing or exceeds 8 MB',
  'Profile photos must be JPEG or PNG images up to 4096 pixels',
  'Backup photos exceed the supported size',
  'Invalid or oversized backup photo',
  'Backup photo attachment is missing',
  'Restore storage unavailable',
  'ENOENT: photo file not found',
  'Provider offline',
];

test.each(ordinaryFailures)('ordinary failure uses the operation message: %s', message => {
  expect(backupErrorMessage(new Error(message), i18n.t, 'export')).toBe(en.translation.backupExportFailed);
  expect(backupErrorMessage(new Error(message), i18n.t, 'import')).toBe(en.translation.backupImportFailed);
});

test.each([undefined, null, 'Unexpected failure', {message: 'Provider offline'}])('unknown error values use the operation message: %j', error => {
  expect(backupErrorMessage(error, i18n.t, 'export')).toBe(en.translation.backupExportFailed);
  expect(backupErrorMessage(error, i18n.t, 'import')).toBe(en.translation.backupImportFailed);
});

test.each([
  ['Incorrect passphrase or damaged backup', 'backupUnlockFailed'],
  ['A backup passphrase must contain at least 6 characters', 'backupPassphraseTooShort'],
  ['Backup preview expired. Select the backup again', 'backupPreviewExpired'],
  ['Restore interrupted: retry recovery or keep the previous data', 'backupRecoveryRequired'],
] as const)('keeps actionable guidance: %s', (message, key) => {
  expect(backupErrorMessage(new Error(message), i18n.t, 'import')).toBe(en.translation[key]);
});

test('locales without the new copy retain their translated general error', async () => {
  const untranslated = createInstance();
  await untranslated.init({lng: 'other', fallbackLng: false, resources: {
    other: {translation: {generalError: 'Localized general error'}},
  }});
  expect(backupErrorMessage(new Error('Provider offline'), untranslated.t, 'export')).toBe('Localized general error');
  expect(backupErrorMessage(new Error('Provider offline'), untranslated.t, 'import')).toBe('Localized general error');
});

const instances = resolve(__dirname, '../../instances');
const locales = readdirSync(instances, {withFileTypes: true})
  .filter(entry => entry.isDirectory())
  .flatMap(entry => {
    const directory = join(instances, entry.name, 'assets/locale');
    return existsSync(directory) ? readdirSync(directory)
      .filter(file => file.endsWith('.ts') && file !== 'availableLanguage.ts')
      .map(file => [entry.name + '/' + file, join(directory, file)]) : [];
  });

test.each(locales)('uses translated backup messages in %s', async (_name, file) => {
  const resource = require(file).default;
  const translation = resource.translation;
  for (const key of ['backupExportFailed', 'backupImportFailed', 'backupUnlockFailed']) {
    expect(typeof translation[key]).toBe('string');
    expect(translation[key].trim().length).toBeGreaterThan(0);
  }
  const translated = createInstance();
  await translated.init({lng: 'local', fallbackLng: false, resources: {local: resource}});
  expect(backupErrorMessage(new Error('Backup exceeds the supported size'), translated.t, 'export')).toBe(translation.backupExportFailed);
  expect(backupErrorMessage(new Error('Backup photo attachment is missing'), translated.t, 'import')).toBe(translation.backupImportFailed);
  expect(backupErrorMessage(new Error('Incorrect passphrase or damaged backup'), translated.t, 'import')).toBe(translation.backupUnlockFailed);
  for (const key of ['backupLegacyUnlockFailed', 'backupDamaged', 'backupSizeLimit', 'backupPhotoUnavailable', 'backupPhotoFormat', 'backupPhotoSizeLimit']) {
    expect(translation).not.toHaveProperty(key);
  }
});
