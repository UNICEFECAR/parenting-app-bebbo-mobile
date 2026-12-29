import {dataRealmCommon} from '../database/dbquery/dataRealmCommon';
import {readCatalogueIdentity, sameCatalogue} from './catalogueIdentity';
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
export type ReplacementIntent = {target: any; requests: ApiJsonArray[]; version?: any; fallbackToBundled?: boolean; operationId?: string};

function normaliseReplacementIntent(intent: ReplacementIntent): ReplacementIntent {
  const rawId = intent?.target?.countryId;
  // Bundled/Realm countries use string IDs; API selections may use numbers.
  const countryId = typeof rawId === 'string' && /^\d+$/.test(rawId.trim())
    ? Number(rawId.trim()) : rawId;
  if (!intent?.target?.languageCode || !intent.target.locale ||
    typeof countryId !== 'number' || !Number.isSafeInteger(countryId) || countryId <= 0 ||
    !Array.isArray(intent.requests) || !intent.requests.length ||
    !intent.requests.every((request: any) => typeof request?.apiEndpoint === 'string' && typeof request.method === 'string')) {
    throw new Error('Invalid pending content replacement');
  }
  return {...intent, target: {...intent.target, countryId}};
}

// Serialize journal changes so an older clear cannot race a newer save.
let journalQueue: Promise<unknown> = Promise.resolve();
let operationSequence = 0;
let flushPersistence: (() => Promise<unknown>) | undefined;
export function configureContentPersistence(flush: () => Promise<unknown>): void {
  flushPersistence = flush;
}
/** Keep recovery intent until the displayed catalogue and cursors are durable. */
export async function finishContentReplacement(intent: ReplacementIntent, dispatch?: (action: any) => unknown): Promise<void> {
  if (!flushPersistence) throw new Error('Content persistence unavailable');
  if (dispatch) {
    for (const request of intent.requests.filter(item => item.saveinDB)) {
      await getAllDataOnRetryToStore(request.apiEndpoint, intent.target.languageCode, dispatch, 'CountryLangChange', undefined, true);
    }
  }
  await flushPersistence();
  await clearContentReplacement(intent);
}
function journalWork<T>(work: () => Promise<T>): Promise<T> {
  const result = journalQueue.then(work);
  journalQueue = result.catch(() => undefined);
  return result;
}
async function readSavedReplacement(): Promise<ReplacementIntent | null> {
  const value = await AsyncStorage.getItem(KEY);
  return value ? normaliseReplacementIntent(JSON.parse(value)) : null;
}
export async function saveContentReplacement(intent: ReplacementIntent): Promise<ReplacementIntent> {
  const saved = normaliseReplacementIntent({...intent, operationId: intent.operationId ||
    `${Date.now().toString(36)}-${++operationSequence}-${Math.random().toString(36).slice(2)}`});
  return journalWork(async () => {await AsyncStorage.setItem(KEY, JSON.stringify(saved)); return saved;});
}
export async function clearContentReplacement(expected?: ReplacementIntent): Promise<void> {
  return journalWork(async () => {
    if (expected) {
      const current = await readSavedReplacement();
      if (expected.operationId) {
        if (current?.operationId !== expected.operationId) return;
      } else {
        const currentContent = {...current};
        const expectedContent = normaliseReplacementIntent(expected);
        delete currentContent.operationId;
        delete expectedContent.operationId;
        if (JSON.stringify(currentContent) !== JSON.stringify(expectedContent)) return;
      }
    }
    await AsyncStorage.removeItem(KEY);
  });
}
export async function readContentReplacement(): Promise<ReplacementIntent | null> {
  await journalQueue;
  return readSavedReplacement();
}
/** A selection is not proof that its Realm replacement succeeded. */
export async function canUseSelectedCatalogue(target: any, current: any): Promise<boolean> {
  if (!sameCatalogue(target, current)) return false;
  const realm = await dataRealmCommon.openRealm();
  if (!realm) throw new Error('Content storage unavailable');
  const installed = readCatalogueIdentity(realm);
  if (installed) return sameCatalogue(installed, target);
  // Existing installations predate the identity marker. Keep their downloaded
  // catalogue unless an uncompleted country change explicitly says otherwise.
  const pending = await readContentReplacement();
  return !(pending?.fallbackToBundled && sameCatalogue(pending.target, target));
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
  const realm = await dataRealmCommon.openRealm();
  if (!realm) throw new Error('Content storage unavailable');
  const installed = readCatalogueIdentity(realm);
  const committed = sameCatalogue(installed, intent.target) && Boolean(intent.operationId && installed?.operationId === intent.operationId);
  let installedBundle = false;
  if (intent.fallbackToBundled && !sameCatalogue(installed, intent.target)) {
    await installBundledCatalogue(intent.target.languageCode, intent.target);
    installedBundle = true;
  }
  dispatch(onLocalizationSelect({country: {countryId: intent.target.countryId}, language: intent.target}));
  dispatch(setSponsorStore(intent.target.sponsors || []));
  dispatch(receiveAPIFailure({errorArr: committed ? [] : intent.requests,
    attempted: committed ? intent.requests : [], fromPage: 'CountryLangChange'}));
  if (installedBundle || intent.fallbackToBundled) resetContentCursors(dispatch);
  // Recover to the usual update prompt, not an obsolete automatic-download route.
  dispatch(setrestartOnLangChange('no'));
  dispatch(setAppLayoutDirectionParams({}));
  await i18n.changeLanguage(intent.target.locale);
  for (const request of intent.requests) {
    await getAllDataOnRetryToStore(request.apiEndpoint, intent.target.languageCode, dispatch, 'CountryLangChange', undefined, committed);
  }
  if (committed) await finishContentReplacement(intent);
}
