const mockNativeLog = jest.fn();
jest.mock('../../services/analyticsOutbox', () => ({saveAnalyticsRetry: jest.fn()}));
jest.mock('@react-native-firebase/app', () => ({ getApp: jest.fn(() => 'app') }));
jest.mock('@react-native-firebase/analytics', () => ({
  getAnalytics: jest.fn(() => ({logEvent: mockNativeLog})),
  getAppInstanceId: jest.fn().mockResolvedValue('permitted-instance'),
  setUserProperties: jest.fn(),
}));
jest.mock('@react-native-firebase/crashlytics', () => ({
  getCrashlytics: jest.fn(() => 'crashlytics'),
  log: jest.fn(),
  recordError: jest.fn(),
}));

import * as analytics from '@react-native-firebase/analytics';
import * as crashlytics from '@react-native-firebase/crashlytics';
import { logAnalyticsEvent, logCrashlyticsMessage, recordError, setUserProperties } from '../../services/firebaseAnalytics';

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

test('preserves child-count event names and parameters through the modular API', async () => {
  const params = { child_count: 2 };
  await logAnalyticsEvent('no_of_childsetup_onboarding', params);
  expect(mockNativeLog).toHaveBeenCalledWith('no_of_childsetup_onboarding', params);
  await logAnalyticsEvent('child_added_from_manage_profile');
  expect(mockNativeLog).toHaveBeenLastCalledWith('child_added_from_manage_profile', undefined);
});

test('omits undefined user properties while retaining null to clear a saved property', async () => {
  const properties = { country: 'test', relationship: null, unused: undefined };
  await setUserProperties(properties);
  expect(analytics.setUserProperties).toHaveBeenCalledWith(expect.objectContaining({logEvent:mockNativeLog}), { country: 'test', relationship: null });
  expect(properties).toHaveProperty('unused', undefined);
});

test('records Crashlytics breadcrumbs and nonfatal errors through modular functions', async () => {
  const error = new Error('test nonfatal');
  logCrashlyticsMessage('test breadcrumb');
  await recordError(error);
  expect(crashlytics.log).toHaveBeenCalledWith('crashlytics', 'test breadcrumb');
  expect(crashlytics.recordError).toHaveBeenCalledWith('crashlytics', expect.objectContaining({message: 'Application operation failed'}));
  await recordError('test string error');
  expect(crashlytics.recordError).toHaveBeenLastCalledWith('crashlytics', expect.any(Error));
});

test('telemetry failures do not interrupt the user operation', async () => {
  jest.mocked(mockNativeLog).mockImplementationOnce(() => { throw new Error('unavailable'); });
  jest.mocked(analytics.setUserProperties).mockRejectedValueOnce(new Error('unavailable'));
  jest.mocked(crashlytics.log).mockImplementationOnce(() => { throw new Error('unavailable'); });
  jest.mocked(crashlytics.recordError).mockImplementationOnce(() => { throw new Error('unavailable'); });
  await expect(logAnalyticsEvent('test_event')).resolves.toBeUndefined();
  await expect(setUserProperties({ country: 'test' })).resolves.toBeUndefined();
  expect(() => logCrashlyticsMessage('test')).not.toThrow();
  await expect(recordError('test')).resolves.toBeUndefined();
});

test('retry callers can distinguish SDK acceptance from rejected submissions', async () => {
  const {tryLogAnalyticsEvent} = require('../../services/firebaseAnalytics');
  jest.mocked(mockNativeLog).mockImplementationOnce(() => undefined);
  await expect(tryLogAnalyticsEvent('accepted')).resolves.toBe(true);
  jest.mocked(mockNativeLog).mockRejectedValueOnce(new Error('native failure'));
  await expect(tryLogAnalyticsEvent('retry')).resolves.toBe(false);
});


test('does not bypass denied consent with the retry store', async () => {
  jest.mocked(mockNativeLog).mockImplementationOnce(() => {throw new Error('SDK failed');});
  jest.mocked(analytics.getAppInstanceId).mockResolvedValueOnce(null);
  await logAnalyticsEvent('safe_event');
  expect(require('../../services/analyticsOutbox').saveAnalyticsRetry).not.toHaveBeenCalled();
});
test('retains original retry parameters when native submission fails and storage is permitted', async () => {
  jest.mocked(mockNativeLog).mockImplementationOnce(() => {throw new Error('SDK failed');});
  await logAnalyticsEvent('article_searched', {article_searched: 'private text'});
  expect(require('../../services/analyticsOutbox').saveAnalyticsRetry).toHaveBeenCalledWith({name: 'article_searched',
    params: {article_searched: 'private text'}}, true);
});
test('initialisation failure is contained within the telemetry operation', async () => {
  jest.mocked(require('@react-native-firebase/app').getApp).mockImplementationOnce(() => {throw new Error('missing configuration');});
  const {tryLogAnalyticsEvent} = require('../../services/firebaseAnalytics');
  await expect(tryLogAnalyticsEvent('test_event')).resolves.toBe(false);
});


test('does not clear dashboard properties before logging the first event', async () => {
  const properties = {ageid:'17', is_premature:'false', child_gender:'Boy',
    relationship_with_child:'mother', parent_gender:'female', auto_child:'false'};
  await setUserProperties(properties);
  await logAnalyticsEvent('advice_category_selected_42', {age_id:'17', advise_id:12});
  expect(analytics.setUserProperties).toHaveBeenCalledTimes(1);
  expect(analytics.setUserProperties).toHaveBeenCalledWith(expect.objectContaining({logEvent:mockNativeLog}), properties);
  expect(mockNativeLog).toHaveBeenCalledWith('advice_category_selected_42',{age_id:'17',advise_id:12});
});

test('passes all three distribution dimensions to the Firebase SDK', async () => {
  const properties = {platform:'Android', distribution_channel:'direct_apk', distribution_country:'test-country'};
  await setUserProperties(properties);
  expect(analytics.setUserProperties).toHaveBeenCalledWith(expect.objectContaining({logEvent:mockNativeLog}), properties);
});
