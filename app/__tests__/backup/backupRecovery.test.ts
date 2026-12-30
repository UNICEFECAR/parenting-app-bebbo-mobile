jest.mock('react-native-aes-crypto',()=>({randomKey:jest.fn()}));
jest.mock('../../services/LocalNotifications',()=>({__esModule:true,default:{restoreChildReminderNotifications:jest.fn(),prepareChildReminderRestore:jest.fn()}}));
jest.mock('../../database/dbquery/userRealmCommon',()=>({userRealmCommon:{openRealm:jest.fn()}}));
jest.mock('../../database/dbquery/dataRealmCommon',()=>({dataRealmCommon:{openRealm:jest.fn()}}));
jest.mock('@dr.pogodin/react-native-fs',()=>({DocumentDirectoryPath:'/documents',exists:jest.fn().mockResolvedValue(true),readDir:jest.fn().mockResolvedValue([]),unlink:jest.fn()}));
import {commitPortableRestore,recoverPendingBackup} from '../../services/backupRecovery';
import {installBackupRuntime} from '../../services/backupRuntime';
import {userRealmCommon} from '../../database/dbquery/userRealmCommon';
import {dataRealmCommon} from '../../database/dbquery/dataRealmCommon';
import LocalNotifications from '../../services/LocalNotifications';
const profile=(id:string)=>({uuid:id,childName:'Synthetic',gender:40,autoChild:'false',birthDate:'2024-01-01',createdAt:'2024-01-01',updatedAt:'2024-01-01',photoUri:'',measures:[],reminders:[],favoriteadvices:[],favoritegames:[]});
const oldFlags={growthEnabled:true,developmentEnabled:false,vchcEnabled:true}, newFlags={growthEnabled:false,developmentEnabled:true,vchcEnabled:false};
let children:any[],settings:any[],failInsert=false,failSettings=false,failFlags=false,runtime:any,release:()=>void;
const journal=()=>settings.find(x=>x.key==='__backup_restore_v1');
beforeEach(()=>{
 jest.mocked(LocalNotifications.restoreChildReminderNotifications).mockReset().mockResolvedValue(false);
 jest.mocked(LocalNotifications.prepareChildReminderRestore).mockReset().mockResolvedValue(undefined);
 children=[profile('old')];settings=[{key:'userName',value:'Previous caregiver'},{key:'otherCountrySetting',value:'untouched'}];failInsert=false;failSettings=false;failFlags=false;
 const user={objects:()=>children,deleteAll:()=>{children=[];},create:(_s:string,c:any)=>{if(failInsert&&c.uuid==='two')throw new Error('insert failed');children.push({...c});},write:(work:()=>void)=>{const before=children;children=[...children];try{work();}catch(e){children=before;throw e;}}};
 const data={objects:()=>({filtered:(_q:string,key:string)=>settings.filter(x=>x.key===key)}),delete:(rows:any[])=>{settings=settings.filter(x=>!rows.includes(x));},create:(_s:string,x:any)=>{if(failSettings&&x.key==='userName')throw new Error('settings failed');settings.push({...x});},write:(work:()=>void)=>{const before=settings;settings=[...settings];try{work();}catch(e){settings=before;throw e;}}};
 jest.mocked(userRealmCommon.openRealm).mockResolvedValue(user as any);jest.mocked(dataRealmCommon.openRealm).mockResolvedValue(data as any);
 runtime={context:()=>({flavour:'bebbo',country:'1',language:'en'}),flags:()=>({...oldFlags}),applyFlags:jest.fn(async()=>{if(failFlags)throw new Error('persistence failed');}),regenerateReminders:jest.fn().mockResolvedValue(undefined),recoveryRequired:jest.fn()};release=installBackupRuntime(runtime);
});
afterEach(()=>release());
test('commits profiles and portable preferences, preserving unrelated country settings',async()=>{
 await commitPortableRestore([profile('one'),profile('two')],{userName:'Restored caregiver',currentActiveChildId:'two'},newFlags);
 expect(children.map(c=>c.uuid)).toEqual(['one','two']);expect(settings).toEqual(expect.arrayContaining([expect.objectContaining({key:'userName',value:'Restored caregiver'}),{key:'otherCountrySetting',value:'untouched'}]));expect(journal()).toBeUndefined();expect(runtime.applyFlags).toHaveBeenCalledWith(newFlags);
});
test('failed second insertion leaves original profiles and a durable retry journal',async()=>{
 failInsert=true;await expect(commitPortableRestore([profile('one'),profile('two')],{userName:'New'},newFlags)).rejects.toThrow('Restore interrupted');
 expect(children.map(c=>c.uuid)).toEqual(['old']);expect(journal()).toBeDefined();expect(runtime.recoveryRequired).toHaveBeenCalled();
 failInsert=false;await recoverPendingBackup();expect(children.map(c=>c.uuid)).toEqual(['one','two']);expect(journal()).toBeUndefined();
});
test.each(['settings','redux'])('a %s failure is recoverable and never clears the journal early',async(where)=>{
 failSettings=where==='settings';failFlags=where==='redux';await expect(commitPortableRestore([profile('one')],{userName:'New'},newFlags)).rejects.toThrow('Restore interrupted');
 expect(journal()).toBeDefined();expect(settings.find(x=>x.key==='userName').value).toBe('Previous caregiver');
 failSettings=false;failFlags=false;await recoverPendingBackup();expect(journal()).toBeUndefined();expect(settings.find(x=>x.key==='userName').value).toBe('New');expect(children).toHaveLength(1);
});
test('explicit rollback restores the complete previous dataset and flags after post-commit failure',async()=>{
 failFlags=true;await expect(commitPortableRestore([profile('one')],{userName:'New'},newFlags)).rejects.toThrow();failFlags=false;
 await recoverPendingBackup(true);expect(children.map(c=>c.uuid)).toEqual(['old']);expect(settings.find(x=>x.key==='userName').value).toBe('Previous caregiver');expect(runtime.applyFlags).toHaveBeenLastCalledWith(oldFlags);expect(journal()).toBeUndefined();
});
test('rollback direction is durable when rollback itself is interrupted',async()=>{
 failFlags=true;await expect(commitPortableRestore([profile('one')],{userName:'New'},newFlags)).rejects.toThrow();await expect(recoverPendingBackup(true)).rejects.toThrow();expect(JSON.parse(journal().value).direction).toBe('rollback');
 failFlags=false;await recoverPendingBackup();expect(children.map(c=>c.uuid)).toEqual(['old']);expect(journal()).toBeUndefined();
});
test('repeated recovery after success never appends duplicate profiles',async()=>{
 await commitPortableRestore([profile('one')],{},newFlags);await recoverPendingBackup();await recoverPendingBackup();expect(children.map(c=>c.uuid)).toEqual(['one']);
});
test('corrupt recovery metadata is rejected without altering live data',async()=>{
 settings.push({key:'__backup_restore_v1',value:'{"version":99}'});await expect(recoverPendingBackup()).rejects.toThrow('invalid');expect(children.map(c=>c.uuid)).toEqual(['old']);expect(journal()).toBeDefined();
});

