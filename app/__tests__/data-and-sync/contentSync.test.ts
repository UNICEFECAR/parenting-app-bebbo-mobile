import {canUseSelectedCatalogue, saveContentReplacement, readContentReplacement, resetContentCursors} from '../../services/contentReplacement';
import {getBundledContentResponse, installBundledCatalogue} from '../../services/bundledCatalogue';
import {remoteStrings} from '../../localization/stringResources';
import {runSaga} from 'redux-saga';
import {onFetchAPI} from '../../redux/sagaMiddleware/saga';
import commonApiService, {onHomeapiSuccess, onHomeSurveyapiSuccess, onSponsorApiSuccess, onOnLoadApiSuccess, onChildSetupApiSuccess, retryAlert, updateIncrementalSyncDT} from '../../services/commonApiService';
import {addApiDataInRealm, replaceApiDataInRealm} from '../../services/Utils';

jest.mock('../../instances', () => ({
  appConfig: {apiConfig: {countryGroups: 'country-groups', strings: 'strings', checkUpdate: 'check-update', faqs: 'faqs', articles: 'articles', activities: 'activities', videoArticles: 'video-articles', archive: 'archive'}},
  articledata: {'al-sq': [{id: 331}]}, FaqsData: {'al-sq': [{id: 17}], uk: []},
  ActivitiesData: {}, basicPagesData: {}, taxonomydata: {}, dailyHomeNotificationdata: {},
  standardDevData: {}, vaccineData: {}, healthCheckupsData: {}, ChildDevelopmentData: {},
  MileStonesData: {}, VideoArticleData: {}, SurveyData: {},
}));
jest.mock('../../localization/stringResources', () => ({remoteStrings: {acceptResponse: jest.fn()}}));

jest.mock('../../services/commonApiService', () => ({
  __esModule: true, default: jest.fn(),
  updateIncrementalSyncDT: jest.fn(), onHomeapiSuccess: jest.fn(), onHomeSurveyapiSuccess: jest.fn(),
  retryAlert: jest.fn(), cancelRetryAlert: jest.fn(),
  onSponsorApiSuccess: jest.fn(), onOnLoadApiSuccess: jest.fn(), onChildSetupApiSuccess: jest.fn(),
}));
jest.mock('../../services/contentReplacement', () => ({
  readContentReplacement: jest.fn(async () => null), saveContentReplacement: jest.fn(),
  clearContentReplacement: jest.fn(), finishContentReplacement: jest.fn(), resetContentCursors: jest.fn(), canUseSelectedCatalogue: jest.fn(async () => false),
}));
jest.mock('../../services/bundledCatalogue', () => ({installBundledCatalogue: jest.fn(), getBundledContentResponse: jest.fn()}));
jest.mock('../../services/Utils', () => ({addApiDataInRealm: jest.fn(), replaceApiDataInRealm: jest.fn()}));
jest.mock('../../redux/sagaMiddleware/sagaSlice', () => ({
  fetchAPIStart: () => ({type: 'start'}),
  receiveAPIFailure: (payload: any) => ({type: 'failure', payload}),
  receiveAPISuccess: (payload: any) => ({type: 'success', payload}),
}));
const request = {apiEndpoint: 'articles', method: 'get', postdata: {}, saveinDB: true};
const response = {apiEndpoint: 'articles', status: 200, data: {status: 200, datetime: 'new-cursor', data: [{id: 1}]}};
let actions: any[];
function start(options: any = {}) {
  return runSaga({getState: () => ({selectedCountry: {locale: 'ALsq', languageCode: 'al-sq', countryId: 6}, failedOnloadApiObjReducer: {errorObj: options.queued || []}}), dispatch: action => {actions.push(action);}}, onFetchAPI, {
    payload: [request], prevPage: 'ImportScreen', dispatch: jest.fn(), netInfoIsConnected: true, ...options,
  });
}
async function settle() {for (let i=0;i<20;i++) await Promise.resolve();}
beforeEach(() => {
  jest.clearAllMocks(); actions = [];
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.mocked(commonApiService).mockResolvedValue(response as any);
  jest.mocked(addApiDataInRealm).mockResolvedValue('successinsert');
  jest.mocked(replaceApiDataInRealm).mockResolvedValue('successinsert');
  jest.mocked(getBundledContentResponse).mockImplementation((_language, apiEndpoint) => ({
    apiEndpoint, status: 200, data: {status: 200, data: []},
  }));
  jest.mocked(retryAlert).mockRejectedValue(new Error('Cancel retry'));
});
afterEach(() => jest.restoreAllMocks());

