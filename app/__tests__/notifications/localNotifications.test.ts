/** @jest-environment-options {"customExportConditions":["node","node-addons"]} */
/* Scheduling, upgrade migration and tap delivery share one regression suite. */
export {};
jest.mock('../../services/reminderRepair',()=>({automaticRepairToken:jest.fn().mockResolvedValue(undefined),markAutomaticRepairRequired:jest.fn().mockResolvedValue(undefined),pendingReminderDeletions:jest.fn().mockResolvedValue([]),completeReminderDeletions:jest.fn().mockResolvedValue(undefined)}));
jest.mock('../../instances',()=>({appConfig:{}}));
jest.mock('uuid',()=>({v4:()=>String(Math.random())}));
jest.mock('react-native-notify-kit', () => ({
  __esModule: true,
  default: Object.fromEntries([
    'setNotificationConfig', 'createChannel', 'getTriggerNotifications', 'createTriggerNotification',
    'cancelTriggerNotification', 'cancelTriggerNotifications', 'cancelNotification',
    'cancelDisplayedNotifications', 'getDisplayedNotifications', 'requestPermission',
    'setBadgeCount', 'getInitialNotification', 'onBackgroundEvent', 'onForegroundEvent',
  ].map(name => [name, jest.fn()])),
  AlarmType: { SET_EXACT_AND_ALLOW_WHILE_IDLE: 3 }, AndroidImportance: { HIGH: 4 },
  TriggerType: { TIMESTAMP: 0 }, EventType: { PRESS: 1, ACTION_PRESS: 2, DELIVERED: 3 },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true, default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() },
}));
jest.mock('../../specs/NativeLegacyNotifications', () => ({
  __esModule: true, default: { getPendingNotifications: jest.fn(), completeMigration: jest.fn(), getNotificationColor: jest.fn() },
}));

let local: any, api: any, legacy: any, storage: Map<string, string>, pending: Map<string, any>;
const future = () => Date.now() + 600000;
const oldReminder = () => ({ id: '123', timestamp: future(), title: 'Reminder', body: 'Visit',
  data: { notitype: 'vcr', uuid: 'child-1' } });
beforeEach(() => {
  jest.resetModules();
  Object.defineProperty(require('react-native').Platform, 'OS', { configurable: true, value: 'android' });
  api = require('react-native-notify-kit').default;
  legacy = require('../../specs/NativeLegacyNotifications').default;
  storage = new Map(); pending = new Map();
  const asyncStorage = require('@react-native-async-storage/async-storage').default;
  asyncStorage.getItem.mockImplementation(async (key: string) => storage.get(key) ?? null);
  asyncStorage.setItem.mockImplementation(async (key: string, value: string) => storage.set(key, value));
  asyncStorage.removeItem.mockImplementation(async (key: string) => storage.delete(key));
  legacy.getPendingNotifications.mockResolvedValue('[]');
  legacy.getNotificationColor.mockResolvedValue('#2B2F84');
  api.getTriggerNotifications.mockImplementation(async () => [...pending.values()]);
  api.createTriggerNotification.mockImplementation(async (notification: any, trigger: any) => {
    pending.set(notification.id, { notification, trigger }); return notification.id;
  });
  api.cancelNotification.mockImplementation(async (id: string) => pending.delete(id));
  api.cancelTriggerNotification.mockImplementation(async (id: string) => pending.delete(id));
  api.cancelTriggerNotifications.mockImplementation(async () => pending.clear());
  local = require('../../services/LocalNotifications').default;
});

test('migrates old reminders before deleting legacy alarms and only once', async () => {
  legacy.getPendingNotifications.mockResolvedValue(JSON.stringify([oldReminder()]));
  await local.getAllScheduledLocalNotifications();
  expect(pending.get('123').notification.data).toMatchObject({ notitype: 'vcr', uuid: 'child-1' });
  expect(legacy.completeMigration).toHaveBeenCalledWith('["123"]');
  expect(legacy.completeMigration.mock.invocationCallOrder[0])
    .toBeGreaterThan(api.createTriggerNotification.mock.invocationCallOrder[0]);
  await local.getAllScheduledLocalNotifications();
  expect(legacy.getPendingNotifications).toHaveBeenCalledTimes(1);
  expect(storage.get('local-reminders-migrated-v2')).toBe('1');
  expect(api.setNotificationConfig).toHaveBeenCalledWith({ ios: { handleRemoteNotifications: false } });
});

test('failed replacement preserves legacy alarms and retries on the next operation', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  legacy.getPendingNotifications.mockResolvedValue(JSON.stringify([oldReminder()]));
  api.createTriggerNotification.mockRejectedValueOnce(new Error('native failure'));
  await local.getAllScheduledLocalNotifications();
  expect(legacy.completeMigration).not.toHaveBeenCalled();
  expect(storage.has('local-reminders-migrated-v2')).toBe(false);
  await local.getAllScheduledLocalNotifications();
  expect(legacy.completeMigration).toHaveBeenCalledTimes(1);
  warn.mockRestore();
});

