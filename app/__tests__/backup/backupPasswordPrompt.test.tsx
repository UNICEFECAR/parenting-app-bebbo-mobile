import type {TFunction} from 'i18next';
import en from '../../instances/bebboDev/assets/locale/en';
import {confirmBackupReplacement} from '../../services/confirmBackupReplacement';
import React from 'react';
import TestRenderer,{act} from 'react-test-renderer';
import {Alert, AppState, TextInput, Modal, ActivityIndicator, Text} from 'react-native';
import BackupPasswordPrompt from '../../components/BackupPasswordPrompt';
import {BackupPasswordResult, requestBackupPassword, setBackupOperationBusy} from '../../services/backupPassword';
import {getBackupPreview, holdBackupPreview, clearBackupPreviews} from '../../services/backupPreview';
import {useBackupOperationBusy} from '../../customHooks/useBackupOperationBusy';
import OverlayLoadingComponent from '../../components/OverlayLoadingComponent';
jest.mock('react-i18next',()=>({useTranslation:()=>({t:(_key:string,options:any)=>options?.defaultValue||_key})}));
jest.mock('react-native-aes-crypto',()=>({}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:require('react-native').View}));

describe('Backup passphrase prompt', () => {
let view:TestRenderer.ReactTestRenderer,change:(value:string)=>void;
beforeEach(()=>{jest.spyOn(AppState,'addEventListener').mockImplementation((_type,handler:any)=>{change=handler;return {remove:jest.fn()};});act(()=>{view=TestRenderer.create(<BackupPasswordPrompt/>);});});
afterEach(()=>{act(()=>view.unmount());setBackupOperationBusy(false);clearBackupPreviews();jest.restoreAllMocks();});
test('export requires a matching passphrase, then clears both fields',async()=>{
 let result:Promise<BackupPasswordResult>;act(()=>{result=requestBackupPassword('create');});
 const fields=view.root.findAllByType(TextInput);expect(fields).toHaveLength(2);expect(fields.every(f=>f.props.secureTextEntry&&f.props.autoCorrect===false)).toBe(true);
 const confirm=()=>view.root.findAllByProps({testID:'backup-passphrase-continue'})[0];expect(confirm().props.disabled).toBe(true);
 act(()=>{fields[0].props.onChangeText('several separate words');fields[1].props.onChangeText('wrong words');});expect(confirm().props.disabled).toBe(true);
 act(()=>fields[1].props.onChangeText('several separate words'));expect(confirm().props.disabled).toBe(false);act(()=>confirm().props.onPress());act(()=>view.root.findByType(Modal).props.onDismiss());await expect(result!).resolves.toEqual({protection:'passphrase',passphrase:'several separate words'});
 expect(view.root.findByType(Modal).props.visible).toBe(false);expect(view.root.findAllByType(TextInput).every(f=>f.props.value==='')).toBe(true);
});
test('backgrounding cancels the prompt and clears secrets',async()=>{
 let result:Promise<BackupPasswordResult>;act(()=>{result=requestBackupPassword('unlock');});act(()=>view.root.findByType(TextInput).props.onChangeText('private test passphrase'));act(()=>change('background'));act(()=>view.root.findByType(Modal).props.onDismiss());await expect(result!).resolves.toEqual({protection:'cancel'});expect(view.root.findByType(Modal).props.visible).toBe(false);
});
test('a system dialog preserves a legacy preview, but leaving the app clears it',()=>{
 const children=[{uuid:'legacy-child'}];const id=holdBackupPreview(children);
 act(()=>change('inactive'));
 expect(getBackupPreview(id)).toBe(children);
 act(()=>change('active'));
 expect(getBackupPreview(id)).toBe(children);
 act(()=>change('background'));
 expect(()=>getBackupPreview(id)).toThrow('expired');
});
test('screen and global backup loaders display one spinner across the busy handoff',()=>{
 const ScreenLoader=()=>{
  const busy=useBackupOperationBusy();
  return <OverlayLoadingComponent loading={!busy}/>;
 };
 act(()=>view.update(<><ScreenLoader/><BackupPasswordPrompt/></>));
 expect(view.root.findAllByType(ActivityIndicator)).toHaveLength(1);
 act(()=>setBackupOperationBusy(true));
 expect(view.root.findAllByType(ActivityIndicator)).toHaveLength(1);
 act(()=>setBackupOperationBusy(false));
 expect(view.root.findAllByType(ActivityIndicator)).toHaveLength(1);
});
test('text inputs retain system font scaling',()=>{act(()=>{void requestBackupPassword('create');});for(const input of view.root.findAllByType(TextInput))expect(input.props.allowFontScaling).not.toBe(false);});
test('unlock permits an existing short normalised passphrase while creation requires six characters',()=>{
 act(()=>{void requestBackupPassword('unlock');});
 act(()=>view.root.findByType(TextInput).props.onChangeText('é'.repeat(5)));
 expect(view.root.findAllByProps({testID:'backup-passphrase-continue'})[0].props.disabled).toBe(false);
 act(()=>{void requestBackupPassword('create');});
 act(()=>{for(const input of view.root.findAllByType(TextInput))input.props.onChangeText('e\u0301'.repeat(5));});
 expect(view.root.findAllByProps({testID:'backup-passphrase-continue'})[0].props.disabled).toBe(true);
 act(()=>{for(const input of view.root.findAllByType(TextInput))input.props.onChangeText('e\u0301'.repeat(6));});
 expect(view.root.findAllByProps({testID:'backup-passphrase-continue'})[0].props.disabled).toBe(false);
});
test('import explains the existing passphrase without creation instructions or a repeat field',()=>{
 act(()=>{void requestBackupPassword('unlock');});
 const texts=view.root.findAllByType(Text).map(node=>node.props.children);
 expect(texts).toContain('backupUnlockPassphraseHelp');
 expect(texts).not.toContain('backupPassphraseHelp');
 expect(view.root.findAllByType(TextInput)).toHaveLength(1);
});
test('blur explains a short passphrase or mismatch and editing clears the error',()=>{
 act(()=>{void requestBackupPassword('create');});
 const fields=view.root.findAllByType(TextInput);
 const texts=()=>view.root.findAllByType(Text).map(node=>node.props.children);
 act(()=>{fields[0].props.onChangeText('short');fields[0].props.onBlur();});
 expect(texts()).toContain('backupPassphraseTooShort');
 act(()=>{fields[0].props.onChangeText('long enough');fields[1].props.onChangeText('different');fields[1].props.onBlur();});
 expect(texts()).not.toContain('backupPassphraseTooShort');
 expect(texts()).toContain('backupPassphraseMismatch');
 act(()=>fields[1].props.onChangeText('long enough'));
 expect(texts()).not.toContain('backupPassphraseMismatch');
 expect(view.root.findAllByProps({testID:'backup-passphrase-continue'})[0].props.disabled).toBe(false);
});

test('export can explicitly continue without a passphrase after showing the warning',async()=>{
 let result!:Promise<BackupPasswordResult>;
 act(()=>{result=requestBackupPassword('create');});
 act(()=>{for(const field of view.root.findAllByType(TextInput))field.props.onChangeText('temporary secret');});
 act(()=>view.root.findAllByProps({testID:'backup-protection-none'})[0].props.onPress());
 expect(view.root.findAllByType(TextInput)).toHaveLength(0);
 expect(view.root.findAllByType(Text).map(node=>node.props.children)).toContain('backupUnprotectedWarning');
 const confirm=view.root.findAllByProps({testID:'backup-passphrase-continue'})[0];
 expect(confirm.props.disabled).toBe(false);
 act(()=>confirm.props.onPress());
 act(()=>view.root.findByType(Modal).props.onDismiss());
 await expect(result).resolves.toEqual({protection:'none'});
});
test('backgrounding an unprotected selection cancels rather than authorizing export',async()=>{
 let result!:Promise<BackupPasswordResult>;
 act(()=>{result=requestBackupPassword('create');});
 act(()=>view.root.findAllByProps({testID:'backup-protection-none'})[0].props.onPress());
 act(()=>change('background'));
 act(()=>view.root.findByType(Modal).props.onDismiss());
 await expect(result).resolves.toEqual({protection:'cancel'});
 act(()=>{void requestBackupPassword('create');});
 expect(view.root.findAllByType(TextInput)).toHaveLength(2);
 expect(view.root.findAllByType(TextInput).every(field=>field.props.value==='')).toBe(true);
 expect(view.root.findAllByProps({testID:'backup-passphrase-continue'})[0].props.disabled).toBe(true);
});
test('an existing protected backup never offers a way to skip its passphrase',()=>{
 act(()=>{void requestBackupPassword('unlock');});
 expect(view.root.findAllByProps({testID:'backup-protection-none'})).toHaveLength(0);
 expect(view.root.findAllByType(TextInput)).toHaveLength(1);
 expect(view.root.findAllByProps({testID:'backup-passphrase-continue'})[0].props.disabled).toBe(true);
});

test('mismatch guidance appears while typing and updates when either field changes',()=>{
 act(()=>{void requestBackupPassword('create');});
 const fields=view.root.findAllByType(TextInput);
 const texts=()=>view.root.findAllByType(Text).map(node=>node.props.children);
 act(()=>{fields[0].props.onChangeText('first passphrase');fields[1].props.onChangeText('different passphrase');});
 expect(texts()).toContain('backupPassphraseMismatch');
 expect(view.root.findAllByProps({testID:'backup-passphrase-continue'})[0].props.disabled).toBe(true);
 act(()=>fields[0].props.onChangeText('different passphrase'));
 expect(texts()).not.toContain('backupPassphraseMismatch');
 expect(view.root.findAllByProps({testID:'backup-passphrase-continue'})[0].props.disabled).toBe(false);
 act(()=>fields[0].props.onChangeText('changed passphrase'));
 expect(texts()).toContain('backupPassphraseMismatch');
});

test('visibility controls preserve values, work independently and reset when reopened',()=>{
 act(()=>{void requestBackupPassword('create');});
 const fields=()=>view.root.findAllByType(TextInput);
 act(()=>{for(const field of fields())field.props.onChangeText('private passphrase');});
 act(()=>view.root.findAllByProps({testID:'backup-passphrase-visibility'})[0].props.onPress());
 expect(fields()[0].props.secureTextEntry).toBe(false);
 expect(fields()[1].props.secureTextEntry).toBe(true);
 expect(fields().map(field=>field.props.value)).toEqual(['private passphrase','private passphrase']);
 expect(view.root.findAllByProps({testID:'backup-passphrase-visibility'})[0].props.accessibilityLabel).toContain('backupHidePassphrase');
 act(()=>view.root.findAllByProps({testID:'backup-repeat-visibility'})[0].props.onPress());
 expect(fields()[1].props.secureTextEntry).toBe(false);
 act(()=>view.root.findAllByProps({testID:'backup-passphrase-visibility'})[0].props.onPress());
 expect(fields()[0].props.secureTextEntry).toBe(true);
 act(()=>change('background'));
 act(()=>view.root.findByType(Modal).props.onDismiss());
 act(()=>{void requestBackupPassword('unlock');});
 expect(fields()).toHaveLength(1);
 expect(fields()[0].props.secureTextEntry).toBe(true);
 expect(fields()[0].props.value).toBe('');
});
});