test('success handlers and delta cursors wait for the actual content transaction', async () => {
  let finish!: (value: string) => void;
  jest.mocked(addApiDataInRealm).mockReturnValue(new Promise(resolve => {finish = resolve;}));
  const task = start(); await settle();
  expect(addApiDataInRealm).toHaveBeenCalledTimes(1);
  expect(onHomeapiSuccess).not.toHaveBeenCalled();
  expect(updateIncrementalSyncDT).not.toHaveBeenCalled();
  finish('successinsert'); await task.toPromise();
  expect(updateIncrementalSyncDT).toHaveBeenCalledWith([response], expect.anything(), undefined, undefined, 'ImportScreen');
  expect(onHomeapiSuccess).toHaveBeenCalledTimes(1);
});

test('failed persistence is retriable and cannot advance a cursor past missing offline content', async () => {
  jest.mocked(addApiDataInRealm).mockResolvedValue('');
  await start({prevPage: 'PeriodicSync'}).toPromise();
  expect(retryAlert).toHaveBeenCalledTimes(1);
  expect(console.error).toHaveBeenCalledWith('Content update cache write failed', {apiEndpoint: 'articles', stage: 'persistence'});
  expect(actions.find(action => action.type === 'success')?.payload).toEqual([]);
  for (const call of jest.mocked(updateIncrementalSyncDT).mock.calls) {
    expect(call[0]).not.toContain(response);
  }
  expect(actions.find(action => action.type === 'failure').payload.errorArr).toEqual([request]);
});

test.each([503, 401])('HTTP %s failures do not enter the content cache', async status => {
  jest.mocked(commonApiService).mockResolvedValue({...response, status} as any);
  await start({prevPage: 'PeriodicSync'}).toPromise();
  expect(addApiDataInRealm).not.toHaveBeenCalled();
  expect(retryAlert).toHaveBeenCalledTimes(1);
});

test('an application-level content error is handled even when HTTP status is 200', async () => {
  jest.mocked(commonApiService).mockResolvedValue({...response, data: {status: 500}} as any);
  await start({prevPage: 'PeriodicSync'}).toPromise();
  expect(addApiDataInRealm).not.toHaveBeenCalled();
  expect(retryAlert).toHaveBeenCalledTimes(1);
});

test.each(['activities', 'faqs', 'video-articles', 'archive'])(
  '%s with no incremental changes completes without a cache write or retry', async apiEndpoint => {
    const unchanged = {apiEndpoint, status: 200, data: {status: 204}};
    jest.mocked(commonApiService).mockResolvedValue(unchanged as any);
    await start({payload: [{...request, apiEndpoint}], prevPage: 'ImportScreen'}).toPromise();
    expect(addApiDataInRealm).not.toHaveBeenCalled();
    expect(retryAlert).not.toHaveBeenCalled();
    expect(actions.find(action => action.type === 'failure').payload.errorArr).toEqual([]);
    expect(actions.find(action => action.type === 'success').payload).toEqual([unchanged]);
    expect(onHomeapiSuccess).toHaveBeenCalledTimes(1);
  },
);

test('HTTP 204 completes without trying to persist an absent body', async () => {
  jest.mocked(commonApiService).mockResolvedValue({apiEndpoint: 'articles', status: 204} as any);
  await start().toPromise();
  expect(addApiDataInRealm).not.toHaveBeenCalled();
  expect(retryAlert).not.toHaveBeenCalled();
  expect(actions.find(action => action.type === 'failure').payload.errorArr).toEqual([]);
});

test('non-persisted survey responses keep their existing success path', async () => {
  await start({payload: [{...request, saveinDB: false}], prevPage: 'Survey'}).toPromise();
  expect(addApiDataInRealm).not.toHaveBeenCalled();
  expect(onHomeSurveyapiSuccess).toHaveBeenCalledTimes(1);
  expect(actions.some(action => action.type === 'success')).toBe(true);
});

test('overlapping downloads retain separate failure lists', async () => {
  let cancel!: (error: Error) => void;
  jest.mocked(commonApiService).mockResolvedValueOnce({...response, status: 503} as any);
  jest.mocked(retryAlert).mockImplementationOnce(() => new Promise((_resolve, reject) => {cancel = reject;}));
  const failed = start({prevPage: 'PeriodicSync'}); await settle();
  await start().toPromise();
  cancel(new Error('Cancel first request')); await failed.toPromise();
  const failures = actions.filter(action => action.type === 'failure');
  expect(failures[failures.length-1].payload.errorArr).toEqual([request]);
});


test.each(['country-groups', 'taxonomies'])('a failed background startup %s request offers retry and preserves failures when cancelled', async apiEndpoint => {
  const startupRequest = {...request, apiEndpoint};
  jest.mocked(commonApiService).mockResolvedValue({...response, apiEndpoint, status: 503} as any);
  await start({prevPage: '', payload: [startupRequest]}).toPromise();
  expect(retryAlert).toHaveBeenCalledTimes(1);
  expect(actions.find(action => action.type === 'failure')?.payload.errorArr).toEqual([startupRequest]);
  expect(actions.find(action => action.type === 'success')?.payload).toEqual([]);
  expect(updateIncrementalSyncDT).toHaveBeenCalledWith([], expect.anything(), undefined, undefined, '');
});

