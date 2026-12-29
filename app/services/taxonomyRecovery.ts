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
export function normaliseTaxonomyContent(value: unknown, requireChildGenders = false, requiredGenderNames: string[] = []): Record<string, any> {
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
    data[key] = key === 'child_gender' ? records.map(record => {
      const id = Number(record.id);
      if (!Number.isSafeInteger(id)) throw new Error('Invalid child gender ID');
      return {...record, id};
    }) : records;
  }
  if (requireChildGenders && !data.child_gender?.length) throw new Error('Missing child gender options');
  if (requireChildGenders) {
    const genders = data.child_gender;
    if (genders.some((item: any) => item.id <= 0) || new Set(genders.map((item: any) => item.id)).size !== genders.length ||
      requiredGenderNames.some(name => genders.filter((item: any) => item.unique_name === name).length !== 1)) {
      throw new Error('Invalid selectable child gender options');
    }
  }
  return data;
}

/** Preserve the paired growth catalogue when a server response is incomplete. */
export function validateGrowthReferenceContent(value: any, reference?: any): void {
  const weight = value?.weight_for_height, height = value?.height_for_age;
  if (!Array.isArray(weight) || !Array.isArray(height) || Boolean(weight.length) !== Boolean(height.length)) {
    throw new Error('Incomplete growth reference collections');
  }
  // The database writer checks pair integrity; API mapping also checks the
  // guidance expected for this language, including existing sparse packs.
  if (reference === null) return;
  if (reference?.weight_for_height?.length && !weight.length || reference?.height_for_age?.length && !height.length) {
    throw new Error('Missing growth reference collections');
  }
  const fields = [
    ['weight_for_height', weight, ['goodText', 'warrningSmallHeightText', 'emergencySmallHeightText', 'warrningBigHeightText', 'emergencyBigHeightText']],
    ['height_for_age', height, ['goodText', 'warrningSmallLengthText', 'emergencySmallLengthText', 'warrningBigLengthText']],
  ] as const;
  for (const [group, records, keys] of fields) for (const record of records) {
    if (!Array.isArray(record?.child_age) || record.child_age.some((id: any) => !Number.isSafeInteger(id))) {
      throw new Error('Invalid growth reference ages');
    }
    const expected = reference?.[group]?.filter((item: any) => item.child_age?.length === record.child_age.length &&
      item.child_age.every((id: number) => record.child_age.includes(id)));
    for (const key of keys) {
      const text = record[key];
      if (expected?.length && !expected.every((item: any) => item[key] != null) && text == null) continue;
      if (!text || typeof text.name !== 'string' || typeof text.text !== 'string' ||
        !Array.isArray(text.articleID) || text.articleID.some((id: any) => !Number.isSafeInteger(id))) {
        throw new Error('Incomplete growth reference guidance');
      }
    }
  }
}