test('retains last-nine-digit IDs, the reminders channel and routing data', async () => {
  await local.schduleNotification(new Date(future()), 'Title', 'Body', '1234567890123', 'hcr', 'child');
  const item = pending.get('567890123');
  expect(item.notification).toMatchObject({ title: 'Title', body: 'Body',
    data: { notitype: 'hcr', uuid: 'child' }, android: { channelId: 'reminders', smallIcon: 'ic_notification' } });
});

test('ignores invalid and past dates', async () => {
  for (const date of [null, new Date(NaN), new Date(0), 'tomorrow'])
    await local.schduleNotification(date, '', '', '1', 'gw', 'child');
  expect(api.createTriggerNotification).not.toHaveBeenCalled();
});

test('serializes schedule, cancel-all, schedule and individual cancellation', async () => {
  const tasks = [local.schduleNotification(new Date(future()), '', '', '1', 'gw', 'a'),
    local.cancelAllReminderLocalNotification(),
    local.schduleNotification(new Date(future()), '', '', '2', 'cd', 'b')];
  await Promise.all(tasks);
  expect([...pending.keys()]).toEqual(['2']);
  await local.cancelReminderLocalNotification('2');
  expect(pending.size).toBe(0);
  expect(JSON.parse(storage.get('local-reminders-v2')!)).toEqual({});
});

test('updates an existing reminder without creating duplicate IDs', async () => {
  const date = new Date(future());
  await local.schduleNotification(date, 'Before', '', '1', 'gw', 'a');
  await local.schduleNotification(date, 'After', '', '1', 'gw', 'a');
  expect(pending.size).toBe(1);
  expect(pending.get('1').notification.title).toBe('After');
});

test('deleting a child cancels all its reminders while preserving a sibling and blocks stale queued scheduling', async () => {
  await Promise.all(['vcr', 'hcr', 'vc', 'gw'].map((type, index) =>
    local.schduleNotification(new Date(future()), '', '', String(index + 1), type, 'deleted')));
  await local.schduleNotification(new Date(future()), '', '', '10', 'vcr', 'sibling');
  await Promise.all([
    local.cancelChildReminderNotifications('deleted'),
    local.schduleNotification(new Date(future()), '', '', '11', 'vcr', 'deleted'),
  ]);
  expect([...pending.keys()]).toEqual(['10']);
  expect(Object.keys(JSON.parse(storage.get('local-reminders-v2')!))).toEqual(['10']);
  expect(JSON.parse(storage.get('local-reminders-deleted-children-v2')!)).toEqual(['deleted']);
});

test('deleted child alarms cannot return after initialization, including old migration records', async () => {
  storage.set('local-reminders-deleted-children-v2', JSON.stringify(['child-1']));
  legacy.getPendingNotifications.mockResolvedValue(JSON.stringify([oldReminder()]));
  await local.getAllScheduledLocalNotifications();
  expect(pending.size).toBe(0);
  await local.schduleNotification(new Date(future()), '', '', '123', 'vcr', 'child-1');
  expect(pending.size).toBe(0);
});

test.each(['ios', 'android'])('restoring a deleted child permits fresh reminders across restart on %s', async os => {
  Object.defineProperty(require('react-native').Platform, 'OS', { configurable: true, value: os });
  await local.schduleNotification(new Date(future()), 'Old alarm', '', '1', 'vcr', 'restored');
  await local.cancelChildReminderNotifications('restored');
  await local.cancelChildReminderNotifications('still-deleted');
  await local.restoreChildReminderNotifications(['restored', 'sibling']);
  // Eligibility alone must not recreate the alarms from before deletion.
  expect(pending.size).toBe(0);
  expect(JSON.parse(storage.get('local-reminders-deleted-children-v2')!)).toEqual(['still-deleted']);
  // A new service instance reloads persisted eligibility, using the same OS mocks.
  local = new local.constructor();
  await local.schduleNotification(new Date(future()), 'Restored vaccine', '', '2', 'vcr', 'restored');
  await local.schduleNotification(new Date(future()), 'Restored checkup', '', '3', 'hcr', 'restored');
  await local.schduleNotification(new Date(future()), 'Stale job', '', '4', 'vcr', 'still-deleted');
  expect([...pending.keys()]).toEqual(['2', '3']);
});

test('failed restore eligibility persistence keeps deletion protection until a successful retry', async () => {
  await local.cancelChildReminderNotifications('restored');
  const asyncStorage = require('@react-native-async-storage/async-storage').default;
  asyncStorage.setItem.mockRejectedValueOnce(new Error('disk full'));
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  await expect(local.restoreChildReminderNotifications(['restored'])).rejects.toThrow('disk full');
  await local.schduleNotification(new Date(future()), '', '', '1', 'vcr', 'restored');
  expect(pending.size).toBe(0);
  expect(JSON.parse(storage.get('local-reminders-deleted-children-v2')!)).toEqual(['restored']);
  await local.restoreChildReminderNotifications(['restored']);
  await local.schduleNotification(new Date(future()), '', '', '2', 'vcr', 'restored');
  expect([...pending.keys()]).toEqual(['2']);
  warn.mockRestore();
});