test('cancellation passes only accepted responses to cache consumers and cursors', async () => {
  jest.mocked(commonApiService)
    .mockResolvedValueOnce(response as any)
    .mockResolvedValueOnce({...response, apiEndpoint: 'taxonomies', status: 503} as any);
  await start({payload: [request, {...request, apiEndpoint: 'taxonomies'}]}).toPromise();
  expect(actions.find(action => action.type === 'success')?.payload).toEqual([response]);
  expect(updateIncrementalSyncDT).toHaveBeenCalledWith([response], expect.anything(), undefined, undefined, 'ImportScreen');
});

test('retry keeps accepted responses and reissues only the failed request, including its parameters', async () => {
  const second = {...request, postdata:{page:2}};
  const secondResponse = {...response, data:{...response.data, datetime:'second-page'}};
  jest.mocked(commonApiService).mockResolvedValueOnce(response as any)
    .mockResolvedValueOnce({...response,status:503} as any).mockResolvedValueOnce(secondResponse as any);
  jest.mocked(retryAlert).mockResolvedValueOnce('Retry');
  await start({payload:[request,second], prevPage: 'PeriodicSync'}).toPromise();
  expect(jest.mocked(commonApiService).mock.calls.map(call => call[2])).toEqual([{}, {page:2}, {page:2}]);
  expect(actions.filter(action => action.type === 'success')).toEqual([{type:'success',payload:[response,secondResponse]}]);
  expect(onHomeapiSuccess).toHaveBeenCalledTimes(1);
});

test.each([
  ['CountryLanguageSelection', false], ['CountryLangChange', false],
  ['ForceUpdate', false], ['DownloadUpdate', false], ['DownloadAllData', false], ['Home', false], ['PeriodicSync', true],
])('strings use the shared API and persistence path during %s', async (prevPage, downloadMonthlyData) => {
  const stringsResponse = {apiEndpoint: 'strings', status: 200, data: {status: 200, langcode: 'al-sq', data: []}};
  jest.mocked(commonApiService).mockImplementation(async (endpoint: any) => endpoint === 'strings' ? stringsResponse : response as any);
  await start({prevPage, downloadMonthlyData}).toPromise();
  expect(commonApiService).toHaveBeenCalledWith('strings', 'get', {});
  expect(remoteStrings.acceptResponse).toHaveBeenCalledWith('ALsq', 'al-sq', stringsResponse.data);
  expect(addApiDataInRealm).toHaveBeenCalledTimes(1);
  expect(actions.find(action => action.type === 'failure').payload.errorArr).toEqual([]);
});

test('loader waits for strings to be saved before reporting completion', async () => {
  let save!: () => void;
  jest.mocked(remoteStrings.acceptResponse).mockImplementationOnce(() => new Promise(resolve => {save = resolve;}));
  jest.mocked(commonApiService).mockResolvedValue({apiEndpoint: 'strings', status: 200, data: {status: 200}} as any);
  const task = start({payload: [], prevPage: 'ForceUpdate'});
  await settle();
  expect(actions.some(action => action.type === 'success')).toBe(false);
  save();
  await task.toPromise();
  expect(actions.some(action => action.type === 'success')).toBe(true);
});

test('failed strings persistence participates in the existing retry and fallback flow', async () => {
  jest.mocked(commonApiService).mockResolvedValue({apiEndpoint: 'strings', status: 200, data: {status: 200}} as any);
  jest.mocked(remoteStrings.acceptResponse).mockRejectedValueOnce(new Error('Cannot save strings'));
  await start({payload: [], prevPage: 'ForceUpdate'}).toPromise();
  expect(retryAlert).toHaveBeenCalledTimes(1);
  expect(actions.find(action => action.type === 'failure').payload.errorArr).toEqual([
    {apiEndpoint: 'strings', method: 'get', postdata: {}, saveinDB: false},
  ]);
  expect(addApiDataInRealm).not.toHaveBeenCalled();
});

test.each(['CountryLanguageSelection', 'Terms', 'ChildSetup'])(
  'offline %s queues its requests and continues without network calls or retry dialogs', async prevPage => {
    await start({prevPage, netInfoIsConnected: false}).toPromise();
    expect(commonApiService).not.toHaveBeenCalled();
    expect(retryAlert).not.toHaveBeenCalled();
    expect(addApiDataInRealm).not.toHaveBeenCalled();
    const queued = actions.find(action => action.type === 'failure').payload;
    expect(queued.errorArr).toContainEqual(request);
    expect(queued.attempted).toEqual(queued.errorArr);
    if (prevPage === 'CountryLanguageSelection') {
      expect(queued.errorArr).toContainEqual({apiEndpoint: 'strings', method: 'get', postdata: {}, saveinDB: false});
    }
    expect(actions.find(action => action.type === 'success').payload).toEqual([]);
    const continuation = {CountryLanguageSelection: onSponsorApiSuccess, Terms: onOnLoadApiSuccess, ChildSetup: onChildSetupApiSuccess}[prevPage];
    expect(continuation).toHaveBeenCalledTimes(1);
  },
);

