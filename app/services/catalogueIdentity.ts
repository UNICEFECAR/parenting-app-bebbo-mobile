/** Stored with content in the existing ConfigSettings table; no Realm migration. */
export const CATALOGUE_IDENTITY_KEY = '__content_catalogue_v1';
export type CatalogueIdentity = {countryId: number; languageCode: string; operationId?: string};

export function canonicalCountryId(value: unknown): number | undefined {
  const id = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : value;
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : undefined;
}
export function catalogueIdentity(target: any, operationId?: string): CatalogueIdentity {
  const countryId = canonicalCountryId(target?.countryId ?? target?.CountryID);
  if (!countryId || typeof target?.languageCode !== 'string' || !target.languageCode) throw new Error('Invalid catalogue identity');
  return {countryId, languageCode: target.languageCode, ...(operationId ? {operationId} : {})};
}
export function sameCatalogue(left: any, right: any): boolean {
  const id = canonicalCountryId(left?.countryId ?? left?.CountryID);
  return id !== undefined && id === canonicalCountryId(right?.countryId ?? right?.CountryID) &&
    typeof left?.languageCode === 'string' && left.languageCode === right?.languageCode;
}
export function readCatalogueIdentity(realm: any): CatalogueIdentity | null {
  const row = realm.objects('ConfigSettings').filtered('key == $0', CATALOGUE_IDENTITY_KEY)[0];
  if (!row) return null;
  const saved = JSON.parse(row.value);
  return catalogueIdentity(saved, saved.operationId);
}
