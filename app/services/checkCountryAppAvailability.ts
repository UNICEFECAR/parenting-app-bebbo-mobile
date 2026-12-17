import commonApiService from './commonApiService';
import {appConfig} from '../instances';
import {saveCachedCountryAppUpdate} from './countryAppUpdateStorage';

/** Both country entry points use the same live check and fail-open behavior. */
export async function checkCountryAppAvailability(
  countryId: number | string,
  connected: boolean | null | undefined,
): Promise<any | null> {
  if (connected !== true) return null;
  try {
    const response = await commonApiService(appConfig.apiConfig.checkUpdate, 'get', {}, Number(countryId));
    const update = response?.data?.app_update;
    if (response?.status >= 200 && response?.status < 300 && update?.flag != null) {
      await saveCachedCountryAppUpdate(countryId, update);
      return Number(update.flag) === 1 ? update : null;
    }
  } catch (error) {
    console.log('Unable to check country app update:', error);
  }
  return null;
}