test.each(['Survey', 'VideoArticle', 'RelatedVideoArticle'])(
  '%s failures cannot open retry dialogs alongside a Home update prompt', async prevPage => {
    jest.mocked(commonApiService).mockResolvedValue({...response, status: 503} as any);
    await start({prevPage}).toPromise();
    expect(retryAlert).not.toHaveBeenCalled();
    expect(actions.find(action => action.type === 'failure').payload.errorArr).toEqual([request]);
  },
);


test('full download starts the CMS version check alongside content and passes an early version to completion', async () => {
  jest.mocked(commonApiService).mockImplementation(async (endpoint: any) => {
    if (endpoint === 'check-update') return {status: 200, data: {status: 200, updated_at: '123'}} as any;
    if (endpoint === 'strings') return {status: 200, data: {status: 200, data: []}} as any;
    return response as any;
  });
  await start({prevPage: 'DownloadAllData'}).toPromise();
  expect(jest.mocked(commonApiService).mock.calls[0]).toEqual(['check-update', 'get', {}]);
  expect(jest.mocked(onHomeapiSuccess).mock.calls[0][7]).toBe('123');
});

test('a hanging version check does not block content requests, database writes or completion', async () => {
  jest.mocked(commonApiService).mockImplementation((endpoint: any) => {
    if (endpoint === 'check-update') return new Promise(() => {});
    return Promise.resolve(endpoint === 'strings'
      ? {apiEndpoint: 'strings', status: 200, data: {status: 200, data: []}}
      : response) as any;
  });
  const task = start({prevPage: 'DownloadUpdate'});
  await settle();
  expect(commonApiService).toHaveBeenCalledWith('articles', 'get', {});
  expect(addApiDataInRealm).toHaveBeenCalledTimes(1);
  await task.toPromise();
  expect(onHomeapiSuccess).toHaveBeenCalledTimes(1);
  expect(jest.mocked(onHomeapiSuccess).mock.calls[0][7]).toBeUndefined();
});

test('a version received after content starts arriving is not marked as fully downloaded', async () => {
  let finishVersion!: (value: any) => void;
  let finishWrite!: (value: string) => void;
  jest.mocked(commonApiService).mockImplementation((endpoint: any) => {
    if (endpoint === 'check-update') return new Promise(resolve => {finishVersion = resolve;});
    return Promise.resolve(endpoint === 'strings'
      ? {apiEndpoint: 'strings', status: 200, data: {status: 200, data: []}}
      : response) as any;
  });
  jest.mocked(addApiDataInRealm).mockImplementationOnce(() => new Promise(resolve => {finishWrite = resolve;}));
  const task = start({prevPage: 'DownloadUpdate'});
  await settle();
  expect(addApiDataInRealm).toHaveBeenCalledTimes(1);
  finishVersion({status: 200, data: {status: 200, updated_at: 'newer-publication'}});
  await settle();
  finishWrite('successinsert');
  await task.toPromise();
  expect(jest.mocked(onHomeapiSuccess).mock.calls[0][7]).toBeUndefined();
});

test('a failed parallel version check does not fail or retry successful content downloads', async () => {
  jest.mocked(commonApiService).mockImplementation(async (endpoint: any) => {
    if (endpoint === 'check-update') throw new Error('Version check unavailable');
    return endpoint === 'strings'
      ? {apiEndpoint: 'strings', status: 200, data: {status: 200, data: []}}
      : response as any;
  });
  await start({prevPage: 'DownloadUpdate'}).toPromise();
  expect(retryAlert).not.toHaveBeenCalled();
  expect(actions.find(action => action.type === 'failure').payload.errorArr).toEqual([]);
  expect(onHomeapiSuccess).toHaveBeenCalledTimes(1);
});


test('force update includes pending full onboarding requests alongside incremental updates', async () => {
  const fullGames = {...request, apiEndpoint: 'activities'};
  const deltaGames = {...fullGames, postdata: {datetime: 'previous-download'}};
  await start({prevPage: 'ForceUpdate', payload: [deltaGames], queued: [fullGames, fullGames]}).toPromise();
  const gamesCalls = jest.mocked(commonApiService).mock.calls.filter(([endpoint]) => endpoint === 'activities');
  expect(gamesCalls.map(call => call[2])).toEqual([{}]);
  const completion = actions.find(action => action.type === 'failure').payload;
  expect(completion.errorArr).toEqual([]);
  expect(completion.attempted).toContainEqual(fullGames);
});

