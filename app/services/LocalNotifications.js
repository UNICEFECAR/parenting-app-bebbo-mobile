import notifications, { AlarmType, AndroidImportance, EventType, TriggerType } from 'react-native-notify-kit';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import legacyNotifications from '../specs/NativeLegacyNotifications';

const REMINDERS_KEY = 'local-reminders-v2';
const DELETED_CHILDREN_KEY = 'local-reminders-deleted-children-v2';
const MIGRATION_KEY = 'local-reminders-migrated-v2';
const PRESS_KEY = 'local-reminder-pending-press-v2';
const CONSUMED_PRESS_KEY = 'local-reminder-consumed-press-v2';
const MANUAL_IDS_KEY = 'local-reminders-manual-ids-v3';
const normalizeId = id => String(id).startsWith('manual:') ? String(id) : String(id).slice(-9);

class LocalNotifications {
  constructor() {
    this.queue = Promise.resolve();
    this.pressQueue = Promise.resolve();
    this.reminders = {};
    this.deletedChildren = new Set();
    this.initializing = null;
    this.pressListener = null;
    this.started = false;
  }

  // Existing callers schedule/cancel in loops without awaiting. Preserve their order.
  enqueue(work, propagateFailure = false, initialize = true) {
    this.scheduleGroup = null; // A read/cancellation is an ordering barrier.
    const result = this.queue.then(async () => {
      if (initialize) await this.initialize();
      return work();
    });
    this.queue = result.catch(error => console.warn('Local notifications:', error));
    return propagateFailure ? result : this.queue;
  }

  initialize() {
    if (!this.initializing) {
      this.initializing = this.initializeReminders().catch(error => {
        this.initializing = null;
        throw error;
      });
    }
    return this.initializing;
  }

  async initializeReminders() {
    // Firebase continues to own remote messages and remote notification taps.
    await notifications.setNotificationConfig({ ios: { handleRemoteNotifications: false } });
    if (Platform.OS === 'android') {
      this.androidColor = await legacyNotifications.getNotificationColor();
    }
    await notifications.createChannel({
      id: 'reminders', name: 'Task reminder notifications',
      description: 'Reminder for any tasks', importance: AndroidImportance.HIGH,
    });
    const saved = await AsyncStorage.getItem(REMINDERS_KEY);
    this.manualReminderRepairRequired = !(await AsyncStorage.getItem(MANUAL_IDS_KEY));
    try {
      this.reminders = saved ? JSON.parse(saved) : {};
      if (!this.reminders || Array.isArray(this.reminders) || typeof this.reminders !== 'object' ||
          Object.values(this.reminders).some(item => !item || !Number.isFinite(item.timestamp))) {
        throw new Error('Invalid reminder cache');
      }
    } catch {
      // Retain damaged bytes before rebuilding manual alarms from child records.
      await AsyncStorage.setItem(`${REMINDERS_KEY}-damaged`, saved);
      await AsyncStorage.setItem(MANUAL_IDS_KEY, '');
      this.reminders = {};
      this.manualReminderRepairRequired = true;
    }
    this.deletedChildren = new Set(JSON.parse(await AsyncStorage.getItem(DELETED_CHILDREN_KEY) || '[]'));
    const migrated = await AsyncStorage.getItem(MIGRATION_KEY);
    const legacy = migrated ? [] : JSON.parse(await legacyNotifications.getPendingNotifications());
    for (const reminder of legacy) {
      const id = normalizeId(reminder.id);
      if (reminder.timestamp > Date.now() && reminder.data?.notitype && !this.reminders[id] &&
          (!this.authoritativeChildren || !this.replaceAutomaticReminders && this.authoritativeChildren.has(String(reminder.data?.uuid)) && !['vcr', 'hcr'].includes(reminder.data?.notitype))) {
        this.reminders[id] = { ...reminder, id };
      }
    }
    // Save first; never discard old alarms until replacement scheduling succeeds.
    await this.persist();
    await this.reconcile();
    if (!migrated) {
      await legacyNotifications.completeMigration(JSON.stringify(legacy.map(item => item.id)));
      await this.reconcile();
      await AsyncStorage.setItem(MIGRATION_KEY, '1');
    }
  }

  start() {
    if (this.started) return;
    this.started = true;
    notifications.onBackgroundEvent(event => this.handleEvent(event));
    notifications.onForegroundEvent(event => {
      this.handleEvent(event).catch(error => console.warn('Notification event:', error));
    });
    AppState.addEventListener('change', state => {
      if (state === 'active') {
        this.enqueue(() => this.reconcile());
        this.flushPendingPress();
      }
    });
    this.enqueue(async () => {
      if (Platform.OS === 'android') {
        const initial = await notifications.getInitialNotification();
        if (initial) await this.rememberPress(initial.notification);
      }
    });
  }

