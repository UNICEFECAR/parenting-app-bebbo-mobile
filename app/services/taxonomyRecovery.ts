function parseSnapshot(value: unknown): Record<string, any> {
  const parsed = typeof value === 'string' ? JSON.parse(value) : value;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    throw new Error('Invalid taxonomy cache');
  return parsed as Record<string, any>;
}
/** Recovery reads a matching content cache/fallback; it never deletes user data. */
export async function recoverTaxonomySnapshot(
  snapshot: unknown, load: () => Promise<unknown>,
): Promise<{data: Record<string, any>; recovered: boolean}> {
  try {return {data: parseSnapshot(snapshot), recovered: false};}
  catch {return {data: parseSnapshot(await load()), recovered: true};}
}

/** Drupal may encode sparse term lists as numeric-keyed objects. */
export function normaliseTaxonomyContent(value: unknown): Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid taxonomy content');
  const data = {...value} as Record<string, any>;
  const groups = ['activity_category', 'category', 'chatbot_category', 'chatbot_child_age', 'chatbot_subcategory',
    'child_age', 'child_gender', 'growth_introductory', 'growth_period', 'growth_type', 'parent_gender',
    'relationship_to_parent', 'standard_deviation_category', 'subcategory', 'type_of_article', 'type_of_support', 'vaccination_opens'];
  for (const key of groups) {
    if (!Object.prototype.hasOwnProperty.call(data, key)) continue;
    const source = data[key];
    const records = Array.isArray(source) ? source : source && typeof source === 'object' &&
      Object.keys(source).every(id => /^\d+$/.test(id)) ? Object.values(source) : null;
    if (!records || records.some(record => !record || typeof record !== 'object' || Array.isArray(record) ||
      !(typeof record.id === 'number' && Number.isFinite(record.id) || typeof record.id === 'string' && /^\d+$/.test(record.id)))) {
      throw new Error(`Invalid taxonomy collection: ${key}`);
    }
    data[key] = records;
  }
  return data;
}
