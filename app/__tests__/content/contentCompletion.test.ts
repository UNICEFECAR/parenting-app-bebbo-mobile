/** @jest-environment-options {"customExportConditions":["node","node-addons"]} */
import axiosService from '../../services/axiosService';
import {appConfig} from '../../instances';
import {store} from '../../../App';
import AsyncStorage from '@react-native-async-storage/async-storage';
import commonApiService, {onHomeapiSuccess, updateIncrementalSyncDT} from '../../services/commonApiService';
import {Alert} from 'react-native';
import LocalNotifications from '../../services/LocalNotifications';
import {userRealmCommon} from '../../database/dbquery/userRealmCommon';

jest.mock('@assets/translations/appOfflineData/getDataToStore', () => ({__esModule: true, default: jest.fn(), getAllDataOnRetryToStore: jest.fn()}));
jest.mock('@react-native-async-storage/async-storage', () => ({setItem: jest.fn()}));
jest.mock('@d11/react-native-fast-image', () => ({}));
jest.mock('../../../App', () => ({store: {getState: jest.fn()}}));
jest.mock('../../instances', () => ({appConfig: {finalUrl: jest.fn(), apiConfig: {
  checkUpdate: 'check-update', articles: 'articles', activities: 'activities',
  videoArticles: 'video-articles', faqs: 'faqs', archive: 'archive',
}}}));
jest.mock('../../database/dbquery/dataRealmCommon', () => ({dataRealmCommon: {}}));
jest.mock('../../database/dbquery/userRealmCommon', () => ({userRealmCommon: {verifyFavorites: jest.fn()}}));
jest.mock('../../services/axiosService', () => ({__esModule: true, default: jest.fn()}));
jest.mock('../../services/LocalNotifications', () => ({cancelAllReminderLocalNotification: jest.fn(), cancelAutomaticReminderNotifications: jest.fn()}));
jest.mock('../../services/childCRUD', () => ({}));
jest.mock('../../redux/reducers/articlesSlice', () => ({
  setDailyArticleGamesCategory: (payload: any) => ({type: 'daily', payload}),
  setShowedDailyDataCategory: (payload: any) => ({type: 'shown', payload}),
}));
jest.mock('../../redux/reducers/childSlice', () => ({
  setDownloadedBufferAgeBracket: (payload: any) => ({type: 'bufferCoverage', payload}),
  setchatBotData: (payload: any) => ({type: 'chat', payload}),
}));
jest.mock('../../redux/reducers/notificationSlice', () => ({
  ...jest.requireActual('../../redux/reducers/notificationSlice'),
  setAllNotificationData: (payload: any) => ({type: 'notifications', payload}),
  setAllLocalNotificationGenerateType: (payload: any) => ({type: 'notificationGeneration', payload}),
}));
jest.mock('../../redux/reducers/utilsSlice', () => ({
  setIncrementalSyncDT: (payload: any) => ({type: 'cursor', payload}),
  setSyncDate: (payload: any) => ({type: 'syncDate', payload}),
  setInfoModalOpened: (payload: any) => ({type: 'modal', payload}),
}));
jest.mock('../../redux/reducers/localizationSlice', () => ({}));

let dispatch: jest.Mock;
const failed = {apiEndpoint: 'archive'};
beforeEach(() => {
  jest.clearAllMocks();
  dispatch = jest.fn();
  (store.getState as jest.Mock).mockReturnValue({
    failedOnloadApiObjReducer: {errorObj: [failed]},
    utilsData: {taxonomy: {allTaxonomyData: ''}},
  });
});
function finish(prevPage: string) {
  return onHomeapiSuccess([], dispatch, {reset: jest.fn()}, 'en', prevPage, {}, [], 'new-version', true, false);
}

test.each([true, false])('post-import completion preserves restored manual alarms when CMS refresh succeeds: %s', async complete => {
  jest.mocked(userRealmCommon.verifyFavorites).mockResolvedValue('success');
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  try {
    (store.getState as jest.Mock).mockReturnValue({
      failedOnloadApiObjReducer: {errorObj: complete ? [] : [failed]},
      utilsData: {taxonomy: {allTaxonomyData: ''}},
    });
    const navigation = {reset: jest.fn()};
    await onHomeapiSuccess([], dispatch, navigation, 'en', 'ImportScreen', {}, [], undefined, false, false);
    expect(LocalNotifications.cancelAllReminderLocalNotification).not.toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith({type: 'notificationGeneration', payload: {
      generateFlag: true, generateType: 'add', childuuid: 'all',
    }});
    expect(alert).toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.any(Array), {cancelable: false});
    const buttons = alert.mock.calls[0][2]!;
    await buttons[0].onPress!();
    expect(navigation.reset).toHaveBeenCalledWith({index: 0, routes: [{name: 'HomeDrawerNavigator'}]});
  } finally {alert.mockRestore();}
});