test('restore only permits reminders after the restored profiles and flags are committed',async()=>{
 runtime.regenerateReminders.mockImplementation(async()=>{
  const ids=['one','two'];
  expect(children.map(c=>c.uuid)).toEqual(ids);
  expect(runtime.applyFlags).toHaveBeenCalledWith(newFlags);
  expect(journal()).toBeUndefined();
  expect(settings.some(x=>x.key==='__backup_reminder_repair_v1')).toBe(true);
  expect(LocalNotifications.prepareChildReminderRestore).toHaveBeenCalledWith(ids,['old']);
  return true;
 });
 await commitPortableRestore([profile('one'),profile('two')],{},newFlags);
 expect(runtime.regenerateReminders).toHaveBeenCalledTimes(1);
 expect(settings.some(row=>row.key==='__backup_reminder_repair_v1')).toBe(false);
});

test('failed profile insertion never removes reminder deletion protection',async()=>{
 failInsert=true;
 await expect(commitPortableRestore([profile('one'),profile('two')],{},newFlags)).rejects.toThrow('Restore interrupted');
 expect(LocalNotifications.restoreChildReminderNotifications).not.toHaveBeenCalled();
});

test('reminder eligibility failure retains the journal for retry and rollback restores only previous profiles',async()=>{
 jest.mocked(LocalNotifications.prepareChildReminderRestore).mockRejectedValueOnce(new Error('disk full'));
 await expect(commitPortableRestore([profile('one')],{},newFlags)).rejects.toThrow('Restore interrupted');
 expect(journal()).toBeDefined();
 expect(runtime.recoveryRequired).toHaveBeenCalled();
 await recoverPendingBackup(true);
 expect(LocalNotifications.prepareChildReminderRestore).toHaveBeenLastCalledWith(['old'],['one']);
 expect(children.map(c=>c.uuid)).toEqual(['old']);
 expect(journal()).toBeUndefined();
});