  async persist() {
    await AsyncStorage.setItem(REMINDERS_KEY, JSON.stringify(this.reminders));
  }

  async reconcile() {
    const future = Object.values(this.reminders)
      .filter(item => item.timestamp > Date.now() && !this.deletedChildren.has(String(item.data?.uuid)))
      .sort((a, b) => a.timestamp - b.timestamp);
    // iOS permits 64 pending requests. Keep overflow and refill when the app resumes.
    // Android uses AlarmManager, preserving the 55 automatic + manual reminders.
    const active = Platform.OS === 'ios' ? future.slice(0, 64) : future;
    const wanted = new Map(active.map(item => [item.id, item]));
    const pending = await notifications.getTriggerNotifications();
    const existing = new Map(pending.filter(item => item.notification?.data?.bebboReminder === '1')
      .map(item => [item.notification.id, item]));
    for (const [id] of existing) {
      if (!wanted.has(id)) await notifications.cancelTriggerNotification(id);
    }
    for (const reminder of active) {
      const old = existing.get(reminder.id);
      if (old?.notification.data?.revision !== JSON.stringify(reminder)) {
        await notifications.createTriggerNotification({
          id: reminder.id, title: reminder.title, body: reminder.body,
          data: {
            notitype: String(reminder.data?.notitype ?? ''),
            uuid: String(reminder.data?.uuid ?? ''),
            bebboReminder: '1', revision: JSON.stringify(reminder),
          },
          android: {
            channelId: 'reminders', smallIcon: 'ic_notification', color: this.androidColor,
            pressAction: { id: 'default', launchActivity: 'default' },
          },
          ios: { badgeCount: 1, sound: 'default' },
        }, {
          type: TriggerType.TIMESTAMP, timestamp: reminder.timestamp,
          ...(Platform.OS === 'android' ? {
            alarmManager: { type: AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE },
          } : {}),
        });
      }
    }
    this.reminders = Object.fromEntries(future.map(item => [item.id, item]));
    await this.persist();
  }

  // Keep the original spelling: all reminder screens already use this method.
  schduleNotification(date, title, message, notiId, notitype, uuid) {
    if (!(date instanceof Date) || !Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
      return Promise.resolve();
    }
    const reminder = {
      id: normalizeId(notiId), timestamp: date.getTime(),
      title: String(title ?? ''), body: String(message ?? ''), data: { notitype, uuid },
    };
    if (this.scheduleGroup && !this.scheduleGroup.started) {
      this.scheduleGroup.items.push(reminder);
      return this.scheduleGroup.promise;
    }
    const group = {items: [reminder], started: false};
    group.promise = this.enqueue(async () => {
      group.started = true;
      for (const item of group.items) {
        if (!this.deletedChildren.has(String(item.data?.uuid))) this.reminders[item.id] = item;
      }
      // Persist the whole desired set before touching native scheduling. Never
      // coalesce across cancellation/read operations or an in-flight batch.
      await this.persist();
      await this.reconcile();
    });
    this.scheduleGroup = group;
    return group.promise;
  }

  replaceAutomaticNotificationSchedule(reminders) {
    return this.enqueue(async () => {
      const manual = Object.entries(this.reminders).filter(([, item]) => ['vcr', 'hcr'].includes(item.data?.notitype));
      const replacement = Object.fromEntries(manual);
      const selected = new Map();
      for (const item of [...reminders].sort((a, b) => a.timestamp - b.timestamp)) {
        const id = normalizeId(item.id);
        if (selected.size < 55 && item.timestamp > Date.now() && !this.deletedChildren.has(String(item.data?.uuid))) {
          selected.set(id, {...item, id});
        }
      }
      for (const [id, item] of selected) replacement[id] = item;
      // Publish in memory only after persistence succeeds. Otherwise a later
      // app-resume reconciliation could apply the failed replacement anyway.
      await AsyncStorage.setItem(REMINDERS_KEY, JSON.stringify(replacement));
      this.reminders = replacement;
      await this.reconcile();
      return [...selected.values()].map(item => ({notiid: item.id, notiDate: new Date(item.timestamp).toISOString()}));
    }, true);
  }

  cancelReminderLocalNotification(notiId, childUuid, legacyTimestamp) {
    return this.enqueue(async () => {
      const id = normalizeId(notiId);
      const ids = new Set([id]);
      // Old versions used timestamps. Remove only this child's matching old alarm
      // while its appointment is edited/deleted during the transition to stable IDs.
      const oldId = legacyTimestamp == null ? null : normalizeId(legacyTimestamp);
      const old = oldId && this.reminders[oldId];
      if (old && String(old.data?.uuid) === String(childUuid) && ['vcr', 'hcr'].includes(old.data?.notitype)) ids.add(oldId);
      for (const key of ids) delete this.reminders[key];
      await this.persist();
      for (const key of ids) await notifications.cancelNotification(key);
      await this.reconcile();
    });
  }