test('a failed post-import refresh continues with cached content and queues the request without a retry dialog', async () => {
  jest.mocked(addApiDataInRealm).mockResolvedValue('');
  await start().toPromise();
  expect(retryAlert).not.toHaveBeenCalled();
  expect(actions.find(action => action.type === 'failure').payload.errorArr).toEqual([request]);
  expect(onHomeapiSuccess).toHaveBeenCalledTimes(1);
  expect(updateIncrementalSyncDT).toHaveBeenCalledWith([], expect.anything(), undefined, undefined, 'ImportScreen');
});

test('post-import refresh uses the shared HTTP timeout and accepts a response taking longer than one minute', async () => {
  jest.useFakeTimers();
  try {
    let finish!: (value: any) => void;
    jest.mocked(commonApiService).mockReturnValueOnce(new Promise(resolve => {finish = resolve;}));
    const task = start();
    await settle();
    expect(onHomeapiSuccess).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(30000);
    expect(task.isRunning()).toBe(true);
    expect(onHomeapiSuccess).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(31000);
    expect(task.isRunning()).toBe(true);
    expect(onHomeapiSuccess).not.toHaveBeenCalled();
    finish(response);
    await task.toPromise();
    expect(addApiDataInRealm).toHaveBeenCalledTimes(1);
    expect(onHomeapiSuccess).toHaveBeenCalledTimes(1);
    expect(actions.find(action => action.type === 'failure').payload.errorArr).toEqual([]);
    expect(updateIncrementalSyncDT).toHaveBeenCalledWith([response], expect.anything(), undefined, undefined, 'ImportScreen');
  } finally {jest.useRealTimers();}
});


test('full refresh keeps responses staged until all downloads and the replacement transaction finish', async () => {
 const games = {...request, apiEndpoint: 'activities'};
 const gameResponse = {...response, apiEndpoint: 'activities'};
 let finishGame!: (value: any) => void, finishCommit!: (value: string) => void;
 jest.mocked(commonApiService).mockImplementation(async endpoint => endpoint === 'activities'
  ? new Promise(resolve => {finishGame = resolve;}) : response as any);
 jest.mocked(replaceApiDataInRealm).mockReturnValue(new Promise(resolve => {finishCommit = resolve;}));
 const task = start({payload: [request, games], replaceContent: true});
 await settle();
 expect(addApiDataInRealm).not.toHaveBeenCalled();
 expect(replaceApiDataInRealm).not.toHaveBeenCalled();
 expect(actions.find(action => action.type === 'failure').payload.errorArr).toEqual([
  {...request, replaceContent: true}, {...games, replaceContent: true},
 ]);
 expect(updateIncrementalSyncDT).not.toHaveBeenCalled();
 finishGame(gameResponse); await settle();
 expect(replaceApiDataInRealm).toHaveBeenCalledWith([response, gameResponse]);
 expect(onHomeapiSuccess).not.toHaveBeenCalled();
 finishCommit('successinsert'); await task.toPromise();
 expect(onHomeapiSuccess).toHaveBeenCalled();
 expect(actions.filter(action => action.type === 'failure').at(-1).payload.errorArr).toEqual([]);
});

test('interrupted full refresh requeues all staged content and never advances its cursors', async () => {
 const games = {...request, apiEndpoint: 'activities'};
 jest.mocked(commonApiService).mockImplementation(async endpoint => endpoint === 'activities'
  ? {...response, apiEndpoint: 'activities', status: 503} as any : response as any);
 await start({payload: [request, games], replaceContent: true}).toPromise();
 expect(addApiDataInRealm).not.toHaveBeenCalled();
 expect(replaceApiDataInRealm).not.toHaveBeenCalled();
 const failed = actions.filter(action => action.type === 'failure').at(-1).payload.errorArr;
 expect(failed).toEqual(expect.arrayContaining([
  {...request, replaceContent: true}, {...games, replaceContent: true},
 ]));
 expect(actions.find(action => action.type === 'success').payload).toEqual([]);
 expect(jest.mocked(updateIncrementalSyncDT).mock.calls[0][0]).toEqual([]);
});

test('a later Home retry preserves the atomic replacement intent', async () => {
 jest.mocked(commonApiService).mockImplementation(async endpoint => ({...response, apiEndpoint: endpoint}) as any);
 await start({payload: [{...request, replaceContent: true}], prevPage: 'Home'}).toPromise();
 expect(addApiDataInRealm).not.toHaveBeenCalled();
 expect(replaceApiDataInRealm).toHaveBeenCalledWith([response]);
});

