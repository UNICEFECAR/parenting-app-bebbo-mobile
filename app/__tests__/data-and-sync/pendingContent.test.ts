/**
 * @jest-environment node
 * @jest-environment-options {"customExportConditions": ["node", "node-addons"]}
 */
import reducer, {receiveAPIFailure} from '../../redux/sagaMiddleware/sagaSlice';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {saveContentReplacement, readContentReplacement, clearContentReplacement, canUseSelectedCatalogue, recoverContentReplacement, configureContentPersistence, finishContentReplacement} from '../../services/contentReplacement';
jest.mock('i18next', () => ({__esModule: true, default: {changeLanguage: jest.fn(async () => {})}}));
jest.mock('../../instances', () => ({backupFlavor: 'bebbo', appConfig: {apiConfig: {surveys: 'surveys'}}}));
let mockSavedReplacement: string | null = null;
let mockInstalledCatalogue: any = null;
jest.mock('../../database/dbquery/dataRealmCommon', () => ({dataRealmCommon: {openRealm: jest.fn(async () => ({objects: () => ({filtered: () => mockInstalledCatalogue ? [{key: "__content_catalogue_v1", value: JSON.stringify(mockInstalledCatalogue)}] : []})}))}}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => mockSavedReplacement),
  setItem: jest.fn(async (_key: string, value: string) => {mockSavedReplacement = value;}),
  removeItem: jest.fn(async () => {mockSavedReplacement = null;}),
}));
jest.mock('../../assets/translations/appOfflineData/getDataToStore', () => ({getAllDataOnRetryToStore: jest.fn()}));
jest.mock('../../services/bundledCatalogue', () => ({installBundledCatalogue: jest.fn()}));
beforeEach(() => configureContentPersistence(async () => undefined));
const request = (apiEndpoint: string, postdata = {}) => ({apiEndpoint, postdata, method: 'get', saveinDB: true});
const apply = (state: any, errorArr: any[], attempted: any[] = [], fromPage = 'Terms') =>
  reducer(state, receiveAPIFailure({errorArr, attempted, fromPage}));

test('offline onboarding screens merge and deduplicate pending content including strings', () => {
  const taxonomy = request('taxonomies');
  let state = apply(undefined, [taxonomy, request('strings')]);
  state = apply(state, [taxonomy, request('activities'), request('milestones')]);
  state = apply(state, [request('articles')], [], 'ChildSetup');
  expect(state.errorObj.map((item: any) => item.apiEndpoint)).toEqual([
    'taxonomies', 'strings', 'activities', 'milestones', 'articles',
  ]);
});

test('partial recovery removes only successful requests and preserves concurrent failures', () => {
  const articles = request('articles'), games = request('activities'), milestones = request('milestones');
  let state = apply(undefined, [articles, games]);
  state = apply(state, [milestones]);
  state = apply(state, [games], [articles, games], 'Home');
  expect(state.errorObj).toEqual([games, milestones]);
  state = apply(state, [], [games, milestones], 'Home');
  expect(state.errorObj).toEqual([]);
});

test('a successful delta download does not erase a pending full download', () => {
  const full = request('activities');
  const delta = request('activities', {datetime: 'today'});
  const state = apply(apply(undefined, [full]), [], [delta], 'PeriodicSync');
  expect(state.errorObj).toEqual([full]);
});

test('successful force updates clear matching requests without clearing unrelated failures', () => {
  const games = request('activities'), article = request('articles', {page: 2});
  const state = apply(apply(undefined, [games, article]), [], [games], 'ForceUpdate');
  expect(state.errorObj).toEqual([article]);
});

test('survey failures stay out of the content recovery queue', () => {
  expect(apply(undefined, [request('surveys')]).errorObj).toEqual([]);
});


test('an ordinary content update cannot clear an unfinished atomic catalogue replacement', () => {
 const staged = {...request('articles'), replaceContent: true};
 const state = apply(apply(undefined, [staged]), [], [request('articles')], 'PeriodicSync');
 expect(state.errorObj).toEqual([staged]);
 expect(apply(state, [], [staged], 'Home').errorObj).toEqual([]);
});