test('rollback blocks abandoned restore profiles again while allowing the previous profiles', async () => {
  await local.cancelChildReminderNotifications('restored');
  await local.restoreChildReminderNotifications(['restored'], ['previous']);
  await local.schduleNotification(new Date(future()), '', '', '1', 'vcr', 'restored');
  expect([...pending.keys()]).toEqual(['1']);
  await local.restoreChildReminderNotifications(['previous'], ['restored']);
  expect(pending.size).toBe(0);
  await local.schduleNotification(new Date(future()), '', '', '2', 'vcr', 'restored');
  await local.schduleNotification(new Date(future()), '', '', '3', 'vcr', 'previous');
  expect([...pending.keys()]).toEqual(['3']);
});

test('child deletion removes iOS overflow as well as currently scheduled requests', async () => {
  Object.defineProperty(require('react-native').Platform, 'OS', {configurable: true, value: 'ios'});
  await Promise.all(Array.from({length: 70}, (_, i) =>
    local.schduleNotification(new Date(future() + i * 1000), '', '', String(i + 1), 'vcr', 'deleted')));
  expect(pending.size).toBe(64);
  await local.cancelChildReminderNotifications('deleted');
  expect(pending.size).toBe(0);
  expect(JSON.parse(storage.get('local-reminders-v2')!)).toEqual({});
});

test('disabling health/vaccination reminders preserves growth and development alarms', async () => {
  await Promise.all(['gw', 'cd', 'vc', 'hc', 'vcr', 'hcr'].map((type, index) =>
    local.schduleNotification(new Date(future()), '', '', String(index + 1), type, 'child')));
  await local.cancelReminderNotificationsByType(['vc', 'hc', 'vcr', 'hcr']);
  expect([...pending.values()].map(item => item.notification.data.notitype)).toEqual(['gw', 'cd']);
  const saved = JSON.parse(storage.get('local-reminders-v2')!);
  expect(Object.keys(saved)).toEqual(['1', '2']);
});

test('clearing delivered notifications clears the iOS badge and leaves future reminders intact', async () => {
  Object.defineProperty(require('react-native').Platform, 'OS', { configurable: true, value: 'ios' });
  await local.schduleNotification(new Date(future()), '', '', '1', 'gw', 'a');
  await local.removeAllDeliveredLocalNotifications();
  expect(api.cancelDisplayedNotifications).toHaveBeenCalled();
  expect(api.setBadgeCount).toHaveBeenCalledWith(0);
  expect(pending.size).toBe(1);
});

test('buffers a cold-start press until navigation is ready, then deduplicates it', async () => {
  const notification = { id: '123', data: { notitype: 'cd', uuid: 'child' } };
  await local.rememberPress(notification);
  const listener = jest.fn().mockReturnValue(false);
  local.subscribeToPress(listener);
  await local.flushPendingPress();
  expect(storage.has('local-reminder-pending-press-v2')).toBe(true);
  listener.mockReturnValue(true); listener.mockClear();
  await local.flushPendingPress();
  await local.rememberPress(notification);
  expect(listener).toHaveBeenCalledTimes(1);
  expect(listener).toHaveBeenCalledWith({ data: notification.data, userInteraction: true });
  expect(storage.has('local-reminder-pending-press-v2')).toBe(false);
});

test('delivery and remote messages do not navigate', async () => {
  const listener = jest.fn(); local.subscribeToPress(listener);
  await local.handleEvent({ type: 3, detail: { notification: oldReminder() } });
  await local.rememberPress({ id: 'fcm', data: { type: 'articles', id: '12' } });
  expect(listener).not.toHaveBeenCalled();
});

test('iOS queues only 64 nearest requests and retains overflow for a later resume', async () => {
  Object.defineProperty(require('react-native').Platform, 'OS', { configurable: true, value: 'ios' });
  const reminders = Array.from({ length: 66 }, (_, index) => ({
    ...oldReminder(), id: String(index), timestamp: future() + index * 60000,
  }));
  legacy.getPendingNotifications.mockResolvedValue(JSON.stringify(reminders));
  await local.getAllScheduledLocalNotifications();
  expect(pending.size).toBe(64);
  expect(Object.keys(JSON.parse(storage.get('local-reminders-v2')!))).toHaveLength(66);
  await local.cancelReminderLocalNotification('0');
  expect(pending.has('64')).toBe(true);
});

