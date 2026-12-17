import {checkCountryAppAvailability} from '../../services/checkCountryAppAvailability';
import commonApiService from '../../services/commonApiService';
import {saveCachedCountryAppUpdate} from '../../services/countryAppUpdateStorage';

jest.mock('../../services/commonApiService', () => ({__esModule: true, default: jest.fn()}));
jest.mock('../../instances', () => ({appConfig: {apiConfig: {checkUpdate: '/check-update'}}}));
jest.mock('../../services/countryAppUpdateStorage', () => ({saveCachedCountryAppUpdate: jest.fn()}));
beforeEach(() => jest.clearAllMocks());

test.each([false, null, undefined])('offline/unknown connectivity %p continues without a network check', async connected => {
  expect(await checkCountryAppAvailability(126, connected)).toBeNull();
  expect(commonApiService).not.toHaveBeenCalled();
});
test.each([1, '1', 0, '0'])('a successful flag %p is cached and only enabled flags prompt', async flag => {
  const update = {flag, google_play_url: 'https://play.google.com/store/apps/details?id=example.app'};
  jest.mocked(commonApiService).mockResolvedValueOnce({status: 200, data: {app_update: update}} as any);
  expect(await checkCountryAppAvailability('999', true)).toEqual(Number(flag) === 1 ? update : null);
  // No special exclusion for ROTW: the backend flag remains authoritative during testing.
  expect(commonApiService).toHaveBeenCalledWith('/check-update', 'get', {}, 999);
  expect(saveCachedCountryAppUpdate).toHaveBeenCalledWith('999', update);
});
test.each([
  {status: 503, data: {app_update: {flag: 1}}},
  {status: 200, data: {}},
  {status: 200, data: {app_update: {}}},
])('unusable response %p allows onboarding to continue', async response => {
  jest.mocked(commonApiService).mockResolvedValueOnce(response as any);
  expect(await checkCountryAppAvailability(126, true)).toBeNull();
  expect(saveCachedCountryAppUpdate).not.toHaveBeenCalled();
});
test('network failure allows onboarding to continue', async () => {
  jest.mocked(commonApiService).mockRejectedValueOnce(new Error('offline'));
  expect(await checkCountryAppAvailability(126, true)).toBeNull();
});
