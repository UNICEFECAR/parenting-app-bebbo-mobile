import React from 'react';
import {Alert} from 'react-native';
import TestRenderer, {act} from 'react-test-renderer';
import LoadingScreen from '../../screens/LoadingScreen';
import {dataRealmCommon} from '../../database/dbquery/dataRealmCommon';
import {apiJsonDataGet} from '../../services/childCRUD';
import {setDownloadedBufferAgeBracket} from '../../redux/reducers/childSlice';
import {applyLanguageDirection} from '../../localization/layoutDirection';
import i18next from 'i18next';

const mockDispatch = jest.fn();
const mockEmpty: any[] = [];
let mockAllDownloaded = true;
let mockConnected: boolean | null = true;
let mockLowBandwidth = false;
let mockCountries: any[] = mockEmpty;
const mockArticle = {apiEndpoint: 'articles', method: 'get', saveinDB: true,
  postdata: {childGender: 'all', childAge: 'all', parentGender: 'all', category: 'all'}};
jest.mock('../../../App', () => ({useAppDispatch: () => mockDispatch, useAppSelector: (selector: any) => selector({})}));
jest.mock('../../services/selectors', () => ({
  selectActiveChild: () => ({}), selectAllCountries: () => mockCountries,
  selectAllDataDownloadFlag: () => mockAllDownloaded, selectBufferAgeBracket: () => mockEmpty,
  selectChildAge: () => mockEmpty, selectChildList: () => mockEmpty,
  selectLanguageCode: () => 'en', selectLowBandwidth: () => mockLowBandwidth, selectSponsors: () => mockEmpty,
}));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (callback: any) => require('react').useEffect(callback, [callback]),
}));
jest.mock('../../customHooks/useLoadingNavigation', () => ({useLoadingNavigation: (navigation: any) => navigation}));
jest.mock('../../customHooks/useNetInfoHook', () => () => ({isConnected: mockConnected}));
jest.mock('../../services/childCRUD', () => ({apiJsonDataGet: jest.fn(() => [mockArticle]), getAge: jest.fn(async () => [])}));
jest.mock('../../services/Utils', () => ({getLanguageCode: () => 'en'}));
jest.mock('../../instances', () => ({appConfig: {apiConfig: {articles: 'articles', activities: 'activities'}}}));
jest.mock('../../database/dbquery/dataRealmCommon', () => ({dataRealmCommon: {deleteOneByOne: jest.fn()}}));
jest.mock('../../redux/reducers/childSlice', () => ({setDownloadedBufferAgeBracket: jest.fn()}));
jest.mock('../../redux/reducers/localizationSlice', () => ({onLocalizationSelect: jest.fn(), setSponsorStore: jest.fn()}));
jest.mock('../../redux/sagaMiddleware/sagaSlice', () => ({receiveAPIFailure: () => ({type: 'failure'})}));
jest.mock('../../redux/sagaMiddleware/sagaActions', () => jest.requireActual('../../redux/sagaMiddleware/sagaActions'));
jest.mock('i18next', () => ({__esModule: true, default: {changeLanguage: jest.fn(async () => {}), t: (key: string) => key}}));
jest.mock('../../components/FocusAwareStatusBar', () => () => null);
jest.mock('../../components/LoadingScreenComponent', () => () => null);
jest.mock('@sayem314/react-native-keep-awake', () => () => null);
jest.mock('../../localization/layoutDirection', () => ({applyLanguageDirection: jest.fn()}));

let view: TestRenderer.ReactTestRenderer;
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockAllDownloaded = true;
  mockConnected = true;
  mockLowBandwidth = false;
  mockCountries = mockEmpty;
  jest.mocked(applyLanguageDirection).mockResolvedValue(false);
});
afterEach(() => act(() => view?.unmount()));