test('invalid replacement data remains pending without acknowledging a successful refresh', async () => {
 jest.mocked(replaceApiDataInRealm).mockResolvedValue('');
 await start({replaceContent: true}).toPromise();
 expect(actions.find(action => action.type === 'success').payload).toEqual([]);
 expect(actions.filter(action => action.type === 'failure').at(-1).payload.errorArr).toEqual([{...request, replaceContent: true}]);
 expect(jest.mocked(updateIncrementalSyncDT).mock.calls[0][0]).toEqual([]);
});


test('retrying a failed replacement download commits the complete staged catalogue once', async () => {
 const games = {...request, apiEndpoint: 'activities'};
 let gameCalls = 0;
 jest.mocked(commonApiService).mockImplementation(async endpoint => ({...response, apiEndpoint: endpoint,
  status: endpoint === 'activities' && gameCalls++ === 0 ? 503 : 200}) as any);
 jest.mocked(retryAlert).mockResolvedValue(undefined);
 await start({payload: [request, games], replaceContent: true, prevPage: 'CountryLangChange'}).toPromise();
 expect(replaceApiDataInRealm).toHaveBeenCalledTimes(1);
 expect(replaceApiDataInRealm).toHaveBeenCalledWith([response, {...response, apiEndpoint: 'activities'}]);
 expect(actions.filter(action => action.type === 'failure').at(-1).payload.errorArr).toEqual([]);
 expect(addApiDataInRealm).not.toHaveBeenCalled();
});


test.each([true, false])('a failed same-language app-version refresh preserves downloaded content (online: %s)', async connected => {
  jest.mocked(commonApiService).mockResolvedValue({...response, status: 503} as any);
  await start({prevPage: 'AppVersionUpdate', replaceContent: true, netInfoIsConnected: connected}).toPromise();
  expect(installBundledCatalogue).not.toHaveBeenCalled();
  expect(replaceApiDataInRealm).not.toHaveBeenCalled();
  expect(actions.filter(action => action.type === 'failure').at(-1).payload.errorArr)
    .toContainEqual({...request, replaceContent: true});
  expect(onHomeapiSuccess).toHaveBeenCalledTimes(1);
});


test.each([204, 200])('full Ukrainian-style downloads accept empty FAQs and unchanged translations (HTTP %s)', async status => {
  const faq = {...request, apiEndpoint: 'faqs'};
  const unchanged = (apiEndpoint: string) => status === 204
    ? {apiEndpoint, status: 204}
    : {apiEndpoint, status: 200, data: {status: 204}};
  jest.mocked(commonApiService).mockImplementation(async endpoint => endpoint === 'articles'
    ? response as any : unchanged(endpoint) as any);
  await start({payload: [request, faq, {...request, apiEndpoint: 'strings', saveinDB: false}],
    replaceContent: true, prevPage: 'DownloadAllData'}).toPromise();
  expect(retryAlert).not.toHaveBeenCalled();
  expect(replaceApiDataInRealm).toHaveBeenCalledWith([
    response, expect.objectContaining({apiEndpoint: 'faqs', status: 200, data: expect.objectContaining({status: 200, data: []})}),
  ]);
  expect(actions.filter(action => action.type === 'failure').at(-1).payload.errorArr).toEqual([]);
  expect(onHomeapiSuccess).toHaveBeenCalledTimes(1);
});

test.each([204, 200])('a full 204 uses selected-language bundled content without retry or queued work (HTTP %s)', async status => {
  const bundled = {...response, data: {status: 200, data: [{id: 331, title: 'Bundled article'}]}};
  jest.mocked(getBundledContentResponse).mockReturnValue(bundled);
  jest.mocked(commonApiService).mockResolvedValue({apiEndpoint: 'articles', status, data: {status: 204}} as any);
  await start({replaceContent: true, prevPage: 'DownloadAllData'}).toPromise();
  expect(getBundledContentResponse).toHaveBeenCalledWith('al-sq', 'articles');
  expect(replaceApiDataInRealm).toHaveBeenCalledWith([bundled]);
  expect(retryAlert).not.toHaveBeenCalled();
  expect(actions.filter(action => action.type === 'failure').at(-1).payload.errorArr).toEqual([]);
  expect(onHomeapiSuccess).toHaveBeenCalledTimes(1);
});

test('a full 204 for an endpoint without a bundle keeps its saved table without retrying', async () => {
  jest.mocked(getBundledContentResponse).mockReturnValue(undefined);
  jest.mocked(commonApiService).mockResolvedValue({apiEndpoint: 'articles', status: 204} as any);
  await start({replaceContent: true, prevPage: 'DownloadAllData'}).toPromise();
  expect(replaceApiDataInRealm).toHaveBeenCalledWith([]);
  expect(retryAlert).not.toHaveBeenCalled();
  expect(actions.filter(action => action.type === 'failure').at(-1).payload.errorArr).toEqual([]);
});