describe('Backup preview lifecycle', () => {
afterEach(()=>{clearBackupPreviews();jest.restoreAllMocks();});
test('navigation handle contains no child data and only the current preview can be read',()=>{
 const data={children:[{name:'Synthetic private name'}],photos:{one:'private bytes'}};const first=holdBackupPreview(data);expect(first).not.toContain('Synthetic');expect(getBackupPreview(first)).toBe(data);holdBackupPreview([]);expect(()=>getBackupPreview(first)).toThrow('expired');
});
test('expired or explicitly cleared previews cannot restore anything',()=>{
 jest.spyOn(Date,'now').mockReturnValue(0);const id=holdBackupPreview([]);jest.mocked(Date.now).mockReturnValue(31*60*1000);expect(()=>getBackupPreview(id)).toThrow('expired');const fresh=holdBackupPreview([]);clearBackupPreviews();expect(()=>getBackupPreview(fresh)).toThrow('expired');
});
test('an obsolete navigation handle cannot discard a newer valid preview',()=>{
 const stale=holdBackupPreview(['old']),current=holdBackupPreview(['current']);
 expect(()=>getBackupPreview(stale)).toThrow('expired');
 clearBackupPreviews(stale);
 expect(getBackupPreview(current)).toEqual(['current']);
});
});

describe('Backup replacement confirmation', () => {
const t = (key: string) => en.translation[key as keyof typeof en.translation] ?? key;
afterEach(() => jest.restoreAllMocks());
test.each(['cancel', 'dismiss', 'confirm'])('replacement requires the explicit confirm action (%s)', async action => {
  jest.spyOn(Alert, 'alert').mockImplementation((_title, message, buttons, options) => {
    expect(message).toContain('replaces all child and pregnancy profiles');
    expect(message).toContain('does not merge');
    if (action === 'dismiss') options?.onDismiss?.();
    else buttons?.[action === 'confirm' ? 1 : 0].onPress?.();
  });
  await expect(confirmBackupReplacement(t as unknown as TFunction)).resolves.toBe(action === 'confirm');
});
});
