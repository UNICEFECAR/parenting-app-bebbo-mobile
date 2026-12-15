import {seedStartupCountries} from '../../services/startupCountries';
import {onCountryApiSuccess} from '../../services/commonApiService';
import getAllDataToStore from '@assets/translations/appOfflineData/getDataToStore';
import {setCountriesStore} from '../../redux/reducers/localizationSlice';

jest.mock('@assets/translations/appOfflineData/getDataToStore', () => ({__esModule: true, default: jest.fn(), getAllDataOnRetryToStore: jest.fn()}));
jest.mock('@react-native-async-storage/async-storage', () => ({}));
jest.mock('@d11/react-native-fast-image', () => ({}));
jest.mock('../../../App', () => ({store: {getState: jest.fn()}}));
jest.mock('../../instances', () => ({appConfig: {apiConfig: {countryGroups: 'country_groups'}}}));
jest.mock('../../database/dbquery/dataRealmCommon', () => ({dataRealmCommon: {}}));
jest.mock('../../database/dbquery/userRealmCommon', () => ({userRealmCommon: {}}));
jest.mock('../../services/axiosService', () => ({}));
jest.mock('../../services/LocalNotifications', () => ({}));
jest.mock('../../services/childCRUD', () => ({}));
jest.mock('../../redux/reducers/articlesSlice', () => ({}));
jest.mock('../../redux/reducers/childSlice', () => ({}));
jest.mock('../../redux/reducers/notificationSlice', () => ({}));
jest.mock('../../redux/reducers/utilsSlice', () => ({setuserIsFirstTime: (payload: any) => ({type: 'firstTime', payload})}));
jest.mock('../../redux/reducers/localizationSlice', () => ({setCountriesStore: (payload: any) => ({type: 'countries', payload})}));
const countries = [{CountryID: 42, languages: [{languageCode: 'en'}]}];
const successful = {apiEndpoint: 'country_groups', status: 200, data: {status: 200, data: countries}};
let dispatch: jest.Mock;
beforeEach(() => {jest.clearAllMocks(); dispatch = jest.fn();});

test.each([[], [{apiEndpoint: 'taxonomies', status: 200}], [{...successful, data: {status: 503}}]].map(responses => ({responses})))(
  'startup without a country response still loads cached or bundled countries (%j)', async ({responses}) => {
    await onCountryApiSuccess(responses, dispatch, null, 'en', '');
    expect(getAllDataToStore).toHaveBeenCalledWith('en', dispatch, '');
    expect(dispatch).not.toHaveBeenCalledWith(setCountriesStore(countries));
  },
);

test('a country response is found regardless of response ordering', async () => {
  await onCountryApiSuccess([{apiEndpoint: 'taxonomies', status: 200}, successful], dispatch, null, 'en', '');
  expect(dispatch).toHaveBeenCalledWith(setCountriesStore(countries));
  expect(getAllDataToStore).toHaveBeenCalledWith('en', dispatch, '');
});

describe('Bundled startup country seeding', () => {
  test.each(['', '[]', 'null', '{}', '{truncated'])(
    'first launch or invalid cache (%s) has countries synchronously before any network result', cached => {
      const seedDispatch = jest.fn();
      seedStartupCountries(cached, {en: countries}, 'en', seedDispatch);
      expect(seedDispatch).toHaveBeenCalledTimes(1);
      expect(seedDispatch).toHaveBeenCalledWith(setCountriesStore(countries));
    },
  );

  test('a returning user retains the downloaded catalogue and country/language selection', () => {
    const seedDispatch = jest.fn();
    const downloaded = [{CountryID: 70, languages: [{languageCode: 'fr'}]}];
    seedStartupCountries(JSON.stringify(downloaded), {en: countries}, 'en', seedDispatch);
    expect(seedDispatch).not.toHaveBeenCalled();
  });

  test('uses the instance default language, with a fallback when its bundle key differs', () => {
    const seedDispatch = jest.fn();
    const translated = [{CountryID: 55, languages: [{languageCode: 'sq'}]}];
    seedStartupCountries('', {en: countries, sq: translated}, 'sq', seedDispatch);
    expect(seedDispatch).toHaveBeenLastCalledWith(setCountriesStore(translated));
    seedStartupCountries('', {sq: translated}, 'en', seedDispatch);
    expect(seedDispatch).toHaveBeenLastCalledWith(setCountriesStore(translated));
  });
});