test.each([
  ['Home', true], ['Home', false], ['ForceUpdate', true], ['ForceUpdate', false],
])('%s defers old archive work and retires it only after a successful full replacement (%s)', async (prevPage, succeeds) => {
  const full = ['articles', 'activities', 'faqs', 'video-articles'].map(apiEndpoint => ({...request, apiEndpoint, replaceContent: true}));
  const archive = {...request, apiEndpoint: 'archive', postdata: {datetime: 'old'}};
  jest.mocked(commonApiService).mockImplementation(async endpoint => ({...response, apiEndpoint: endpoint,
    status: !succeeds && endpoint === 'activities' ? 503 : 200}) as any);
  await start({prevPage, payload: [...full, archive], queued: [...full, archive]}).toPromise();
  expect(jest.mocked(commonApiService).mock.calls.some(([endpoint]) => endpoint === 'archive')).toBe(false);
  expect(addApiDataInRealm).not.toHaveBeenCalled();
  expect(actions.some(action => action.type === 'failure' && action.payload.attempted?.includes(archive))).toBe(succeeds);
  expect(replaceApiDataInRealm).toHaveBeenCalledTimes(succeeds ? 1 : 0);
});


test('204 fallback reads only the selected language bundle and supports empty FAQs', () => {
  const {getBundledContentResponse: readBundle} = jest.requireActual('../../services/bundledCatalogue');
  expect(readBundle('al-sq', 'articles').data.data).toEqual([{id: 331}]);
  expect(readBundle('al-sq', 'faqs').data.data).toEqual([{id: 17}]);
  expect(readBundle('uk', 'faqs').data.data).toEqual([]);
  expect(readBundle('without-faqs', 'faqs').data.data).toEqual([]);
  expect(readBundle('al-sq', 'unknown-api')).toBeUndefined();
});


test('Home merges eager taxonomy twins into the outstanding replacement transaction', async () => {
  const taxonomy = {...request, apiEndpoint:'taxonomies'};
  const vaccine = {...request, apiEndpoint:'vaccinations', replaceContent:true};
  const fullTaxonomy = {...taxonomy, replaceContent:true};
  jest.mocked(commonApiService).mockImplementation(async endpoint => endpoint === 'vaccinations'
    ? {apiEndpoint:endpoint,status:503} as any : {...response,apiEndpoint:endpoint} as any);
  await start({prevPage:'Home',payload:[fullTaxonomy,vaccine,taxonomy],queued:[taxonomy,fullTaxonomy,vaccine]}).toPromise();
  expect(jest.mocked(commonApiService).mock.calls.filter(([endpoint])=>endpoint==='taxonomies')).toHaveLength(1);
  expect(addApiDataInRealm).not.toHaveBeenCalled();
  expect(replaceApiDataInRealm).not.toHaveBeenCalled();
});

test('a first Download all supersedes an earlier queued archive only after the covering transaction commits', async () => {
  const full = ['articles','activities','faqs','video-articles'].map(apiEndpoint=>({...request,apiEndpoint}));
  const archive = {...request,apiEndpoint:'archive',postdata:{datetime:'old'}};
  jest.mocked(commonApiService).mockImplementation(async endpoint=>({...response,apiEndpoint:endpoint} as any));
  await start({prevPage:'DownloadAllData',payload:full,queued:[archive],replaceContent:true}).toPromise();
  expect(jest.mocked(commonApiService).mock.calls.some(([endpoint])=>endpoint==='archive')).toBe(false);
  expect(actions.some(action=>action.type==='failure'&&action.payload.attempted?.some((item:any)=>item.apiEndpoint==='archive'))).toBe(true);
});

test('deferred archive work survives a failed Home replacement in its durable intent', async () => {
  const full = ['articles','activities','faqs','video-articles'].map(apiEndpoint=>({...request,apiEndpoint,replaceContent:true}));
  const archive = {...request,apiEndpoint:'archive',postdata:{datetime:'old'}};
  jest.mocked(commonApiService).mockResolvedValue({...response,status:503} as any);
  await start({prevPage:'Home',payload:full,queued:[...full,archive]}).toPromise();
  expect(saveContentReplacement).toHaveBeenCalledWith(expect.objectContaining({requests:expect.arrayContaining([archive])}));
  expect(actions.filter(action=>action.type==='failure').at(-1).payload.errorArr).toContainEqual(archive);
});