  cancelChildReminderNotifications(childId) {
    return this.enqueue(async () => {
      const uuid = String(childId);
      // Persist the deletion before cancellation so stale generation jobs and
      // app restarts cannot restore this child's alarms, including iOS overflow.
      this.deletedChildren.add(uuid);
      await AsyncStorage.setItem(DELETED_CHILDREN_KEY, JSON.stringify([...this.deletedChildren]));
      const ids = new Set(Object.values(this.reminders)
        .filter(item => String(item.data?.uuid) === uuid).map(item => item.id));
      const pending = await notifications.getTriggerNotifications();
      for (const item of pending) {
        if (item.notification?.data?.bebboReminder === '1' && String(item.notification.data.uuid) === uuid) {
          ids.add(item.notification.id);
        }
      }
      for (const id of ids) delete this.reminders[id];
      await this.persist();
      for (const id of ids) await notifications.cancelNotification(id);
      await this.reconcile();
    }, true);
  }

  // Restore safety must not depend on creating an OS notification channel.
  // Persist eligibility and retire the desired queue before the profile
  // recovery journal is cleared. Scheduling fresh alarms is retried separately.
  prepareChildReminderRestore(childIds, removedChildIds = [], resetAutomatic = true, disabledTypes = []) {
    return this.enqueue(async () => {
      const allowed = new Set(childIds.map(String));
      const rawDeleted = await AsyncStorage.getItem(DELETED_CHILDREN_KEY);
      let deleted;
      try {
        const values = JSON.parse(rawDeleted || '[]');
        if (!Array.isArray(values) || values.some(id => !['string', 'number'].includes(typeof id))) {
          throw new Error('Invalid deleted-child cache');
        }
        deleted = new Set(values.map(String));
      } catch {
        await AsyncStorage.setItem(`${DELETED_CHILDREN_KEY}-damaged`, rawDeleted);
        deleted = new Set();
      }
      const rawReminders = await AsyncStorage.getItem(REMINDERS_KEY);
      let reminders;
      try {
        reminders = JSON.parse(rawReminders || '{}');
        if (!reminders || Array.isArray(reminders) || typeof reminders !== 'object' ||
            Object.values(reminders).some(item => !item || !Number.isFinite(item.timestamp))) {
          throw new Error('Invalid reminder cache');
        }
      } catch {
        await AsyncStorage.setItem(`${REMINDERS_KEY}-damaged`, rawReminders);
        reminders = {};
      }
      // Persist desired ownership/cleanup without querying the native service.
      const stale = item => resetAutomatic || !allowed.has(String(item.data?.uuid)) ||
        disabledTypes.includes(item.data?.notitype);
      for (const item of Object.values(reminders)) if (item.data?.uuid != null && !allowed.has(String(item.data.uuid))) {
        deleted.add(String(item.data.uuid));
      }
      this.authoritativeChildren = allowed;
      this.replaceAutomaticReminders = resetAutomatic;
      for (const id of removedChildIds) deleted.add(String(id));
      for (const id of allowed) deleted.delete(id);
      await AsyncStorage.setItem(DELETED_CHILDREN_KEY, JSON.stringify([...deleted]));
      this.deletedChildren = deleted;
      await AsyncStorage.setItem(MANUAL_IDS_KEY, '');
      this.manualReminderRepairRequired = true;
      // Ordinary startup keeps eligible manual and automatic alarms until the
      // replacement batch is durable. Full dataset restore still retires them.
      const replacement = Object.fromEntries(Object.entries(reminders).filter(([, item]) => !stale(item)));
      await AsyncStorage.setItem(REMINDERS_KEY, JSON.stringify(replacement));
      this.reminders = replacement;
    }, true, false);
  }

  // A successful restore can bring back a previously deleted UUID. Only allow
  // committed profiles again; do not revive old alarms or unblock other children.
  restoreChildReminderNotifications(childIds, removedChildIds = []) {
    if (!childIds.length && !removedChildIds.length) return Promise.resolve(false);
    return this.enqueue(async () => {
      const restored = childIds.some(id => this.deletedChildren.has(String(id)));
      if (restored) {
        await AsyncStorage.setItem(MANUAL_IDS_KEY, '');
        this.manualReminderRepairRequired = true;
      }
      const deleted = new Set(this.deletedChildren);
      // Recovery may roll back a replacement. Keep its abandoned profiles
      // blocked too, even if a previous recovery attempt had allowed them.
      for (const id of removedChildIds) deleted.add(String(id));
      for (const id of childIds) deleted.delete(String(id));
      if (deleted.size !== this.deletedChildren.size || [...deleted].some(id => !this.deletedChildren.has(id))) {
        // Keep the in-memory guard if persistence fails. Restore recovery retries.
        await AsyncStorage.setItem(DELETED_CHILDREN_KEY, JSON.stringify([...deleted]));
        this.deletedChildren = deleted;
      }
      if (removedChildIds.length) await this.reconcile();
      return restored || this.manualReminderRepairRequired;
    }, true);
  }