test('country/language refresh rebuilds automatic reminders without clearing manual alarms', async () => {
  jest.mocked(userRealmCommon.verifyFavorites).mockResolvedValue('success');
  await finish('CountryLangChange');
  expect(LocalNotifications.cancelAllReminderLocalNotification).not.toHaveBeenCalled();
  expect(LocalNotifications.cancelAutomaticReminderNotifications).toHaveBeenCalledTimes(1);
});

test.each([undefined, null, ''])('no-change responses without a cursor (%s) preserve saved cursors', async datetime => {
  const responses = ['articles', 'activities', 'video-articles', 'faqs', 'archive'].map(apiEndpoint => ({
    apiEndpoint, status: 200, data: {status: 204, datetime},
  }));
  await updateIncrementalSyncDT(responses, dispatch, null, 'en', 'DownloadUpdate');
  expect(dispatch).not.toHaveBeenCalled();
});

test('no-change responses can advance a valid server cursor', async () => {
  await updateIncrementalSyncDT([{apiEndpoint: 'activities', status: 200,
    data: {status: 204, datetime: '2026-11-24 12:00:00'}}], dispatch, null, 'en', 'DownloadUpdate');
  expect(dispatch).toHaveBeenCalledWith({type: 'cursor', payload: {
    key: 'activitiesDatetime', value: '2026-11-24 12:00:00',
  }});
});

test.each(['DownloadUpdate', 'ForceUpdate', 'PeriodicSync'])(
  'cancelled %s retains the previous completion dates and force-update version', async prevPage => {
    await finish(prevPage);
    expect(dispatch.mock.calls.filter(([action]) => action.type === 'syncDate')).toEqual([]);
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  },
);

test.each(['ForceUpdate', 'PeriodicSync'])(
  'completed %s advances the monthly download date', async prevPage => {
    (store.getState as jest.Mock).mockReturnValue({
      failedOnloadApiObjReducer: {errorObj: []}, utilsData: {taxonomy: {allTaxonomyData: ''}},
    });
    await finish(prevPage);
    expect(dispatch.mock.calls.filter(([action]) => action.type === 'syncDate').map(([action]) => action.payload.key))
      .toEqual(['monthlyDownloadDate']);
    if (prevPage === 'ForceUpdate') expect(AsyncStorage.setItem).toHaveBeenCalledWith('forceUpdateTime', 'new-version');
  },
);

test.each([true, false])('offline onboarding recovery initializes dates only when complete (%s)', async complete => {
  (store.getState as jest.Mock).mockReturnValue({
    failedOnloadApiObjReducer: {errorObj: complete ? [] : [failed]},
    utilsData: {monthlyDownloadDate: 0, taxonomy: {allTaxonomyData: ''}},
  });
  await finish('Home');
  expect(dispatch.mock.calls.filter(([action]) => action.type === 'syncDate').length).toBe(complete ? 1 : 0);
});

test('ordinary pending recovery preserves the existing monthly date', async () => {
  (store.getState as jest.Mock).mockReturnValue({
    failedOnloadApiObjReducer: {errorObj: []},
    utilsData: {monthlyDownloadDate: 123, taxonomy: {allTaxonomyData: ''}},
  });
  await finish('Home');
  expect(dispatch.mock.calls.filter(([action]) => action.type === 'syncDate')).toEqual([]);
});


test.each(['Home', 'DownloadAllData', 'ForceUpdate', 'PeriodicSync'])(
  '%s records article coverage after a successful all-age download', async prevPage => {
    (store.getState as jest.Mock).mockReturnValue({
      failedOnloadApiObjReducer: {errorObj: []},
      utilsData: {monthlyDownloadDate: 123,
        taxonomy: {allTaxonomyData: JSON.stringify({child_age: [{id: 50}, {id: 51}, {id: 52}]})}},
      childData: {childDataSet: {bufferAgeBracket: [49]}},
    });
    await onHomeapiSuccess([{apiEndpoint: 'articles', status: 200, data: {status: 200}}],
      dispatch, {reset: jest.fn()}, 'en', prevPage, {},
      [{apiEndpoint: 'articles', postdata: {childAge: 'all'}}], undefined, false, false);
    expect(dispatch).toHaveBeenCalledWith({type: 'bufferCoverage', payload: [49, 50, 51, 52]});
  },
);