describe('saved replacement country IDs', () => {
  const intent = (countryId: any) => ({
    target: {countryId, languageCode: 'ro-ro', locale: 'ro'},
    requests: [{...request('articles'), replaceContent: true}],
    version: '123', fallbackToBundled: true,
  });
  beforeEach(() => {mockSavedReplacement = null; jest.clearAllMocks();});

  test.each([141, '141', '0141', ' 141 '])('saves and clears a valid ID %j without changing its caller', async countryId => {
    const original = intent(countryId);
    await saveContentReplacement(original);
    expect(JSON.parse(mockSavedReplacement!).target.countryId).toBe(141);
    expect(original.target.countryId).toBe(countryId);
    expect(await readContentReplacement()).toMatchObject(intent(141));
    await clearContentReplacement(original);
    expect(mockSavedReplacement).toBeNull();
  });

  test.each(['bebbo', 'bebboDev', 'babuni', 'foleja', 'bebboPacific', 'merhabaBebek', 'reraiUmntwana', 'wawamor'])(
    'reads existing records with the actual bundled country IDs from %s', async flavour => {
      const {countryData} = require(`../../instances/${flavour}/assets/offlinecontent/countryData`);
      const countries: any[] = Object.values(countryData).flat();
      expect(countries.length).toBeGreaterThan(0);
      for (const country of countries) {
        for (const countryId of [country.CountryID, Number(country.CountryID)]) {
          // Simulate bytes saved before the fix, rather than using the new writer.
          mockSavedReplacement = JSON.stringify(intent(countryId));
          expect(await readContentReplacement()).toEqual(intent(Number(country.CountryID)));
          await clearContentReplacement(intent(countryId));
          expect(mockSavedReplacement).toBeNull();
        }
      }
    },
  );

  test('a different pending country is retained when an older request completes', async () => {
    await saveContentReplacement(intent('141'));
    await clearContentReplacement(intent(6));
    expect(await readContentReplacement()).toMatchObject(intent(141));
    expect(AsyncStorage.removeItem).not.toHaveBeenCalled();
  });

  test.each([null, undefined, true, false, {}, [], '', ' ', 'invalid', '1e2', '-1', 0, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid country ID %j before writing and retains an invalid saved record', async countryId => {
      await expect(saveContentReplacement(intent(countryId))).rejects.toThrow('Invalid pending content replacement');
      expect(AsyncStorage.setItem).not.toHaveBeenCalled();
      mockSavedReplacement = JSON.stringify(intent(countryId));
      await expect(readContentReplacement()).rejects.toThrow('Invalid pending content replacement');
      expect(mockSavedReplacement).not.toBeNull();
      expect(AsyncStorage.removeItem).not.toHaveBeenCalled();
    },
  );
});


