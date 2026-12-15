import {setCountriesStore} from '../redux/reducers/localizationSlice';

/** Populate first-launch navigation without waiting for CMS or Realm writes. */
export function seedStartupCountries(
  cached: string,
  bundled: Record<string, any[]>,
  language: string,
  dispatch: (action: any) => void,
): void {
  try {
    const countries = JSON.parse(cached);
    if (Array.isArray(countries) && countries.length > 0) return;
  } catch { /* A missing or invalid cache can use the bundled catalogue. */ }
  const countries = bundled[language]?.length
    ? bundled[language]
    : Object.values(bundled).find(value => Array.isArray(value) && value.length > 0);
  if (countries?.length) dispatch(setCountriesStore(countries));
}
