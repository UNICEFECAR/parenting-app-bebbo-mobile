import AsyncStorage from '@react-native-async-storage/async-storage';
import {backupFlavor} from '../instances';
import type {ApiJsonArray} from '../redux/sagaMiddleware/sagaActions';
import {receiveAPIFailure} from '../redux/sagaMiddleware/sagaSlice';
import {onLocalizationSelect, setSponsorStore, setrestartOnLangChange, setAppLayoutDirectionParams} from '../redux/reducers/localizationSlice';
import {setIncrementalSyncDT} from '../redux/reducers/utilsSlice';
import {getAllDataOnRetryToStore} from '../assets/translations/appOfflineData/getDataToStore';
import i18n from 'i18next';
import {installBundledCatalogue} from './bundledCatalogue';

const KEY = `pending-content-replacement-v1:${backupFlavor}`;
export type ReplacementIntent = {target: any; requests: ApiJsonArray[]; version?: any; fallbackToBundled?: boolean};

export async function saveContentReplacement(intent: ReplacementIntent): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(intent));
}
export async function clearContentReplacement(expected?: ReplacementIntent): Promise<void> {
  if (expected && JSON.stringify(await readContentReplacement()) !== JSON.stringify(expected)) return;
  await AsyncStorage.removeItem(KEY);
}
export async function readContentReplacement(): Promise<ReplacementIntent | null> {
  const value = await AsyncStorage.getItem(KEY);
  if (!value) return null;
  const intent = JSON.parse(value);
  if (!intent?.target?.languageCode || !intent.target.locale || !Number.isFinite(intent.target.countryId) || !Array.isArray(intent.requests) || !intent.requests.length ||
    !intent.requests.every((request: any) => typeof request?.apiEndpoint === 'string' && typeof request.method === 'string')) {
    throw new Error('Invalid pending content replacement');
  }
  return intent;
}
export function resetContentCursors(dispatch: (action: any) => unknown): void {
  for (const key of ['articlesDatetime', 'videoArticlesDatetime', 'activitiesDatetime',
    'faqsDatetime', 'archiveDatetime', 'faqPinnedContentDatetime', 'faqUpdatedPinnedContentDatetime']) {
    dispatch(setIncrementalSyncDT({key, value: ''}));
  }
}

/** Restore intent only: bundled content is usable offline; online retries still need the normal prompt. */
export async function recoverContentReplacement(dispatch: (action: any) => unknown): Promise<void> {
  const intent = await readContentReplacement();
  if (!intent) return;
  if (intent.fallbackToBundled) await installBundledCatalogue(intent.target.languageCode);
  dispatch(onLocalizationSelect({country: {countryId: intent.target.countryId}, language: intent.target}));
  dispatch(setSponsorStore(intent.target.sponsors || []));
  dispatch(receiveAPIFailure({errorArr: [], fromPage: 'OnLoad'}));
  dispatch(receiveAPIFailure({errorArr: intent.requests, attempted: [], fromPage: 'CountryLangChange'}));
  if (intent.fallbackToBundled) resetContentCursors(dispatch);
  // Recover to the usual update prompt, not an obsolete automatic-download route.
  dispatch(setrestartOnLangChange('no'));
  dispatch(setAppLayoutDirectionParams({}));
  await i18n.changeLanguage(intent.target.locale);
  for (const request of intent.requests) {
    await getAllDataOnRetryToStore(request.apiEndpoint, intent.target.languageCode, dispatch, 'CountryLangChange');
  }
}