  replaceSavedChildReminders(reminders) {
    return this.enqueue(async () => {
      // Replace manual alarms from the committed dataset while preserving the
      // automatic reminder queue. Persist first so failed scheduling can retry.
      const replacement = Object.fromEntries(Object.entries(this.reminders)
        .filter(([, item]) => !['vcr', 'hcr'].includes(item.data?.notitype)));
      for (const item of reminders) {
        if (item.timestamp > Date.now() && !this.deletedChildren.has(String(item.data?.uuid))) {
          const id = normalizeId(item.id);
          replacement[id] = {...item, id};
        }
      }
      await AsyncStorage.setItem(REMINDERS_KEY, JSON.stringify(replacement));
      this.reminders = replacement;
      await this.reconcile();
      await AsyncStorage.setItem(MANUAL_IDS_KEY, '1');
      this.manualReminderRepairRequired = false;
    }, true);
  }

  cancelAutomaticReminderNotifications() {
    return this.enqueue(async () => {
      const ids = Object.values(this.reminders)
        .filter(item => !['vcr', 'hcr'].includes(item.data?.notitype)).map(item => item.id);
      for (const id of ids) delete this.reminders[id];
      await this.persist();
      for (const id of ids) await notifications.cancelNotification(id);
      await this.reconcile();
    });
  }

  cancelAllReminderLocalNotification() {
    return this.enqueue(async () => {
      this.reminders = {};
      await this.persist();
      await notifications.cancelTriggerNotifications();
    });
  }

  cancelReminderNotificationsByType(types) {
    return this.enqueue(async () => {
      const ids = Object.values(this.reminders)
        .filter(item => types.includes(item.data?.notitype))
        .map(item => item.id);
      for (const id of ids) delete this.reminders[id];
      await this.persist();
      for (const id of ids) await notifications.cancelNotification(id);
      await this.reconcile();
    });
  }

  removeAllDeliveredLocalNotifications() {
    return this.enqueue(async () => {
      await notifications.cancelDisplayedNotifications();
      if (Platform.OS === 'ios') await notifications.setBadgeCount(0);
    });
  }

  getAllScheduledLocalNotifications() {
    return this.enqueue(() => notifications.getTriggerNotifications());
  }

  getDeliveredNotifications() {
    return this.enqueue(() => notifications.getDisplayedNotifications());
  }

  requestPermissions() {
    return notifications.requestPermission().catch(error => console.warn('Notification permission:', error));
  }

  async handleEvent({ type, detail }) {
    if (type === EventType.PRESS || type === EventType.ACTION_PRESS) {
      await this.rememberPress(detail.notification);
    } else if (type === EventType.DELIVERED) {
      // Receiving a reminder must not navigate; only a press opens a screen.
      await this.enqueue(() => this.reconcile());
    }
  }

  rememberPress(notification) {
    if (!notification?.data?.notitype) return Promise.resolve();
    const result = this.pressQueue.then(async () => {
      const key = `${notification.id}:${notification.data.revision ?? ''}`;
      const consumed = JSON.parse(await AsyncStorage.getItem(CONSUMED_PRESS_KEY) || 'null');
      if (consumed?.key === key && Date.now() - consumed.time < 60000) return;
      await AsyncStorage.setItem(PRESS_KEY, JSON.stringify({ key, notification }));
      await this.deliverPendingPress();
    });
    this.pressQueue = result.catch(error => console.warn('Notification press:', error));
    return this.pressQueue;
  }

  async deliverPendingPress() {
    if (!this.pressListener) return;
    const pending = JSON.parse(await AsyncStorage.getItem(PRESS_KEY) || 'null');
    if (!pending) return;
    const accepted = this.pressListener({ data: pending.notification.data, userInteraction: true });
    if (accepted === false) return; // Retry once navigation/onboarding is ready.
    await AsyncStorage.setItem(CONSUMED_PRESS_KEY, JSON.stringify({ key: pending.key, time: Date.now() }));
    await AsyncStorage.removeItem(PRESS_KEY);
    if (Platform.OS === 'ios') await notifications.setBadgeCount(0);
  }

  flushPendingPress() {
    const result = this.pressQueue.then(() => this.deliverPendingPress());
    this.pressQueue = result.catch(error => console.warn('Notification press:', error));
    return this.pressQueue;
  }

  subscribeToPress(listener) {
    this.pressListener = listener;
    this.flushPendingPress();
    return () => {
      if (this.pressListener === listener) this.pressListener = null;
    };
  }
}

export default new LocalNotifications();
