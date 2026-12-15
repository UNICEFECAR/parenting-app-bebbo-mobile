import {getCountryAppStoreUrl} from '../../services/countryAppStoreUrl';
import {Linking} from 'react-native';
import {openExternalLink} from '../../services/externalLink';
beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

test.each(['https://example.test/survey?q=1', 'http://example.test/legacy', 'https://example.test/arabic/%D8%A3'])('opens supported country web links: %s', async url => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await expect(openExternalLink(url)).resolves.toBe(true);
  expect(open).toHaveBeenCalledWith(url);
});
test.each(['intent://launch', 'javascript:alert(1)', 'file:///private/child.realm', 'content://profiles', 'tel:123', 'mailto:x@example.test', 'itms-apps://itunes.apple.com/app/id1', 'https:///missing-host', 'https://example.test\nunsafe', 'https://example.test\u007f', 'https://example.test\u0085', 'https://example.test:invalid', 'https://[bad-ipv6]/', 'https://user:password@example.test/', 'https://user@example.test/', 'https://example.test\\@other.test/', {}, null])('blocks remote schemes and malformed payloads: %s', async url => {
  const open = jest.spyOn(Linking, 'openURL');
  await expect(openExternalLink(url)).resolves.toBe(false);
  expect(open).not.toHaveBeenCalled();
});
test('keeps email and both existing country review schemes behind explicit options', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  for (const url of ['itms-apps://itunes.apple.com/app/id1?action=write-review', 'itms://itunes.apple.com/in/app/apple-store/id1']) {
    await expect(openExternalLink(url, {allowAppStore:true})).resolves.toBe(true);
  }
  await expect(openExternalLink('mailto:team@example.test', {allowEmail:true})).resolves.toBe(true);
  await expect(openExternalLink('itms-apps://itunes.apple.com.evil.test/app/id1', {allowAppStore:true})).resolves.toBe(false);
  expect(open).toHaveBeenCalledTimes(3);
});
test('handles both asynchronous OS rejection and synchronous bridge failures', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('No handler'));
  await expect(openExternalLink('https://example.test')).resolves.toBe(false);
  open.mockImplementationOnce(() => {throw new Error('Bridge unavailable');});
  await expect(openExternalLink('https://example.test')).resolves.toBe(false);
});

describe('country app download availability', () => {
  const android = 'https://play.google.com/store/apps/details?id=example.app';
  const ios = 'https://apps.apple.com/app/id123456';
  test('selects only the current platform link', () => {
    expect(getCountryAppStoreUrl({google_play_url: android, app_store_url: ios}, 'android')).toBe(android);
    expect(getCountryAppStoreUrl({google_play_url: android, app_store_url: ios}, 'ios')).toBe(ios);
    expect(getCountryAppStoreUrl({google_play_url: android}, 'ios')).toBeNull();
    expect(getCountryAppStoreUrl({app_store_url: ios}, 'android')).toBeNull();
    expect(getCountryAppStoreUrl({google_play_url: android, app_store_url: ios}, 'web')).toBeNull();
  });
  test.each([undefined, null, '', '   ', 123, {}, 'https://', 'https:///missing-host', 'javascript:alert(1)', 'https://example.test:invalid', 'https://example.test\\other', 'https://user:password@example.test'])('missing or malformed link is unavailable: %p', value => {
    expect(getCountryAppStoreUrl({google_play_url: value, app_store_url: value}, 'android')).toBeNull();
    expect(getCountryAppStoreUrl({google_play_url: value, app_store_url: value}, 'ios')).toBeNull();
    expect(getCountryAppStoreUrl(null, 'android')).toBeNull();
  });
});