test('a synchronous 55-reminder generation batch reconciles native alarms once', async () => {
  await local.getAllScheduledLocalNotifications();
  api.getTriggerNotifications.mockClear();
  const tasks = Array.from({length: 55}, (_, index) =>
    local.schduleNotification(new Date(future() + index * 60000), '', '', String(index), 'gw', 'child'));
  await Promise.all(tasks);
  expect(pending.size).toBe(55);
  expect(api.getTriggerNotifications).toHaveBeenCalledTimes(1);
  expect(Object.keys(JSON.parse(storage.get('local-reminders-v2')!))).toHaveLength(55);
});

describe.each(['android', 'ios'])('%s restored manual reminders', os => {
  const translate = (key: string, values?: any) => values ? `${key}:${values.reminderDateTime}` : key;
  const format = (value: any) => String(value);
  const savedChild = (id: string, timestamp: number, type = 'vaccine') => ({
    uuid: id, reminders: [{uuid: `${id}-appointment`, reminderType: type,
      reminderDate: timestamp + 3600000, reminderTime: timestamp + 3600000,
      reminderDateDefined: timestamp, reminderTimeDefined: timestamp}],
  });
  beforeEach(() => {
    Object.defineProperty(require('react-native').Platform, 'OS', {configurable: true, value: os});
  });

  test.each(['vaccine', 'healthCheckup'])('export, delete and restore re-arms the saved %s alert without editing it', async type => {
    const timestamp = Math.floor((Date.now() + 240000) / 1000) * 1000;
    const snapshot = JSON.parse(JSON.stringify([savedChild('restored', timestamp, type)]));
    await local.schduleNotification(new Date(timestamp), 'Reminder', 'Visit', timestamp, type === 'vaccine' ? 'vcr' : 'hcr', 'restored');
    await local.schduleNotification(new Date(timestamp + 60000), 'Reminder', 'Other', timestamp + 60000, 'vcr', 'other');
    await local.schduleNotification(new Date(timestamp + 120000), 'Reminder', 'Growth', 'automatic', 'gw', 'other');
    await local.cancelChildReminderNotifications('restored');
    expect([...pending.values()].some(item => item.notification.data.uuid === 'restored')).toBe(false);

    // Import commits child records and clears deletion protection before rearming.
    await local.restoreChildReminderNotifications(['restored', 'other']);
    const {restoreSavedReminders} = require('../../services/restoreSavedReminders');
    const children = [...snapshot, savedChild('other', timestamp + 60000)];
    await restoreSavedReminders(children, true, translate, format, format);
    const restored = pending.get('manual:restored:restored-appointment');
    expect(restored.trigger.timestamp).toBe(timestamp);
    expect(restored.notification.data).toMatchObject({uuid: 'restored', notitype: type === 'vaccine' ? 'vcr' : 'hcr'});
    expect(restored.notification.body).toContain(type === 'vaccine' ? 'vcrNoti2' : 'hcrNoti2');
    expect(pending.has('manual:other:other-appointment')).toBe(true);
    expect(pending.has('automatic')).toBe(true);
    expect(snapshot[0].reminders).toHaveLength(1);
    const calls = api.createTriggerNotification.mock.calls.length;
    await restoreSavedReminders(children, true, translate, format, format);
    expect(api.createTriggerNotification).toHaveBeenCalledTimes(calls);
  });

  test('respects disabled notifications and skips expired alerts', async () => {
    const {restoreSavedReminders} = require('../../services/restoreSavedReminders');
    const children = [savedChild('expired', Date.now() - 60000), savedChild('future', future())];
    await restoreSavedReminders(children, true, translate, format, format);
    expect(pending.size).toBe(1);
    await restoreSavedReminders(children, false, translate, format, format);
    expect(pending.size).toBe(0);
  });

  test('an unusable stored date or clock does not block valid saved alarms', async () => {
    const {restoreSavedReminders} = require('../../services/restoreSavedReminders');
    const timestamp=future();
    const invalidDate=savedChild('bad-date',timestamp);
    invalidDate.reminders[0].reminderDateDefined=Number.MAX_SAFE_INTEGER;
    const invalidClock=savedChild('bad-clock',timestamp);
    invalidClock.reminders[0].reminderTimeDefined=Number.MAX_SAFE_INTEGER;
    await expect(restoreSavedReminders([invalidDate,invalidClock,savedChild('valid',timestamp)],true,translate,format,format)).resolves.toBeUndefined();
    expect([...pending.keys()]).toEqual(['manual:valid:valid-appointment']);
  });

  test.each(['reminderDate','reminderTime','reminderType'])('invalid stored appointment %s is skipped while valid alarms are rebuilt',async key=>{
    const {restoreSavedReminders}=require('../../services/restoreSavedReminders');
    const timestamp=future();
    const bad:any=savedChild('bad',timestamp);
    bad.reminders[0][key]=key==='reminderType'?'check':Number.MAX_SAFE_INTEGER;
    await restoreSavedReminders([bad,savedChild('valid',timestamp)],true,translate,format,format);
    expect([...pending.keys()]).toEqual(['manual:valid:valid-appointment']);
    expect(pending.get('manual:valid:valid-appointment').notification.body).not.toContain('Invalid');
  });

  test('a midnight appointment without explicit alert fields schedules on the preceding day', async () => {
    const {DateTime,Settings}=require('luxon');
    const zone=Settings.defaultZone;Settings.defaultZone='Africa/Nairobi';
    try {
      const date=DateTime.now().plus({days:10}).startOf('day');
      const {normaliseBackupReminders}=require('../../services/backupFormat');
      const reminders=normaliseBackupReminders([{uuid:'midnight',date:date.toMillis(),time:date.toMillis()}]);
      const {restoreSavedReminders}=require('../../services/restoreSavedReminders');
      await restoreSavedReminders([{uuid:'restored',reminders}],true,translate,format,format);
      expect(pending.get('manual:restored:midnight').trigger.timestamp).toBe(date.minus({minutes:1}).toMillis());
    } finally {Settings.defaultZone=zone;}
  });

  test('a native scheduling failure rejects restore and can retry from the saved appointments', async () => {
    const {restoreSavedReminders} = require('../../services/restoreSavedReminders');
    const children = [savedChild('restored', future())];
    api.createTriggerNotification.mockRejectedValueOnce(new Error('native scheduling failed'));
    await expect(restoreSavedReminders(children, true, translate, format, format)).rejects.toThrow('native scheduling failed');
    await restoreSavedReminders(children, true, translate, format, format);
    expect(pending.size).toBe(1);
  });
});