test('Download update resumes a saved replacement and commits its completion identity with the content', async () => {
  jest.mocked(commonApiService).mockImplementation(async endpoint => ({...response, apiEndpoint: endpoint} as any));
  const full = {...request,replaceContent:true};
  jest.mocked(readContentReplacement).mockResolvedValueOnce({target:{countryId:6,languageCode:'al-sq',locale:'ALsq'},requests:[full],operationId:'saved-operation'});
  jest.mocked(saveContentReplacement).mockImplementationOnce(async intent=>({...intent,operationId:'saved-operation'}));
  await start({prevPage:'DownloadUpdate',payload:[request]}).toPromise();
  expect(addApiDataInRealm).not.toHaveBeenCalled();
  expect(replaceApiDataInRealm).toHaveBeenCalledWith([response],{countryId:6,languageCode:'al-sq',operationId:'saved-operation'});
});

test('successful country changes reset all old cursors before new response timestamps are applied', async () => {
  jest.mocked(commonApiService).mockResolvedValue({apiEndpoint:'articles',status:204} as any);
  await start({prevPage:'CountryLangChange',replaceContent:true}).toPromise();
  expect(resetContentCursors).toHaveBeenCalledTimes(1);
  expect(jest.mocked(resetContentCursors).mock.invocationCallOrder[0]).toBeLessThan(jest.mocked(updateIncrementalSyncDT).mock.invocationCallOrder[0]);
});


test('a failed retry keeps an already matching catalogue rather than reinstalling its starter bundle', async () => {
  jest.mocked(canUseSelectedCatalogue).mockResolvedValueOnce(true);
  jest.mocked(commonApiService).mockResolvedValue({...response,status:503} as any);
  await start({prevPage:'CountryLangChange',replaceContent:true}).toPromise();
  expect(installBundledCatalogue).not.toHaveBeenCalled();
  expect(actions.filter(action=>action.type==='failure').at(-1).payload.errorArr).toContainEqual({...request,replaceContent:true});
});

 test.each(['200',200])('replacement includes every accepted endpoint when body status is %s',async status=>{
  jest.mocked(commonApiService).mockImplementation(async(apiEndpoint)=>({...response,apiEndpoint,data:{...response.data,status}} as any));
  await start({prevPage:'CountryLangChange',replaceContent:true}).toPromise();
  expect(retryAlert).not.toHaveBeenCalled();
  expect(jest.mocked(replaceApiDataInRealm).mock.calls[0][0]).toHaveLength(1);
  expect(jest.mocked(replaceApiDataInRealm).mock.calls[0][0][0].data.status).toBe(200);
 });
 test('replacement completion waits until handlers refresh Redux and apply timestamps',async()=>{
  const {finishContentReplacement}=require('../../services/contentReplacement');
  const events:string[]=[];
  jest.mocked(onHomeapiSuccess).mockImplementationOnce(async()=>{events.push('refresh');});
  finishContentReplacement.mockImplementationOnce(async()=>{events.push('persist-and-clear');});
  await start({prevPage:'CountryLangChange',replaceContent:true}).toPromise();
  expect(events).toEqual(['refresh','persist-and-clear']);
 });

test.each([false, true])('an explicit wrong language cannot enter incremental or replacement content (replacement: %s)', async replaceContent => {
  jest.mocked(commonApiService).mockResolvedValue({apiEndpoint:'vaccinations', status:200,
    data:{status:200, langcode:'ro-ro', data:[{id:1}]}} as any);
  const payload = [{...request, apiEndpoint:'vaccinations', replaceContent}];
  await start({payload, prevPage:'PeriodicSync', navigation:{reset:jest.fn()}}).toPromise();
  expect(retryAlert).toHaveBeenCalledTimes(1);
  expect(addApiDataInRealm).not.toHaveBeenCalled();
  expect(replaceApiDataInRealm).not.toHaveBeenCalled();
  expect(actions.find(action=>action.type==='success').payload).toEqual([]);
});
test.each(['al-sq', undefined])('matching or omitted language metadata retains the normal save flow (%s)', async langcode => {
  jest.mocked(commonApiService).mockResolvedValue({...response,data:{...response.data,langcode}} as any);
  await start().toPromise();
  expect(addApiDataInRealm).toHaveBeenCalledTimes(1);
  expect(actions.find(action=>action.type==='failure').payload.errorArr).toEqual([]);
});
test('global country responses are not restricted to the selected content language', async () => {
  jest.mocked(commonApiService).mockResolvedValue({...response,apiEndpoint:'country-groups',data:{...response.data,langcode:'en'}} as any);
  await start({payload:[{...request,apiEndpoint:'country-groups'}]}).toPromise();
  expect(addApiDataInRealm).toHaveBeenCalledTimes(1);
});
test.each([204, 200])('204 remains accepted despite irrelevant language metadata (HTTP %s)', async status => {
  jest.mocked(commonApiService).mockResolvedValue({apiEndpoint:'articles',status,data:{status:204,langcode:'other'}} as any);
  await start({prevPage:'PeriodicSync'}).toPromise();
  expect(retryAlert).not.toHaveBeenCalled();
  expect(actions.find(action=>action.type==='failure').payload.errorArr).toEqual([]);
});