test('startup repairs reminder eligibility for already-restored profiles without a pending journal',async()=>{
 children=[profile('previously-restored')];
 jest.mocked(LocalNotifications.restoreChildReminderNotifications).mockResolvedValueOnce(true);
 await recoverPendingBackup();
 expect(LocalNotifications.restoreChildReminderNotifications).toHaveBeenCalledWith(['previously-restored']);
 expect(runtime.regenerateReminders).toHaveBeenCalledTimes(1);
 expect(children.map(c=>c.uuid)).toEqual(['previously-restored']);
});

test('normal startup does not reset reminders when no restored child was blocked',async()=>{
 await recoverPendingBackup();
 expect(runtime.regenerateReminders).not.toHaveBeenCalled();
});

test('failed queue regeneration defers reminder repair without replaying the committed restore',async()=>{
 runtime.regenerateReminders.mockRejectedValueOnce(new Error('Redux persistence failed'));
 await expect(commitPortableRestore([profile('one')],{},newFlags)).resolves.toBeUndefined();
 expect(journal()).toBeUndefined();
 expect(settings.some(x=>x.key==='__backup_reminder_repair_v1')).toBe(true);
 children[0].name='Edited after restore';
 await recoverPendingBackup();
 expect(runtime.regenerateReminders).toHaveBeenCalledTimes(2);
 expect(children[0].name).toBe('Edited after restore');
 expect(settings.some(x=>x.key==='__backup_reminder_repair_v1')).toBe(false);
 expect(journal()).toBeUndefined();
});


test.each([new SyntaxError('damaged reminder JSON'), new Error('notification channel unavailable')])(
 'startup without a restore journal permits access when reminder repair fails (%s)', async error => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.mocked(LocalNotifications.restoreChildReminderNotifications).mockRejectedValue(error);
  try {
   await expect(recoverPendingBackup()).resolves.toBeUndefined();
   await expect(recoverPendingBackup()).resolves.toBeUndefined();
   await expect(recoverPendingBackup(true)).resolves.toBeUndefined();
   expect(children.map(c => c.uuid)).toEqual(['old']);
   expect(journal()).toBeUndefined();
   expect(runtime.recoveryRequired).not.toHaveBeenCalled();
  } finally {warn.mockRestore();}
 });

test('startup reminder regeneration failure also stays outside backup recovery without a journal', async () => {
 const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
 jest.mocked(LocalNotifications.restoreChildReminderNotifications).mockResolvedValue(true);
 runtime.regenerateReminders.mockRejectedValue(new Error('native scheduler unavailable'));
 try {
  await expect(recoverPendingBackup()).resolves.toBeUndefined();
  expect(children.map(c => c.uuid)).toEqual(['old']);
  expect(journal()).toBeUndefined();
 } finally {warn.mockRestore();}
});

 test.each(['measurementPlace','isChildMeasured','didChildGetVaccines'])('missing required normalized measurement %s is rejected before recovery starts',async key=>{
  const measure:any={uuid:'measure',weight:'',height:'',isChildMeasured:false,didChildGetVaccines:false,measurementPlace:0};
  delete measure[key];
  await expect(commitPortableRestore([{...profile('one'),measures:[measure]}],{},newFlags)).rejects.toThrow('invalid measurement records');
  expect(journal()).toBeUndefined();
  expect(children.map(c=>c.uuid)).toEqual(['old']);
 });
 test('an unmeasured record with empty values remains a valid restore',async()=>{
  const measure={uuid:'measure',weight:'',height:'',isChildMeasured:false,didChildGetVaccines:false,measurementPlace:0};
  await commitPortableRestore([{...profile('one'),measures:[measure]}],{},newFlags);
  expect(children[0].measures).toEqual([measure]);
 });