describe.each(['android', 'ios'])('%s reminder regression safety', os => {
  beforeEach(() => Object.defineProperty(require('react-native').Platform, 'OS', {configurable: true, value: os}));
  test('siblings and two appointments for one child at the same instant cancel independently', async () => {
    const {manualReminderId} = require('../../services/manualReminderId');
    const timestamp = future();
    const ids = [manualReminderId('a', 'visit-1'), manualReminderId('b', 'visit-1'), manualReminderId('a', 'visit-2')];
    await Promise.all(ids.map((id: string, index: number) => local.schduleNotification(new Date(timestamp), '', '', id, 'vcr', index === 1 ? 'b' : 'a')));
    expect(pending.size).toBe(3);
    await local.cancelReminderLocalNotification(ids[0]);
    expect([...pending.keys()].sort()).toEqual(ids.slice(1).sort());
    await local.schduleNotification(new Date(timestamp + 60000), '', '', ids[1], 'vcr', 'b');
    expect(pending.size).toBe(2);
    expect(pending.get(ids[1]).trigger.timestamp).toBe(timestamp + 60000);
  });
  test('restoring simultaneous saved appointments keeps every child and reminder', async () => {
    const {restoreSavedReminders} = require('../../services/restoreSavedReminders');
    const timestamp = Math.floor(future() / 1000) * 1000;
    const reminder = (uuid: string) => ({uuid, reminderType: 'vaccine', reminderDate: timestamp + 3600000,
      reminderTime: timestamp + 3600000, reminderDateDefined: timestamp, reminderTimeDefined: timestamp});
    await restoreSavedReminders([{uuid: 'a', reminders: [reminder('one'), reminder('two')]},
      {uuid: 'b', reminders: [reminder('one')]}], true, (key: string) => key, String, String);
    expect(pending.size).toBe(3);
    await local.cancelReminderLocalNotification('manual:a:one');
    expect([...pending.keys()].sort()).toEqual(['manual:a:two', 'manual:b:one']);
  });
  test('refresh removes automatic alarms but retains migrated and stable manual alarms after restart', async () => {
    legacy.getPendingNotifications.mockResolvedValue(JSON.stringify([oldReminder()]));
    await local.schduleNotification(new Date(future()), '', '', 'manual:a:visit', 'hcr', 'a');
    await local.schduleNotification(new Date(future()), '', '', 'auto', 'gw', 'a');
    await local.cancelAutomaticReminderNotifications();
    expect([...pending.keys()].sort()).toEqual(['123', 'manual:a:visit']);
    const saved = JSON.parse(storage.get('local-reminders-v2')!);
    expect(Object.keys(saved).sort()).toEqual(['123', 'manual:a:visit']);
    local.initializing = null;
    await local.initialize();
    expect([...pending.keys()].sort()).toEqual(['123', 'manual:a:visit']);
  });
  test('damaged reminder bytes are retained and manual alarms can rebuild from profiles', async () => {
    storage.set('local-reminders-manual-ids-v3', '1');
    storage.set('local-reminders-v2', '{');
    await expect(local.restoreChildReminderNotifications(['a'])).resolves.toBe(true);
    expect(storage.get('local-reminders-v2-damaged')).toBe('{');
    // If scheduling fails or the app stops now, the next launch still repairs it.
    local.initializing = null;
    await expect(local.restoreChildReminderNotifications(['a'])).resolves.toBe(true);
    await local.replaceSavedChildReminders([{id: 'manual:a:visit', timestamp: future(), data: {uuid: 'a', notitype: 'vcr'}}]);
    expect(pending.has('manual:a:visit')).toBe(true);
    await expect(local.restoreChildReminderNotifications(['a'])).resolves.toBe(false);
  });
  test('editing an old timestamp alarm cannot cancel a sibling with the same legacy ID', async () => {
    const timestamp = future();
    await local.schduleNotification(new Date(timestamp), '', '', timestamp, 'vcr', 'b');
    await local.cancelReminderLocalNotification('manual:a:visit', 'a', timestamp);
    expect(pending.size).toBe(1);
    await local.cancelReminderLocalNotification('manual:b:visit', 'b', timestamp);
    expect(pending.size).toBe(0);
  });
});


