/**
 * @jest-environment node
 * @jest-environment-options {"customExportConditions": ["node", "node-addons"]}
 */
import reducer, {receiveAPIFailure} from '../../redux/sagaMiddleware/sagaSlice';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {saveContentReplacement, readContentReplacement, clearContentReplacement} from '../../services/contentReplacement';
jest.mock('../../instances', () => ({backupFlavor: 'bebbo', appConfig: {apiConfig: {surveys: 'surveys'}}}));
let mockSavedReplacement: string | null = null;
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => mockSavedReplacement),
  setItem: jest.fn(async (_key: string, value: string) => {mockSavedReplacement = value;}),
  removeItem: jest.fn(async () => {mockSavedReplacement = null;}),
}));
jest.mock('../../assets/translations/appOfflineData/getDataToStore', () => ({getAllDataOnRetryToStore: jest.fn()}));
jest.mock('../../services/bundledCatalogue', () => ({installBundledCatalogue: jest.fn()}));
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
    expect(await readContentReplacement()).toEqual(intent(141));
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
    expect(await readContentReplacement()).toEqual(intent(141));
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