test('failed articles never mark buffer ages as downloaded', async () => {
  (store.getState as jest.Mock).mockReturnValue({
    failedOnloadApiObjReducer: {errorObj: [{apiEndpoint: 'articles'}]},
    utilsData: {taxonomy: {allTaxonomyData: JSON.stringify({child_age: [{id: 51}]})}},
  });
  await onHomeapiSuccess([], dispatch, {reset: jest.fn()}, 'en', 'Home', {},
    [{apiEndpoint: 'articles', postdata: {childAge: 'all'}}], '123', false, false);
  expect(dispatch.mock.calls.some(([action]) => action.type === 'bufferCoverage')).toBe(false);
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
});

test.each(['Home', 'DownloadAllData', 'DownloadUpdate'])(
  'completed %s acknowledges the force-update version covered by the download', async prevPage => {
    (store.getState as jest.Mock).mockReturnValue({
      failedOnloadApiObjReducer: {errorObj: []},
      utilsData: {taxonomy: {allTaxonomyData: ''}},
    });
    await onHomeapiSuccess([], dispatch, {reset: jest.fn()}, 'en', prevPage, {}, [], '123', false, false);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith('forceUpdateTime', '123');
  },
);


test.each([0, undefined])('update request falls back to the saved country when countrySelectedId is %s', async countrySelectedId => {
  (store.getState as jest.Mock).mockReturnValue({selectedCountry: {countryId: 126, countrySelectedId, languageCode: 'en'}});
  jest.mocked(appConfig.finalUrl).mockImplementation((_api: string, country: number | undefined) => `https://dev.bebbo.app/api/check-update/${country}`);
  jest.mocked(axiosService).mockResolvedValue({status: 200, data: {status: 200}});
  await commonApiService('check-update', 'get', {});
  expect(axiosService).toHaveBeenCalledWith(expect.objectContaining({url: 'https://dev.bebbo.app/api/check-update/126'}));
});

test('update request preserves a committed country selection when it exists', async () => {
  (store.getState as jest.Mock).mockReturnValue({selectedCountry: {countryId: 126, countrySelectedId: 125, languageCode: 'en'}});
  jest.mocked(axiosService).mockResolvedValue({status: 200, data: {status: 200}});
  await commonApiService('check-update', 'get', {});
  expect(appConfig.finalUrl).toHaveBeenCalledWith('check-update', 125, 'en', undefined);
});


test.each([true, false])('force refresh preserves manual alarms (download complete: %s)', async complete => {
 (store.getState as jest.Mock).mockReturnValue({failedOnloadApiObjReducer: {errorObj: complete ? [] : [failed]},
  utilsData: {taxonomy: {allTaxonomyData: ''}}});
 await finish('ForceUpdate');
 expect(LocalNotifications.cancelAllReminderLocalNotification).not.toHaveBeenCalled();
 expect(LocalNotifications.cancelAutomaticReminderNotifications).toHaveBeenCalledTimes(complete ? 1 : 0);
});


test.each(['ImportScreen','ForceUpdate','AppVersionUpdate','CountryLangChange'])('successful %s preserves dismissed manual history while resetting automatic messages',async prevPage=>{
 const {default:reducer}=jest.requireActual('../../redux/reducers/notificationSlice');
 const original=[{uuid:'visit',type:'vcr',subtype:'start',subtypeid:'original',isDeleted:true,isRead:true}];
 let notifications={...reducer(undefined,{type:'init'}),notifications:[{childuuid:'a',lastgwperiodid:1,gwcdnotis:[{type:'gw'}],reminderNotis:original}]};
 const state={notificationData:notifications,failedOnloadApiObjReducer:{errorObj:[]},utilsData:{taxonomy:{allTaxonomyData:''}}};
 (store.getState as jest.Mock).mockImplementation(()=>({...state,notificationData:notifications}));
 dispatch.mockImplementation(action=>{notifications=reducer(notifications,action);});
 const alert=jest.spyOn(Alert,'alert').mockImplementation(()=>{});
 try {await finish(prevPage);} finally {alert.mockRestore();}
 expect(notifications.notifications).toEqual([{childuuid:'a',reminderNotis:original}]);
});