describe('authoritative startup and restore reconciliation',()=>{
  const flags={growthEnabled:true,developmentEnabled:true,vchcEnabled:true};
  const alarm=(uuid:string,child:string)=>({uuid:child,birthDate:'2024-01-01',reminders:[{uuid,reminderType:'vaccine',
    reminderDate:future()+3600000,reminderTime:future()+3600000,reminderDateDefined:future(),reminderTimeDefined:future()}]});
  const repair=async(children:any[],fullRestore=false,preferences=flags)=>{
    const {repairSavedNotifications}=require('../../services/repairSavedNotifications');
    const actions:any[]=[];
    await repairSavedNotifications({children,flags:preferences,history:[],dispatch:(action:any)=>actions.push(action),flush:async()=>{},t:(key:string)=>key,formatDate:String,formatTime:String},fullRestore);
    return actions;
  };
  test('a native enumeration outage does not prevent durable restore preparation',async()=>{
    await local.schduleNotification(new Date(future()),'','',1,'gw','old');
    api.getTriggerNotifications.mockClear().mockRejectedValue(new Error('native unavailable'));
    await expect(local.prepareChildReminderRestore(['restored'],['old'])).resolves.toBeUndefined();
    expect(api.getTriggerNotifications).not.toHaveBeenCalled();
    expect(JSON.parse(storage.get('local-reminders-v2')!)).toEqual({});
    expect(JSON.parse(storage.get('local-reminders-deleted-children-v2')!)).toContain('old');
  });
  test('native failure leaves the durable desired queue retired and still applies restored preferences/history',async()=>{
    await local.schduleNotification(new Date(future()),'','',123,'cd','restored');
    api.getTriggerNotifications.mockRejectedValue(new Error('native unavailable'));
    const {repairSavedNotifications}=require('../../services/repairSavedNotifications');
    const actions:any[]=[];
    await expect(repairSavedNotifications({children:[alarm('visit','restored')],flags:{growthEnabled:false,developmentEnabled:false,vchcEnabled:false},history:[],dispatch:(action:any)=>actions.push(action),flush:async()=>{},t:(key:string)=>key,formatDate:String,formatTime:String},true)).rejects.toThrow('native unavailable');
    expect(JSON.parse(storage.get('local-reminders-v2')!)).toEqual({});
    expect(actions).toEqual(expect.arrayContaining([expect.objectContaining({type:'notificationData/setAllLocalNotificationData',payload:[]})]));
    const inbox=actions.find(action=>action.type==='notificationData/setAllNotificationData').payload;
    expect(inbox[0].reminderNotis.every((row:any)=>row.isDeleted)).toBe(true);
  });
  test.each([true,false])('full restoration retires old automatic IDs and respects restored enabled=%s',async enabled=>{
    await Promise.all(Array.from({length:55},(_,i)=>local.schduleNotification(new Date(future()+i*1000),'','',10000000+i,'cd','restored')));
    const actions=await repair([alarm('visit','restored')],true,{growthEnabled:enabled,developmentEnabled:enabled,vchcEnabled:enabled});
    expect([...pending.values()].every(row=>row.notification.data.notitype==='vcr')).toBe(true);
    expect(pending.size).toBe(enabled?1:0);
    expect(actions).toEqual(expect.arrayContaining([
      expect.objectContaining({type:'notificationData/setAllLocalNotificationData',payload:[]}),
      expect.objectContaining({type:'notificationData/setAllScheduledLocalNotificationData',payload:[]})]));
    if(enabled) await Promise.all(Array.from({length:55},(_,i)=>local.schduleNotification(new Date(future()+i*1000),'','',20000000+i,'cd','restored')));
    // Reload persisted desired state, as a subsequent startup does.
    local.initializing=null;
    await local.getAllScheduledLocalNotifications();
    expect(Object.keys(JSON.parse(storage.get('local-reminders-v2')!))).toHaveLength(enabled?56:0);
    expect([...pending.values()].filter(row=>row.notification.data.notitype==='cd')).toHaveLength(enabled?55:0);
  });
  test.each(['create','edit','delete-reminder','delete-child'])('startup repairs a failed queue write after %s from the committed profiles',async operation=>{
    const first=alarm('visit','first'),sibling=alarm('sibling-visit','sibling');
    await repair([first,sibling]);
    const asyncStorage=require('@react-native-async-storage/async-storage').default;
    let fail=true;
    asyncStorage.setItem.mockImplementation(async(key:string,value:string)=>{
      if(fail&&key===(operation==='delete-child'?'local-reminders-deleted-children-v2':'local-reminders-v2')){fail=false;throw new Error('temporary write failure');}
      storage.set(key,value);
    });
    const warn=jest.spyOn(console,'warn').mockImplementation(()=>{});
    let committed=[first,sibling];
    try{
      if(operation==='create'){
        const extra=alarm('new','first').reminders[0];first.reminders=[extra];
        await local.schduleNotification(new Date(extra.reminderDateDefined),'','new','manual:first:new','vcr','first');
      }else if(operation==='edit'){
        fail=false;
        await local.cancelReminderLocalNotification('manual:first:visit');
        fail=true;
        first.reminders[0].reminderDateDefined+=60000;first.reminders[0].reminderTimeDefined+=60000;
        await local.schduleNotification(new Date(first.reminders[0].reminderDateDefined),'','edited','manual:first:visit','vcr','first');
      }else if(operation==='delete-reminder'){
        first.reminders=[];
        await local.cancelReminderLocalNotification('manual:first:visit');
      }else{
        committed=[sibling];
        await expect(local.cancelChildReminderNotifications('first')).rejects.toThrow('temporary write failure');
      }
      fail=false;
      local.initializing=null;
      await repair(committed);
      const ids=[...pending.keys()].sort();
      expect(ids).toEqual((operation==='delete-child'||operation==='delete-reminder'?['manual:sibling:sibling-visit']:
        [operation==='create'?'manual:first:new':'manual:first:visit','manual:sibling:sibling-visit']).sort());
      if(operation==='edit')expect(pending.get('manual:first:visit').trigger.timestamp).toBe(Math.floor(first.reminders[0].reminderDateDefined/1000)*1000);
    }finally{warn.mockRestore();}
  });
});

