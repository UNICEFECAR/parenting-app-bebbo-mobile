// Appointment identity must survive time edits and distinguish siblings.
export function manualReminderId(childUuid: string, reminderUuid: string): string {
  return `manual:${encodeURIComponent(childUuid)}:${encodeURIComponent(reminderUuid)}`;
}
