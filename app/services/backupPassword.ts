export type BackupPasswordMode = 'create' | 'unlock';
export type BackupPasswordResult =
  | {protection: 'passphrase'; passphrase: string}
  | {protection: 'none'}
  | {protection: 'cancel'};
type Handler = (mode: BackupPasswordMode) => Promise<BackupPasswordResult>;
let handler: Handler | undefined;
export function installBackupPasswordHandler(next: Handler): () => void {
  handler = next;
  return () => {if (handler === next) handler = undefined;};
}
/** Secrets stay in the mounted prompt/operation, never Redux, navigation or disk. */
export function requestBackupPassword(mode: BackupPasswordMode): Promise<BackupPasswordResult> {
  if (!handler) return Promise.reject(new Error('Backup passphrase prompt unavailable'));
  return handler(mode);
}
let busy = false;
const busyListeners = new Set<(value: boolean) => void>();
export function setBackupOperationBusy(value: boolean) {busy = value; busyListeners.forEach(listener=>listener(value));}
export function subscribeBackupBusy(listener: (value: boolean)=>void) {listener(busy);busyListeners.add(listener);return ()=>{busyListeners.delete(listener);};}