test.each(['android','ios'])('automatic replacement propagates queue-write failures and repairs from desired records on %s',async platform=>{
  require('react-native').Platform.OS=platform;
  await local.getAllScheduledLocalNotifications();
  const desired=Array.from({length:55},(_,i)=>({id:String(1000+i),timestamp:future()+i*1000,title:'Reminder',body:'Age alert',data:{notitype:'cd',uuid:'a'}}));
  const asyncStorage=require('@react-native-async-storage/async-storage').default;
  asyncStorage.setItem.mockImplementationOnce(async()=>{throw new Error('Storage full');});
  await expect(local.replaceAutomaticNotificationSchedule(desired)).rejects.toThrow('Storage full');
  expect(Object.keys(JSON.parse(storage.get('local-reminders-v2')!))).toHaveLength(0);
  await expect(local.replaceAutomaticNotificationSchedule(desired)).resolves.toHaveLength(55);
  expect(Object.keys(JSON.parse(storage.get('local-reminders-v2')!))).toHaveLength(55);
  expect(pending.size).toBe(55);
});

test('automatic replenishment keeps distinct twin IDs at the same timestamp and replaces deleted-child capacity',async()=>{
  const base=future();
  const desired=Array.from({length:60},(_,i)=>({id:String(1000+i),timestamp:base+Math.floor(i/2)*1000,title:'Reminder',body:'Twin alert',data:{notitype:'cd',uuid:i%2?'b':'a'}}));
  await local.replaceAutomaticNotificationSchedule(desired);
  expect(pending.size).toBe(55);
  expect(pending.has('1055')).toBe(false);
  jest.spyOn(Date,'now').mockReturnValue(base+1000);
  try {
    await local.replaceAutomaticNotificationSchedule(desired);
    expect(pending.has('1054')).toBe(true);
    expect(pending.has('1055')).toBe(true);
    await local.cancelChildReminderNotifications('a');
    const more=Array.from({length:60},(_,i)=>({...desired[1],id:String(2000+i),timestamp:base+10000+i*1000}));
    await expect(local.replaceAutomaticNotificationSchedule([...desired,...more])).resolves.toHaveLength(55);
    expect([...pending.values()].every((item:any)=>item.notification.data.uuid==='b')).toBe(true);
  } finally {jest.restoreAllMocks();}
});


