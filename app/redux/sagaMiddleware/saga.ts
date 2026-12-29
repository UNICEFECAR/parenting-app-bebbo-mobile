import {catalogueIdentity, sameCatalogue} from '../../services/catalogueIdentity';
import {canUseSelectedCatalogue, saveContentReplacement, readContentReplacement, finishContentReplacement, resetContentCursors} from '../../services/contentReplacement';
import {getBundledContentResponse, installBundledCatalogue} from '../../services/bundledCatalogue';
import {withPendingForceUpdateRequests} from '../../services/forceUpdateRequests';
import { onAddEditChildSuccess, onHomeapiSuccess, onHomeSurveyapiSuccess, onHomeVideoartapiSuccess, onSponsorApiSuccess, updateIncrementalSyncDT } from './../../services/commonApiService';
import { all, call, cancel, fork, put, select, takeEvery } from 'redux-saga/effects';
import {appConfig} from '../../instances';
import {remoteStrings} from '../../localization/stringResources';
import {withStringSync} from '../../localization/stringSyncPlan';
import commonApiService, { cancelRetryAlert, onChildSetupApiSuccess, onOnLoadApiSuccess, onCountryApiSuccess, retryAlert } from '../../services/commonApiService';
import { ApiJsonArray, FETCH_API, insertInDB } from './sagaActions';
import { InsertInDBSaga } from './sagaInsertInDB';
import {addApiDataInRealm, replaceApiDataInRealm} from '../../services/Utils';
import { fetchAPIStart, receiveAPIFailure, receiveAPISuccess } from './sagaSlice';
type VersionCheck = {value: any; contentReceived: boolean};
function* apiCall(data: ApiJsonArray, dispatch: any, errors: ApiJsonArray[], versionCheck?: VersionCheck): any {
  let stage = 'download';
  try {
    const isStrings = data.apiEndpoint === appConfig.apiConfig.strings;
    // Capture the requested language before downloading; late responses must
    // never overwrite another locale if the user changes language meanwhile.
    const localized = isStrings || data.saveinDB && data.apiEndpoint !== appConfig.apiConfig.countryGroups;
    const language = localized ? yield select(state => state.selectedCountry) : undefined;
    const response = yield call(commonApiService, data.apiEndpoint, data.method, data.postdata);
    if (versionCheck) versionCheck.contentReceived = true;
    // Use one representation throughout validation, staging and completion.
    if (response) {
      if (response.status === '200' || response.status === '204') response.status = Number(response.status);
      if (response.data?.status === '200' || response.data?.status === '204') response.data.status = Number(response.data.status);
    }
    // Incremental endpoints report 204 when there is nothing new to download.
    // Keep the existing cache and accept the response without attempting a write.
    if (response?.status == 204 || (response?.status == 200 && response?.data?.status == 204)) {
      // A full 204 is accepted without retrying. Use this locale's bundled
      // collection (including an empty FAQ list) rather than an absent body.
      if (data.replaceContent && data.saveinDB) {
        const selected = yield select(state => state.selectedCountry);
        const bundled = yield call(getBundledContentResponse, selected.languageCode, data.apiEndpoint);
        if (bundled) return bundled;
      }
      // Incremental 204 and unchanged translations keep their existing cache.
      return response;
    }
    if (response?.status != 200 || ((data.saveinDB || isStrings) && response?.data?.status != 200)) {
      console.error('Content update request failed', {apiEndpoint: data.apiEndpoint, stage,
        httpStatus: response?.status, contentStatus: response?.data?.status});
      errors.push(data);
      return null;
    }
    // An omitted language tag is supported; an explicit contradictory tag is not.
    if (language?.languageCode && response.data?.langcode != null && response.data.langcode !== language.languageCode) {
      throw new Error('Content response language does not match its request');
    }
    if (isStrings) {
      stage = 'persistence';
      yield call(remoteStrings.acceptResponse, language.locale, language.languageCode, response.data);
    } else if (data.saveinDB && !data.replaceContent) {
      stage = 'persistence';
      // A dispatched/forked write does not finish before the success handler.
      // Await persistence before exposing the response or advancing its cursor.
      const saved = yield call(addApiDataInRealm, insertInDB(response, dispatch));
      if (saved !== 'successinsert') {
        console.error('Content update cache write failed', {apiEndpoint: data.apiEndpoint, stage});
        errors.push(data);
        return null;
      }
    }
    return response;
  } catch {
    console.error('Content update failed', {apiEndpoint: data.apiEndpoint, stage});
    errors.push(data);
    return null;
  }
}
function* onApiSuccess(response: any[], prevPage: string, dispatch: any, navigation: any, languageCode: string, activeChild: any, oldErrorObj: any, netInfoIsConnected: any, forceupdatetime: any, downloadMonthlyData: any, enableImageDownload: any, errorArr: ApiJsonArray[], attempted: ApiJsonArray[]): any {

  try {
    const payload = { errorArr: errorArr, fromPage: prevPage, attempted }
    yield put(receiveAPIFailure(payload))
    yield call(updateIncrementalSyncDT, response, dispatch, navigation, languageCode, prevPage);
  } catch (error) {
    console.log('error1', error)
  }
  if (prevPage == 'Terms') {
    try {

      yield call(onOnLoadApiSuccess, response, dispatch, navigation, languageCode, prevPage);
    } catch (error) {
      console.log('error2', error)
    }
    //dispatch action for terms page

  } else if (prevPage == 'AddEditChild') {
    try {

      yield call(onAddEditChildSuccess, response, dispatch, navigation, languageCode, prevPage, activeChild, oldErrorObj)
    } catch (error) {
      console.log('error3', error)
    }
    //dispatch action for sponsor page

  }
  else if (prevPage == 'CountryLanguageSelection') {
    try {

      yield call(onSponsorApiSuccess, response, dispatch, navigation, languageCode, prevPage)
    } catch (error) {
      console.log('error4', error)
    }

  }
  else if (prevPage == '') {
    try {

      console.log('prevPage ********',prevPage)
      yield call(onCountryApiSuccess, response, dispatch, navigation, 'en', prevPage)
    } catch (error) {
      console.log('error5', error)
    }

  }
  else if (prevPage == 'ChildSetup') {
    try {

      yield call(onChildSetupApiSuccess, response, dispatch, navigation, languageCode, prevPage, activeChild, oldErrorObj)
    } catch (error) {
      console.log('error6', error)
    }

  }
  else if (prevPage == 'Home' || prevPage == 'CountryLangChange' || prevPage == 'AppVersionUpdate' || prevPage == 'PeriodicSync' || prevPage == 'ImportScreen' || prevPage == 'DownloadUpdate' || prevPage == 'ForceUpdate' || prevPage == 'DownloadAllData') {
    try {

      yield call(onHomeapiSuccess, response, dispatch, navigation, languageCode, prevPage, activeChild, oldErrorObj, forceupdatetime, downloadMonthlyData, enableImageDownload)
    } catch (error) {
      console.log('error7', error)
    }

  }
  else if (prevPage == 'Survey') {
    try {

      yield call(onHomeSurveyapiSuccess, response, dispatch, navigation, languageCode, prevPage, activeChild, oldErrorObj)
    } catch (error) {
      console.log('error8', error)
    }

  }
  else if (prevPage == 'VideoArticle' || prevPage == 'RelatedVideoArticle') {
    try {

      yield call(onHomeVideoartapiSuccess, response, dispatch, navigation, languageCode, prevPage, activeChild, oldErrorObj)
    } catch (error) {
      console.log('error9', error)
    }

  }
}