describe('committed catalogue recovery', () => {
  const target = {countryId: '141', languageCode: 'ro-ro', locale: 'ro'};
  const intent = {target, requests: [{...request('articles'), replaceContent: true}], fallbackToBundled: true};
  const {installBundledCatalogue} = require('../../services/bundledCatalogue');
  beforeEach(() => {mockSavedReplacement = null; mockInstalledCatalogue = null; jest.clearAllMocks();});
  test('a failed bundle cannot be bypassed by reconfirming its already selected country', async () => {
    mockInstalledCatalogue = {countryId: 6, languageCode: 'al-sq'};
    await saveContentReplacement(intent);
    await expect(canUseSelectedCatalogue(target, {...target, countryId: 141})).resolves.toBe(false);
  });
  test('numeric and string IDs identify the same successfully installed catalogue', async () => {
    mockInstalledCatalogue = {countryId: 141, languageCode: 'ro-ro'};
    await expect(canUseSelectedCatalogue(target, {...target, countryId: 141})).resolves.toBe(true);
  });
  test('existing same-country installations without a marker keep their downloaded content', async () => {
    await expect(canUseSelectedCatalogue(target, {...target, countryId: 141})).resolves.toBe(true);
    await saveContentReplacement(intent);
    await expect(canUseSelectedCatalogue(target, {...target, countryId: 141})).resolves.toBe(false);
  });
  test('recovery does not reinstall a matching bundle over later downloaded records', async () => {
    await saveContentReplacement(intent);
    mockInstalledCatalogue = {countryId: 141, languageCode: 'ro-ro'};
    const dispatch = jest.fn();
    await recoverContentReplacement(dispatch);
    expect(installBundledCatalogue).not.toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({payload: expect.objectContaining({errorArr: intent.requests})}));
  });
  test('process exit after Realm commit does not replay the completed transaction', async () => {
    const saved = await saveContentReplacement(intent);
    mockInstalledCatalogue = {...target, countryId: 141, operationId: saved.operationId};
    const dispatch = jest.fn();
    await recoverContentReplacement(dispatch);
    expect(installBundledCatalogue).not.toHaveBeenCalled();
    expect(await readContentReplacement()).toBeNull();
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({payload: expect.objectContaining({errorArr: [], attempted: intent.requests})}));
  });
  test('an older attempt cannot clear a newer identical request', async () => {
    const old = await saveContentReplacement(intent);
    const newer = await saveContentReplacement(intent);
    expect(old.operationId).not.toBe(newer.operationId);
    await clearContentReplacement(old);
    expect((await readContentReplacement())?.operationId).toBe(newer.operationId);
  });
});

 test('committed country recovery resets old cursors, reloads Redux, then persists before clearing its journal', async () => {
  mockSavedReplacement = null; mockInstalledCatalogue = null;
  const saved = await saveContentReplacement({target:{countryId:141,languageCode:'ro-ro',locale:'ro'},requests:[request('vaccinations')],fallbackToBundled:true});
  mockInstalledCatalogue = {...saved.target, operationId:saved.operationId};
  const dispatch = jest.fn();
  const load = require('../../assets/translations/appOfflineData/getDataToStore').getAllDataOnRetryToStore;
  const flush = jest.fn(async () => {
    expect(await readContentReplacement()).not.toBeNull();
    expect(load).toHaveBeenCalledWith('vaccinations','ro-ro',dispatch,'CountryLangChange',undefined,true);
    expect(dispatch.mock.calls.map(([a])=>a).filter(a=>a.type.endsWith('/setIncrementalSyncDT'))).toHaveLength(7);
  });
  configureContentPersistence(flush);
  await recoverContentReplacement(dispatch);
  expect(flush).toHaveBeenCalledTimes(1);
  expect(await readContentReplacement()).toBeNull();
 });
 test('a failed Redux persistence flush retains recovery information', async () => {
  mockSavedReplacement = null;
  const saved = await saveContentReplacement({target:{countryId:141,languageCode:'ro-ro',locale:'ro'},requests:[request('vaccinations')]});
  configureContentPersistence(async()=>{throw new Error('Storage full');});
  await expect(finishContentReplacement(saved)).rejects.toThrow('Storage full');
  expect((await readContentReplacement())?.operationId).toBe(saved.operationId);
 });
 test('a failed committed catalogue read retains recovery information', async () => {
  mockSavedReplacement = null;
  const saved = await saveContentReplacement({target:{countryId:141,languageCode:'ro-ro',locale:'ro'},requests:[request('vaccinations')]});
  const load = require('../../assets/translations/appOfflineData/getDataToStore').getAllDataOnRetryToStore;
  load.mockRejectedValueOnce(new Error('Realm unavailable'));
  await expect(finishContentReplacement(saved,jest.fn())).rejects.toThrow('Realm unavailable');
  expect((await readContentReplacement())?.operationId).toBe(saved.operationId);
 });

test('ordinary startup without replacement work does not reload content, reset cursors or flush persistence', async () => {
  mockSavedReplacement = null;
  jest.clearAllMocks();
  const dispatch = jest.fn(), flush = jest.fn(async () => undefined);
  configureContentPersistence(flush);
  await recoverContentReplacement(dispatch);
  expect(dispatch).not.toHaveBeenCalled();
  expect(require('../../assets/translations/appOfflineData/getDataToStore').getAllDataOnRetryToStore).not.toHaveBeenCalled();
  expect(flush).not.toHaveBeenCalled();
});

test('committed same-country app-version recovery preserves its existing incremental cursors', async () => {
  mockSavedReplacement = null;
  jest.clearAllMocks();
  const saved = await saveContentReplacement({
    target: {countryId: 141, languageCode: 'ro-ro', locale: 'ro'},
    requests: [request('vaccinations')], fallbackToBundled: false,
  });
  mockInstalledCatalogue = {...saved.target, operationId: saved.operationId};
  const dispatch = jest.fn(), flush = jest.fn(async () => undefined);
  configureContentPersistence(flush);
  await recoverContentReplacement(dispatch);
  expect(dispatch.mock.calls.map(([action]) => action).filter(action => action.type.endsWith('/setIncrementalSyncDT'))).toEqual([]);
  expect(require('../../services/bundledCatalogue').installBundledCatalogue).not.toHaveBeenCalled();
  expect(flush).toHaveBeenCalledTimes(1);
  expect(await readContentReplacement()).toBeNull();
});