test.each(['CountryLangChange', 'DownloadUpdate', 'ForceUpdate', 'DownloadAllData', 'PeriodicSync'])(
  '%s sends one full article request without altering incoming route params', async prevPage => {
    const other = {apiEndpoint: 'activities', method: 'get', saveinDB: true, postdata: {datetime: 'existing-cursor'}};
    const original = {apiEndpoint: 'articles', method: 'get', saveinDB: true, postdata: {}};
    const requests = prevPage === 'PeriodicSync' ? [other] : [original, other];
    Object.freeze(requests);
    const navigation = {getState: () => ({routes: []})};
    await act(async () => {
      view = TestRenderer.create(<LoadingScreen navigation={navigation as any} route={{params: {apiJsonData: requests, prevPage}}} />);
    });
    const downloads = mockDispatch.mock.calls.map(([action]) => action).filter(action => action?.type === 'api/FETCH_API');
    expect(downloads).toHaveLength(1);
    expect(dataRealmCommon.deleteOneByOne).not.toHaveBeenCalled();
    expect(apiJsonDataGet).toHaveBeenCalledTimes(1);
    expect(apiJsonDataGet).toHaveBeenCalledWith('all');
    expect(downloads[0].payload).toEqual([other, mockArticle]);
    expect(downloads[0].oldErrorObj).toBe(downloads[0].payload);
    expect(requests).toEqual(prevPage === 'PeriodicSync' ? [other] : [original, other]);
  },
);

const downloads = () => mockDispatch.mock.calls.map(([action]) => action)
  .filter(action => action?.type === 'api/FETCH_API');
const navigation = {getState: () => ({routes: [{name: 'Home'}, {name: 'Settings'}, {name: 'LoadingScreen'}]})};
const requests = [{apiEndpoint: 'activities', method: 'get', saveinDB: true, postdata: {}}];
const params = {apiJsonData: requests, prevPage: 'Home'};

// Replacement is only valid for a full catalogue, never a delta or child-specific batch.
test.each([
  ['AppVersionUpdate', true, true], ['AppVersionUpdate', false, true],
  ['CountryLangChange', true, true], ['CountryLangChange', false, true],
  ['DownloadAllData', false, true], ['DownloadAllData', true, false],
  ['DownloadUpdate', false, false], ['ForceUpdate', false, false],
  ['PeriodicSync', false, false], ['Home', false, false],
  ['ChildSetup', false, false], ['AddEditChild', false, false],
  ['ImportScreen', false, false], ['Terms', false, false],
  ['CountryLanguageSelection', false, false], ['', false, false],
])('%s with allDownloaded=%s selects replacement=%s', async (prevPage, allDownloaded, replacement) => {
  mockAllDownloaded = allDownloaded as boolean;
  await act(async () => {
    view = TestRenderer.create(<LoadingScreen navigation={navigation as any}
      route={{params: {...params, prevPage}}} />);
  });
  expect(downloads()).toHaveLength(1);
  expect(downloads()[0].replaceContent).toBe(replacement);
  expect(dataRealmCommon.deleteOneByOne).not.toHaveBeenCalled();
  if (['ChildSetup', 'AddEditChild', 'Home', 'Terms', 'CountryLanguageSelection', ''].includes(prevPage as string)) {
    expect(downloads()[0].payload).toBe(requests);
  }
  if (prevPage === 'ImportScreen') {
    expect(downloads()[0].payload).toEqual([mockArticle]);
    expect(setDownloadedBufferAgeBracket).toHaveBeenCalledWith([]);
  }
});

test('returning from DetailsScreen preserves the existing non-replacement behavior', async () => {
  mockAllDownloaded = false;
  await act(async () => {
    view = TestRenderer.create(<LoadingScreen navigation={{getState: () => ({routes: [
      {name: 'Home'}, {name: 'DetailsScreen'}, {name: 'LoadingScreen'},
    ]})} as any} route={{params: {...params, prevPage: 'DownloadAllData'}}} />);
  });
  expect(downloads()).toHaveLength(1);
  expect(downloads()[0].replaceContent).toBe(false);
});