test.each(['reminderTime','reminderDate','reminderType','uuid'])('unusable reminder missing %s does not block profiles or discard valid reminders',async key=>{
  const valid={uuid:'valid',reminderType:'healthCheckup',reminderDate:1700000000000,reminderTime:1700000060000,reminderDateDefined:1700000000000,reminderTimeDefined:1700000000000};
  const invalid:any={...valid,uuid:'invalid'};delete invalid[key];
  const input={...profile('one'),reminders:[valid,invalid]};
  await commitPortableRestore([input],{},newFlags);
  expect(children[0].reminders).toEqual([valid]);expect(input.reminders).toHaveLength(2);
  expect(journal()).toBeUndefined();expect(runtime.regenerateReminders).toHaveBeenCalled();
});
test('empty-string reminders restore as an empty list',async()=>{
  await commitPortableRestore([{...profile('one'),reminders:''}],{},newFlags);
  expect(children[0].reminders).toEqual([]);expect(journal()).toBeUndefined();
});
test.each(['createdAt','updatedAt','childName','gender','autoChild'])('missing required child property %s is rejected before the journal',async key=>{
  const input:any=profile('one');delete input[key];
  await expect(commitPortableRestore([input],{},newFlags)).rejects.toThrow('invalid child data');
  expect(children[0].uuid).toBe('old');expect(journal()).toBeUndefined();
});

test('rollback restores previously stored measurement text despite stricter incoming-backup validation',async()=>{
  const measure={uuid:'older',height:'4O',weight:'3.5xx',isChildMeasured:true,didChildGetVaccines:false,measurementPlace:0};
  children[0].measures=[measure];
  failFlags=true;
  await expect(commitPortableRestore([profile('new')],{},newFlags)).rejects.toThrow('Restore interrupted');
  await expect(recoverPendingBackup(true)).rejects.toThrow('persistence failed');
  expect(JSON.parse(journal().value).direction).toBe('rollback');
  failFlags=false;
  await recoverPendingBackup();
  expect(children[0]).toMatchObject({uuid:'old',measures:[measure]});expect(journal()).toBeUndefined();
});
test('a rollback target that fails validation does not abandon a usable forward recovery',async()=>{
  failFlags=true;await expect(commitPortableRestore([profile('new')],{},newFlags)).rejects.toThrow();
  const saved=JSON.parse(journal().value);saved.before.children[0].createdAt='invalid date';journal().value=JSON.stringify(saved);
  failFlags=false;
  await expect(recoverPendingBackup(true)).rejects.toThrow();
  expect(JSON.parse(journal().value).direction).toBe('forward');
  await recoverPendingBackup();expect(children[0].uuid).toBe('new');expect(journal()).toBeUndefined();
});

test('an interrupted first import can roll back to an empty previous dataset',async()=>{
  children=[];settings=[{key:'otherCountrySetting',value:'untouched'}];
  failFlags=true;
  await expect(commitPortableRestore([profile('first')],{userName:'New'},newFlags)).rejects.toThrow('Restore interrupted');
  await expect(recoverPendingBackup(true)).rejects.toThrow('persistence failed');
  expect(JSON.parse(journal().value).direction).toBe('rollback');
  failFlags=false;
  await recoverPendingBackup();
  expect(children).toEqual([]);expect(journal()).toBeUndefined();
  expect(settings).toEqual([{key:'otherCountrySetting',value:'untouched'}]);
  expect(runtime.applyFlags).toHaveBeenLastCalledWith(oldFlags);
});


test.each([{babyRating:'good'},{measurementPlace:1},{comment:42},{isMigrated:'true'},{photoUri:1},{plannedTermDate:'invalid date'}])('invalid optional properties are rejected before the restore journal (%j)',async properties=>{
  await expect(commitPortableRestore([{...profile('new'),...properties}],{},newFlags)).rejects.toThrow('invalid optional child properties');
  expect(journal()).toBeUndefined();expect(children[0].uuid).toBe('old');
});

test('ordinary startup repairs from committed profiles even when the old queue reports no repair needed',async()=>{
  runtime.repairReminders=jest.fn().mockResolvedValue(undefined);
  await recoverPendingBackup();
  expect(runtime.repairReminders).toHaveBeenCalledTimes(1);
  expect(LocalNotifications.restoreChildReminderNotifications).not.toHaveBeenCalled();
  expect(runtime.regenerateReminders).not.toHaveBeenCalled();
});
