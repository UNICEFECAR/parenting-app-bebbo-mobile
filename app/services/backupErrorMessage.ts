import type {TFunction} from 'i18next';
const messages: Record<string,string> = {
  'Backup preview expired. Select the backup again':'backupPreviewExpired',
  'Incorrect passphrase or damaged backup':'backupUnlockFailed',
  'A backup passphrase must contain at least 6 characters':'backupPassphraseTooShort',
  'Restore interrupted: retry recovery or keep the previous data':'backupRecoveryRequired',
};
export function backupErrorMessage(error: unknown, t: TFunction, operation: 'export' | 'import'): string {
  if(error instanceof Error && Object.prototype.hasOwnProperty.call(messages,error.message)) return String(t(messages[error.message]));
  // Display localized copy rather than exposing internal error details.
  return String(t(operation === 'export' ? 'backupExportFailed' : 'backupImportFailed', {
    defaultValue: String(t('generalError')),
  }));
}
