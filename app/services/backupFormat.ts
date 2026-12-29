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

function validReminder(record: any): boolean {
  return Boolean(record && typeof record === 'object' && !Array.isArray(record) &&
    typeof record.uuid === 'string' && record.uuid.trim() &&
    typeof record.reminderType === 'string' && record.reminderType.trim() &&
    ['reminderDate', 'reminderTime', 'reminderDateDefined', 'reminderTimeDefined'].every(key => Number.isSafeInteger(record[key])));
}

/** Unusable alarms must not prevent restoring usable child profiles. */
export function normaliseBackupReminders(records: unknown): any[] {
  if (records == null || records === '') return [];
  if (!Array.isArray(records)) throw new Error('Backup contains invalid nested records');
  return records.filter(validReminder);
}

export function validateBackupChildren(data: unknown, normalizedMeasurements = false): any[] {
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
    for (const field of ['measures', 'reminders']) {
      const source = child[field];
      if (source == null || source === '') continue;
      const records = typeof source === 'string' ? JSON.parse(source) : source;
      if (!Array.isArray(records) || records.some(record => !record || typeof record !== 'object' || Array.isArray(record)))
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
        for (const record of records) for (const name of ['weight', 'height', 'length']) {
          validateBackupMeasurementValue(record[name]);
        }
      }
      if (field === 'reminders' && normalizedMeasurements && records.some(record => !validReminder(record)))
        throw new Error('Backup contains invalid reminder records');
      const ids = records.filter(record => record.uuid != null).map(record => record.uuid);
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