test.each([[true, false, true], [true, true, false], [false, false, false]])(
  'connectivity=%s and low bandwidth=%s pass image download=%s', async (connected, lowBandwidth, images) => {
    mockConnected = connected;
    mockLowBandwidth = lowBandwidth;
    await act(async () => {
      view = TestRenderer.create(<LoadingScreen navigation={navigation as any} route={{params: {
        ...params, forceupdatetime: 123, downloadMonthlyData: true,
      }}} />);
    });
    expect(downloads()).toHaveLength(1);
    expect(downloads()[0]).toMatchObject({netInfoIsConnected: connected, enableImageDownload: images,
      forceupdatetime: 123, downloadMonthlyData: true});
  },
);

test('waits for known connectivity, reads the latest inputs, and does not restart on progress or network changes', async () => {
  mockConnected = null;
  await act(async () => {view = TestRenderer.create(<LoadingScreen navigation={navigation as any} route={{params}} />);});
  expect(downloads()).toHaveLength(0);
  mockConnected = true;
  mockLowBandwidth = true;
  await act(async () => {view.update(<LoadingScreen navigation={navigation as any} route={{params}} />);});
  expect(downloads()).toHaveLength(1);
  expect(downloads()[0].enableImageDownload).toBe(false);
  await act(async () => {view.update(<LoadingScreen navigation={navigation as any} route={{params}} />);});
  mockConnected = false;
  await act(async () => {view.update(<LoadingScreen navigation={navigation as any} route={{params}} />);});
  mockConnected = true;
  await act(async () => {view.update(<LoadingScreen navigation={navigation as any} route={{params}} />);});
  expect(downloads()).toHaveLength(1);
});

test.each([false, true])('first launch waits for localization and honors direction restart=%s', async restart => {
  mockCountries = [{CountryID: 1, languages: [{locale: 'en', languageCode: 'en'}]}];
  let finishLanguage!: () => void;
  jest.mocked(i18next.changeLanguage).mockImplementationOnce(() => new Promise(resolve => {
    finishLanguage = () => resolve((() => '') as any);
  }));
  jest.mocked(applyLanguageDirection).mockResolvedValue(restart);
  await act(async () => {
    view = TestRenderer.create(<LoadingScreen navigation={navigation as any}
      route={{params: {...params, prevPage: 'CountryLanguageSelection', isFirst: true}}} />);
  });
  expect(downloads()).toHaveLength(0);
  await act(async () => finishLanguage());
  expect(applyLanguageDirection).toHaveBeenCalledWith(mockCountries[0].languages[0], {
    screen: 'LoadingScreen', params: {...params, prevPage: 'CountryLanguageSelection', isFirst: false},
  });
  expect(downloads()).toHaveLength(restart ? 0 : 1);
});


test.each([true, false])('invalid content request fields exit safely without dispatch while connected=%s', async connected => {
  mockConnected = connected;
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  const invalid = [
    {...mockArticle, apiEndpoint: 'unknown-content'},
    {...mockArticle, method: 'delete'},
    {...mockArticle, method: 'not-a-method'},
    {...mockArticle, apiEndpoint: 'unknown-content', method: 'post'},
    {...mockArticle, postdata: []},
    {...mockArticle, saveinDB: 'true'},
  ];
  try {
    for (const request of invalid) {
      mockDispatch.mockClear(); alert.mockClear();
      const reset = jest.fn();
      await act(async () => {
        view = TestRenderer.create(<LoadingScreen navigation={{getState: () => ({routes: []}), reset} as any}
          route={{params: {prevPage: 'Home', apiJsonData: [request]}}} />);
      });
      expect(downloads()).toHaveLength(0);
      expect(alert).toHaveBeenCalledTimes(1);
      act(() => alert.mock.calls[0][2]![0].onPress!());
      expect(reset).toHaveBeenCalledWith({index: 0, routes: [{name: 'Localization'}]});
      act(() => view.unmount());
    }
  } finally {alert.mockRestore(); log.mockRestore();}
});