export function* onFetchAPI(value: any): any {
  const {payload, prevPage, dispatch, navigation, languageCode, activeChild, oldErrorObj,
    netInfoIsConnected, forceupdatetime, downloadMonthlyData, enableImageDownload, replaceContent} = value;
  const accepted: any[] = [];
  let pending: ApiJsonArray[] = withStringSync(payload, appConfig.apiConfig.strings, prevPage, downloadMonthlyData);
  const selectedTarget = yield select(state => state.selectedCountry);
  let previousIntent;
  if (['Home', 'DownloadUpdate', 'DownloadAllData', 'ForceUpdate', 'CountryLangChange', 'AppVersionUpdate'].includes(prevPage) || replaceContent) {
    try { previousIntent = yield call(readContentReplacement); }
    catch {
      yield call(cancelRetryAlert);
      navigation.reset({index: 0, routes: [{name: 'Localization'}]});
      return;
    }
  }
  // A later manual update must complete the outstanding transaction, rather
  // than merge new data and leave a bundle-replay marker behind.
  if (previousIntent && sameCatalogue(previousIntent.target, selectedTarget)) {
    pending = withPendingForceUpdateRequests(pending, previousIntent.requests);
  }
  if (replaceContent) pending = pending.map(request => ({...request, replaceContent: true}));
  let queued: ApiJsonArray[] = [];
  const hasReplacement = pending.some(request => request.replaceContent && request.saveinDB);
  if (prevPage === 'Home' || prevPage === 'ForceUpdate' || hasReplacement) {
    queued = yield select(state => state.failedOnloadApiObjReducer?.errorObj || []);
    pending = withPendingForceUpdateRequests(pending, queued);
  }
  const deferredArchives = pending.some(request => request.replaceContent && request.saveinDB)
    ? pending.filter(request => request.apiEndpoint === appConfig.apiConfig.archive) : [];
  if (deferredArchives.length) pending = pending.filter(request => request.apiEndpoint !== appConfig.apiConfig.archive);
  const replacementRequests = pending.filter(request => request.replaceContent && request.saveinDB);
  const versionCheck: VersionCheck = {value: forceupdatetime, contentReceived: false};
  let versionTask;
  let replacementIntent;
  const initialRecovery = prevPage === 'Home' && (yield select(state =>
    state.utilsData?.monthlyDownloadDate === 0));
  const fullRefresh = ['DownloadAllData', 'DownloadUpdate', 'CountryLangChange', 'AppVersionUpdate'].includes(prevPage) || initialRecovery;
  let fallbackToBundled = prevPage === 'CountryLangChange';
  const replacementTarget = replacementRequests.length ? yield select(state => state.selectedCountry) : null;
  if (replacementRequests.length) {
    // Await a real storage write before starting any version or content request.
    // The target and complete batch survive an immediate process termination.
    try {
      if (versionCheck.value == null && previousIntent?.target?.languageCode === replacementTarget.languageCode &&
        previousIntent?.target?.countryId === Number(replacementTarget.countryId)) versionCheck.value = previousIntent.version;
      fallbackToBundled = fallbackToBundled || (previousIntent?.target?.languageCode === replacementTarget.languageCode &&
        previousIntent?.target?.countryId === Number(replacementTarget.countryId) && previousIntent.fallbackToBundled === true);
      replacementIntent = {target: replacementTarget, requests: [...pending, ...deferredArchives], version: versionCheck.value, fallbackToBundled,
        ...(sameCatalogue(previousIntent?.target, replacementTarget) ? {operationId: previousIntent?.operationId} : {})};
      const savedIntent = yield call(saveContentReplacement, replacementIntent);
      if (savedIntent) replacementIntent = savedIntent;
    } catch {
      yield call(cancelRetryAlert);
      navigation.reset({index: 0, routes: [{name: "Localization"}]});
      return;
    }
  }
  if (netInfoIsConnected && fullRefresh && versionCheck.value == null) {
    versionTask = yield fork(function* (): any {
      try {
        const version = yield call(commonApiService, appConfig.apiConfig.checkUpdate, 'get', {});
        // A late version may describe content published after this batch began
        // receiving data. Leave it unacknowledged for the next update check.
        if (!versionCheck.contentReceived && version?.status === 200 && version.data?.status === 200 && version.data.updated_at != null) {
          versionCheck.value = String(version.data.updated_at);
        }
      } catch { /* Content can still download if the version check is unavailable. */ }
    });
  }
  const attempted = pending;
  let failed: ApiJsonArray[] = [];
  if (replacementRequests.length) {
    // Persist retry intent before downloading, including if the process stops
    // before the normal completion/failure handler can run.
    yield put(receiveAPIFailure({errorArr: replacementRequests, attempted: [], fromPage: prevPage}));
  }
  yield put(fetchAPIStart());
  do {
    // Offline onboarding continues using bundled data, without network timeouts or dialogs.
    if (netInfoIsConnected === false) { failed = pending; break; }
    failed = [];
    const batch: any[] = yield all(pending.map(request => call(apiCall, request, dispatch, failed, versionCheck)));
    // Neither completion nor a retry dialog waits for an optional version check.
    if (versionTask) { yield cancel(versionTask); versionTask = undefined; }
    accepted.push(...batch.filter(Boolean));
    if (!failed.length && replacementRequests.length) {
      const staged = accepted.filter(response => replacementRequests.some(request =>
        request.apiEndpoint === response.apiEndpoint) && response?.status === 200 && response?.data?.status === 200);
      // An accepted 204 without a bundled endpoint intentionally keeps its
      // table. Every required request still needs an accepted result.
      const covered = replacementRequests.every(request => accepted.some(response =>
        request.apiEndpoint === response.apiEndpoint && (response?.status === 204 ||
          response?.status === 200 && [200, 204].includes(response?.data?.status))));
      const saved = !covered ? '' : replacementIntent?.operationId
        ? yield call(replaceApiDataInRealm, staged, catalogueIdentity(replacementTarget, replacementIntent.operationId))
        : yield call(replaceApiDataInRealm, staged);
      if (saved !== 'successinsert') {
        failed = [...replacementRequests];
        // Discard uncommitted responses before retrying the entire transaction.
        for (let index = accepted.length - 1; index >= 0; index--) {
          if (replacementRequests.some(request => request.apiEndpoint === accepted[index].apiEndpoint)) accepted.splice(index, 1);
        }
      }
    }
    if (!failed.length || !netInfoIsConnected || ['ImportScreen', 'Survey', 'VideoArticle', 'RelatedVideoArticle'].includes(prevPage)) break;
    try {
      yield call(retryAlert);
    } catch {
      try { yield call(cancelRetryAlert); } catch { /* The system dismissed the fallback notice. */ }
      break;
    }
    pending = failed;
  } while (pending.length);

  if (failed.length && replacementRequests.length) {
    // Staged successes are not durable. Requeue the whole replacement after
    // cancellation/offline exit and do not advance its cursors or expose it.
    failed = [...new Set([...failed, ...replacementRequests, ...deferredArchives])];
    for (let index = accepted.length - 1; index >= 0; index--) {
      if (replacementRequests.some(request => request.apiEndpoint === accepted[index].apiEndpoint)) accepted.splice(index, 1);
    }
  }

  if (!failed.length && deferredArchives.length &&
    [appConfig.apiConfig.articles, appConfig.apiConfig.activities, appConfig.apiConfig.faqs, appConfig.apiConfig.videoArticles]
      .every(endpoint => replacementRequests.some(request => request.apiEndpoint === endpoint && !request.postdata?.datetime))) {
    // These full tables already exclude archived rows. Retire the covered work
    // only after commit; a failed replacement must retain it for a later retry.
    yield put(receiveAPIFailure({errorArr: [], attempted: [...deferredArchives, ...queued.filter(request => request.apiEndpoint === appConfig.apiConfig.archive)], fromPage: prevPage}));
  }

  if (replacementRequests.length) {
    if (failed.length && fallbackToBundled) {
      try {
        const alreadyInstalled = yield call(canUseSelectedCatalogue, replacementTarget, replacementTarget);
        if (!alreadyInstalled) {
          yield call(installBundledCatalogue, replacementTarget.languageCode, replacementTarget);
          yield call(resetContentCursors, dispatch);
        }
      } catch {
        // Do not expose the previous country's cache under the new selection.
        yield call(cancelRetryAlert);
        navigation.reset({index: 0, routes: [{name: "Localization"}]});
        return;
      }
    }
  }

  // Clear the previous locale's cursors even when this locale returned 204.
  // onApiSuccess then applies only timestamps supplied by the new responses.
  if (!failed.length && replacementRequests.length && fallbackToBundled) yield call(resetContentCursors, dispatch);

  yield call(onApiSuccess, accepted, prevPage, dispatch, navigation, languageCode, activeChild,
    oldErrorObj, netInfoIsConnected, versionCheck.value, downloadMonthlyData,
    enableImageDownload, failed, attempted);
  yield put(receiveAPISuccess(accepted));
  if (!failed.length && replacementIntent) {
    // Completion handlers have now refreshed Redux and applied its cursors.
    // A crash or failed persistence leaves the journal available for startup.
    try { yield call(finishContentReplacement, replacementIntent, dispatch); }
    catch { /* Retain recovery intent; never replay over the committed Realm catalogue. */ }
  }
}
export function* fetchAPISaga(): any {
  yield takeEvery(FETCH_API, onFetchAPI);
}
export default function* rootSaga(): any {
  yield all([fetchAPISaga(), InsertInDBSaga()]);
}


