import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import LoadingScreen from '../../screens/LoadingScreen';
import {apiJsonDataGet} from '../../services/childCRUD';

const mockDispatch = jest.fn();
const mockEmpty: any[] = [];
const mockArticle = {apiEndpoint: 'articles', method: 'get', saveinDB: true,
  postdata: {childGender: 'all', childAge: 'all', parentGender: 'all', category: 'all'}};
jest.mock('../../../App', () => ({useAppDispatch: () => mockDispatch, useAppSelector: (selector: any) => selector({})}));
jest.mock('../../services/selectors', () => ({
  selectActiveChild: () => ({}), selectAllCountries: () => mockEmpty,
  selectAllDataDownloadFlag: () => true, selectBufferAgeBracket: () => mockEmpty,
  selectChildAge: () => mockEmpty, selectChildList: () => mockEmpty,
  selectLanguageCode: () => 'en', selectLowBandwidth: () => false, selectSponsors: () => mockEmpty,
}));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (callback: any) => require('react').useEffect(callback, [callback]),
}));
jest.mock('../../customHooks/useLoadingNavigation', () => ({useLoadingNavigation: (navigation: any) => navigation}));
jest.mock('../../customHooks/useNetInfoHook', () => () => ({isConnected: true}));
jest.mock('../../services/childCRUD', () => ({apiJsonDataGet: jest.fn(() => [mockArticle]), getAge: jest.fn(async () => [])}));
jest.mock('../../services/Utils', () => ({getLanguageCode: () => 'en'}));
jest.mock('../../instances', () => ({appConfig: {apiConfig: {articles: 'articles'}}}));
jest.mock('../../database/dbquery/dataRealmCommon', () => ({dataRealmCommon: {deleteOneByOne: jest.fn()}}));
jest.mock('../../redux/reducers/childSlice', () => ({setDownloadedBufferAgeBracket: jest.fn()}));
jest.mock('../../redux/reducers/localizationSlice', () => ({onLocalizationSelect: jest.fn(), setSponsorStore: jest.fn()}));
jest.mock('../../redux/sagaMiddleware/sagaSlice', () => ({receiveAPIFailure: () => ({type: 'failure'})}));
jest.mock('../../redux/sagaMiddleware/sagaActions', () => ({fetchAPI: (payload: any, prevPage: string, _dispatch: any, _navigation: any, _language: any, _child: any, oldErrorObj: any) => ({type: 'fetch', payload, prevPage, oldErrorObj})}));
jest.mock('../../components/FocusAwareStatusBar', () => () => null);
jest.mock('../../components/LoadingScreenComponent', () => () => null);
jest.mock('@sayem314/react-native-keep-awake', () => () => null);
jest.mock('../../localization/layoutDirection', () => ({applyLanguageDirection: jest.fn()}));

let view: TestRenderer.ReactTestRenderer;
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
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
    const downloads = mockDispatch.mock.calls.map(([action]) => action).filter(action => action?.type === 'fetch');
    expect(downloads).toHaveLength(1);
    expect(apiJsonDataGet).toHaveBeenCalledTimes(1);
    expect(apiJsonDataGet).toHaveBeenCalledWith('all');
    expect(downloads[0].payload).toEqual([other, mockArticle]);
    expect(downloads[0].oldErrorObj).toBe(downloads[0].payload);
    expect(requests).toEqual(prevPage === 'PeriodicSync' ? [other] : [original, other]);
  },
);
