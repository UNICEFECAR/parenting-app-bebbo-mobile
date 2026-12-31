/** Collapse repeated automatic messages without undoing read/dismiss actions. */
export function mergeAutomaticNotificationHistory(...collections: any[][]): any[] {
  const records = new Map<string, any>();
  for (const item of collections.flat()) {
    const key = JSON.stringify([item.type, item.title,
      ...(['vc', 'hc'].includes(item.type) && item.growth_period != null
        ? [item.growth_period] : [item.days_from, item.days_to])]);
    const previous = records.get(key);
    records.set(key, previous ? {...previous,
      isRead: Boolean(previous.isRead || item.isRead),
      isDeleted: Boolean(previous.isDeleted || item.isDeleted),
    } : item);
  }
  return [...records.values()];
}
