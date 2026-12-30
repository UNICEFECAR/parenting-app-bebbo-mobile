import {reminderSchedule} from './reminderDates';
import {DateTime} from 'luxon';

/** Read both historical Android JSON-string exports and raw iOS/Drive bytes. */
export function normaliseBackupCiphertext(input: string): string {
  if (typeof input !== 'string') throw new Error('Backup ciphertext is missing');
  const text = input.replace(/^\uFEFF/, '').trim();
  const cipher = text.startsWith('"') ? JSON.parse(text) : text;
  if (typeof cipher !== 'string' || !cipher.trim()) throw new Error('Backup ciphertext is empty');
  return cipher;
}

export function validateBackupMeasurementValue(value: unknown): void {
  if (value == null || typeof value === 'number' && Number.isFinite(value)) return;
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text || /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) && Number.isFinite(Number(text))) return;
  }
  throw new Error('Backup contains invalid measurement values');
}

export function isSupportedReminderType(value: unknown): value is 'vaccine' | 'healthCheckup' {
  return value === 'vaccine' || value === 'healthCheckup';
}

function validReminder(record: any): boolean {
  return Boolean(record && typeof record === 'object' && !Array.isArray(record) &&
    typeof record.uuid === 'string' && record.uuid.trim() &&
    isSupportedReminderType(record.reminderType) &&
    ['reminderDate', 'reminderTime', 'reminderDateDefined', 'reminderTimeDefined'].every(key =>
      Number.isSafeInteger(record[key]) && DateTime.fromMillis(record[key]).isValid) && reminderSchedule(record));
}

/** Unusable alarms must not prevent restoring usable child profiles. */
export function normaliseBackupReminders(records: unknown): any[] {
  if (records == null || records === '') return [];
  if (!Array.isArray(records)) throw new Error('Backup contains invalid nested records');
  return records.map(record => {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return undefined;
    const historical = 'date' in record || 'time' in record;
    const legacyMillis = (value: unknown) => typeof value === 'number' || typeof value === 'string' && value.trim()
      ? Number(value) : NaN;
    const date = historical ? legacyMillis(record.date) : record.reminderDate;
    const time = historical ? legacyMillis(record.time) : record.reminderTime;
    if (!Number.isSafeInteger(date) || !Number.isSafeInteger(time)) return undefined;
    const explicitAlert = Number.isSafeInteger(record.reminderDateDefined) && Number.isSafeInteger(record.reminderTimeDefined);
    let fallback: number | undefined;
    if (!explicitAlert) {
      const day = DateTime.fromMillis(date), clock = DateTime.fromMillis(time);
      if (!day.isValid || !clock.isValid) return undefined;
      const appointment = day.set({hour: clock.hour, minute: clock.minute, second: clock.second, millisecond: 0});
      if (!appointment.isValid) return undefined;
      fallback = appointment.minus({minutes: 1}).toMillis();
    }
    return {uuid: record.uuid, reminderType: historical ? 'healthCheckup' : record.reminderType,
      reminderDate: date, reminderTime: time,
      reminderDateDefined: explicitAlert ? record.reminderDateDefined : fallback,
      reminderTimeDefined: explicitAlert ? record.reminderTimeDefined : fallback};
  }).filter(validReminder);
}

/** Local-snapshot mode is reserved for restoring the previous Realm dataset. */
export function validateBackupChildren(data: unknown, normalizedMeasurements = false, origin: 'backup' | 'local-snapshot' = 'backup'): any[] {
  if (!Array.isArray(data) || !data.length || data.some(child =>
    !child || typeof child !== 'object' || typeof child.uuid !== 'string' || !/^[A-Za-z0-9_:-]{1,128}$/.test(child.uuid) ||
    (child.birthDate !== null && (!child.birthDate || !Number.isFinite(new Date(child.birthDate).getTime()))),
  ) || new Set(data.map(child => child.uuid)).size !== data.length) {
    throw new Error('Backup contains invalid child data');
  }
  for (const child of data) {
    if (normalizedMeasurements && (typeof child.childName !== 'string' || !Number.isSafeInteger(child.gender) ||
      typeof child.autoChild !== 'string' || ['createdAt', 'updatedAt'].some(key => child[key] == null ||
        !Number.isFinite(new Date(child[key]).getTime())))) {
      throw new Error('Backup contains invalid child data');
    }
    if (normalizedMeasurements && (
      ['photoUri', 'comment', 'measurementPlace', 'isPremature', 'isExpected'].some(key => child[key] != null && typeof child[key] !== 'string') ||
      child.babyRating != null && !Number.isSafeInteger(child.babyRating) ||
      child.isMigrated != null && typeof child.isMigrated !== 'boolean' ||
      child.plannedTermDate != null && !Number.isFinite(new Date(child.plannedTermDate).getTime()))) {
      throw new Error('Backup contains invalid optional child properties');
    }
    for (const field of ['measures', 'reminders']) {
      const source = child[field];
      if (source == null || source === '') continue;
      const records = typeof source === 'string' ? JSON.parse(source) : source;
      if (!Array.isArray(records) || field === 'measures' && records.some(record => !record || typeof record !== 'object' || Array.isArray(record)))
        throw new Error('Backup contains invalid nested records');
      if (field === 'measures') {
        if (normalizedMeasurements) for (const record of records) {
          if (typeof record.uuid !== 'string' || !record.uuid.trim() ||
            typeof record.weight !== 'string' || typeof record.height !== 'string' ||
            typeof record.isChildMeasured !== 'boolean' || typeof record.didChildGetVaccines !== 'boolean' ||
            !Number.isSafeInteger(record.measurementPlace) ||
            record.measurementDate != null && !Number.isSafeInteger(record.measurementDate) ||
            ['titleDateInMonth', 'vaccineIds', 'doctorComment'].some(key => record[key] != null && typeof record[key] !== 'string')) {
            throw new Error('Backup contains invalid measurement records');
          }
        }
        // A rollback restores Realm's own snapshot, including text accepted by
        // older versions. New backups still use complete numeric validation.
        if (origin === 'backup') for (const record of records) for (const name of ['weight', 'height', 'length']) {
          validateBackupMeasurementValue(record[name]);
        }
      }
      if (field === 'reminders' && normalizedMeasurements && records.some(record => !validReminder(record)))
        throw new Error('Backup contains invalid reminder records');
      const retained = field === 'reminders' ? normaliseBackupReminders(records) : records;
      const ids = retained.filter(record => record.uuid != null).map(record => record.uuid);
      if (ids.some(id => typeof id !== 'string' || !id.trim()) || new Set(ids).size !== ids.length)
        throw new Error('Backup contains duplicate nested records');
    }
    for (const field of ['checkedMilestones', 'favoriteadvices', 'favoritegames']) {
      if (child[field] != null && (!Array.isArray(child[field]) || child[field].some((id: unknown) => !Number.isSafeInteger(id))))
        throw new Error('Backup contains invalid saved identifiers');
    }
  }
  return data;
}

export function parseBackupChildren(decrypted: string): any[] {
  // Tolerate historical framing only. Never silently remove bytes from child
  // names, clinical comments or other strings inside the JSON payload.
  return validateBackupChildren(JSON.parse(decrypted.replace(/^[\x00-\x20\x7F]+|[\x00-\x20\x7F]+$/g, '')));
}