test.each(['android','ios'])('interrupted profile recovery keeps eligible alarms until replacement is durable on %s',async platform=>{
 require('react-native').Platform.OS=platform;
 const {automaticRepairToken}=require('../../services/reminderRepair');
 automaticRepairToken.mockResolvedValue(JSON.stringify({token:'edit',resetChildren:[]}));
 await local.schduleNotification(new Date(future()),'Old','Old',101,'gw','a');
 await local.schduleNotification(new Date(future()),'Disabled','Disabled',102,'cd','a');
 await local.schduleNotification(new Date(future()),'Deleted child','Deleted child',103,'gw','removed');
 const {repairSavedNotifications}=require('../../services/repairSavedNotifications');
 await repairSavedNotifications({children:[{uuid:'a',reminders:[]}],flags:{growthEnabled:true,developmentEnabled:false,vchcEnabled:true},history:[],dispatch:()=>{},flush:async()=>{},t:String,formatDate:String,formatTime:String});
 expect([...pending.keys()]).toEqual(['101']);
 const asyncStorage=require('@react-native-async-storage/async-storage').default;
 asyncStorage.setItem.mockImplementationOnce(async()=>{throw new Error('queue write failed');});
 await expect(local.replaceAutomaticNotificationSchedule([{id:'201',timestamp:future(),title:'New',body:'New',data:{uuid:'a',notitype:'gw'}}])).rejects.toThrow('queue write failed');
 expect([...pending.keys()]).toEqual(['101']);
 // A later reconcile in the same process must not consume an uncommitted queue.
 await local.enqueue(()=>local.reconcile());
 expect([...pending.keys()]).toEqual(['101']);
 local.initializing=null;await local.getAllScheduledLocalNotifications();
 expect([...pending.keys()]).toEqual(['101']);
 await local.replaceAutomaticNotificationSchedule([{id:'201',timestamp:future(),title:'New',body:'New',data:{uuid:'a',notitype:'gw'}}]);
 expect([...pending.keys()]).toEqual(['201']);
});


test.each(['android','ios'])('a failed manual batch replacement also preserves the last committed queue on %s',async platform=>{
 require('react-native').Platform.OS=platform;
 await local.schduleNotification(new Date(future()),'Existing','Existing','manual:a:old','vcr','a');
 const asyncStorage=require('@react-native-async-storage/async-storage').default;
 asyncStorage.setItem.mockImplementationOnce(async()=>{throw new Error('queue write failed');});
 await expect(local.replaceSavedChildReminders([{id:'manual:a:new',timestamp:future(),title:'New',body:'New',data:{uuid:'a',notitype:'vcr'}}])).rejects.toThrow('queue write failed');
 await local.enqueue(()=>local.reconcile());
 expect([...pending.keys()]).toEqual(['manual:a:old']);
 local.initializing=null;await local.getAllScheduledLocalNotifications();
 expect([...pending.keys()]).toEqual(['manual:a:old']);
});


test.each(['android','ios'])('ordinary startup retains both manual alarms if reconstructing the queue fails on %s',async platform=>{
 require('react-native').Platform.OS=platform;
 const now=Date.now(),alert=now+300000,appointment=now+3600000;
 const children=['a','b'].map((uuid,index)=>({uuid,birthDate:'2024-01-01',reminders:[{uuid:'visit',reminderType:index?'healthCheckup':'vaccine',reminderDate:appointment,reminderTime:appointment,reminderDateDefined:alert,reminderTimeDefined:alert}]}));
 for(const child of children)await local.schduleNotification(new Date(alert),'Existing','Existing','manual:'+child.uuid+':visit',child.uuid==='a'?'vcr':'hcr',child.uuid);
 const asyncStorage=require('@react-native-async-storage/async-storage').default;let writes=0;
 asyncStorage.setItem.mockImplementation(async(key:string,value:string)=>{if(key==='local-reminders-v2'&&++writes===2)throw new Error('replacement unavailable');storage.set(key,value);});
 const {repairSavedNotifications}=require('../../services/repairSavedNotifications');
 await expect(repairSavedNotifications({children,flags:{growthEnabled:true,developmentEnabled:true,vchcEnabled:true},history:[],dispatch:()=>{},flush:async()=>{},t:String,formatDate:String,formatTime:String})).rejects.toThrow('replacement unavailable');
 await local.enqueue(()=>local.reconcile());local.initializing=null;await local.getAllScheduledLocalNotifications();
 expect([...pending.keys()].sort()).toEqual(['manual:a:visit','manual:b:visit']);
 expect(Object.keys(JSON.parse(storage.get('local-reminders-v2')!)).sort()).toEqual(['manual:a:visit','manual:b:visit']);
});


test.each(['android','ios'])('ordinary preparation still excludes disabled manual types and deleted children on %s',async platform=>{
 require('react-native').Platform.OS=platform;
 await local.schduleNotification(new Date(future()),'Keep','Keep','manual:a:keep','vcr','a');
 await local.schduleNotification(new Date(future()),'Disabled','Disabled','manual:b:disabled','hcr','b');
 await local.schduleNotification(new Date(future()),'Deleted','Deleted','manual:removed:old','vcr','removed');
 await local.prepareChildReminderRestore(['a','b'],[],false,['hcr']);
 local.initializing=null;await local.getAllScheduledLocalNotifications();
 expect([...pending.keys()]).toEqual(['manual:a:keep']);
});
