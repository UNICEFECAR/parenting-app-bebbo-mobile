import CountryAppBanner from '../../components/shared/CountryAppBanner';
import CountryAppAlert from '../../components/shared/CountryAppAlert';
import uz from '../../instances/bebbo/assets/locale/UZuz';
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Modal, Platform} from 'react-native';
import {ThemeProvider} from 'styled-components/native';
import AlertModal from '../../components/AlertModal';
import {appTheme} from '../../instances/bebbo/styles/theme';
let mockCountryUpdate: any;
jest.mock('../../customHooks/useNetInfoHook', () => () => ({isConnected: true}));
jest.mock('../../services/countryAppUpdateStorage', () => ({
  getCachedCountryAppUpdate: jest.fn(async () => mockCountryUpdate),
  saveCachedCountryAppUpdate: jest.fn(),
}));
jest.mock('../../services/commonApiService', () => ({__esModule: true, default: jest.fn(async () => ({status: 500}))}));
jest.mock('../../instances', () => ({appConfig: {apiConfig: {checkUpdate: '/check-update'}}}));
let mockTranslations: Record<string, string> = {};
jest.mock('react-i18next', () => ({useTranslation: () => ({t: (key: string) => mockTranslations[key] ?? key})}));
beforeEach(() => {mockTranslations = {};});
jest.mock('react-native-vector-image', () => require('react-native').View);
jest.mock('../../components/shared/Icon', () => () => null);
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let renderer: TestRenderer.ReactTestRenderer | undefined;
afterEach(() => {if (renderer) act(() => renderer!.unmount()); renderer = undefined; jest.restoreAllMocks();});
test('Android back and the labelled close control both invoke cancellation', () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const cancel = jest.fn();
  act(() => {renderer = TestRenderer.create(<ThemeProvider theme={appTheme}><AlertModal loading title="Backup" message="Sign in" onCancel={cancel} /></ThemeProvider>);});
  act(() => renderer!.root.findByType(Modal).props.onRequestClose());
  act(() => renderer!.root.findAllByProps({accessibilityLabel: 'close'})[0].props.onPress());
  expect(cancel).toHaveBeenCalledTimes(2);
});

describe('Country app alert', () => {
  const close = jest.fn(), next = jest.fn(), download = jest.fn();
  let view: TestRenderer.ReactTestRenderer;
  function render(visible = true) {
    return <CountryAppAlert visible={visible} onClose={close} onContinue={next} onDownload={download} />;
  }
  function press(action: string) {
    act(() => view.root.findAllByProps({testID: `country-app-alert-${action}`})[0].props.onPress());
  }
  beforeEach(() => {mockTranslations = uz.translation; jest.clearAllMocks(); jest.replaceProperty(Platform, 'OS', 'android');});
  afterEach(() => {if (view) act(() => view.unmount());});

  test('long Uzbek copy is displayed without restricting heading or button text to one line', () => {
    act(() => {view = TestRenderer.create(render());});
    expect(JSON.stringify(view.toJSON())).toContain(uz.translation.newAppAlertDownloadBtn);
    expect(JSON.stringify(view.toJSON())).toContain(uz.translation.newAppAlertMessage);
    expect(view.root.findAll(node => node.props.numberOfLines !== undefined)).toHaveLength(0);
  });

  test.each(['back', 'continue', 'download'])('Android %s closes the modal and keeps its original action', action => {
    act(() => {view = TestRenderer.create(render());});
    press(action);
    expect(close).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(action === 'continue' ? 1 : 0);
    expect(download).toHaveBeenCalledTimes(action === 'download' ? 1 : 0);
    press(action);
    expect(close).toHaveBeenCalledTimes(1);
  });

  test.each(['continue', 'download'])('iOS %s waits for dismissal before navigating or presenting another alert', action => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    act(() => {view = TestRenderer.create(render());});
    press(action);
    expect(close).toHaveBeenCalledTimes(1);
    expect(next).not.toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();
    act(() => view.update(render(false)));
    act(() => view.root.findByType(Modal).props.onDismiss());
    expect(next).toHaveBeenCalledTimes(action === 'continue' ? 1 : 0);
    expect(download).toHaveBeenCalledTimes(action === 'download' ? 1 : 0);
    act(() => view.root.findByType(Modal).props.onDismiss());
    expect(next.mock.calls.length + download.mock.calls.length).toBe(1);
  });

  test.each(['android', 'ios'] as const)('%s without a store link keeps Continue and Back but hides Download', os => {
    jest.replaceProperty(Platform, 'OS', os);
    act(() => {view = TestRenderer.create(<CountryAppAlert visible onClose={close} onContinue={next} />);});
    expect(view.root.findAllByProps({testID: 'country-app-alert-download'})).toHaveLength(0);
    expect(view.root.findAllByProps({testID: 'country-app-alert-back'}).length).toBeGreaterThan(0);
    press('continue');
    if (os === 'ios') act(() => view.root.findByType(Modal).props.onDismiss());
    expect(next).toHaveBeenCalledTimes(1);
  });

  test('Android system back does not dismiss the previously non-cancelable alert', () => {
    act(() => {view = TestRenderer.create(render());});
    act(() => view.root.findByType(Modal).props.onRequestClose());
    expect(close).not.toHaveBeenCalled();
  });
});

describe('Country app banner download availability', () => {
  test.each([
    ['android', 'https://play.google.com/store/apps/details?id=example.app', true],
    ['android', null, false],
    ['android', 'https://', false],
    ['ios', 'https://apps.apple.com/app/id123456', true],
    ['ios', null, false],
    ['ios', '   ', false],
  ] as const)('%s store link %p shows download: %p', async (os, link, expected) => {
    jest.replaceProperty(Platform, 'OS', os);
    // The other platform's valid URL must never make this button available.
    mockCountryUpdate = {flag: 1, google_play_url: 'https://play.google.com/store/apps/details?id=other.app', app_store_url: 'https://apps.apple.com/app/id999'};
    mockCountryUpdate[os === 'android' ? 'google_play_url' : 'app_store_url'] = link;
    await act(async () => {renderer = TestRenderer.create(<CountryAppBanner countryId={126} />);});
    expect(renderer!.root.findAllByProps({testID: 'country-app-open'}).length > 0).toBe(expected);
    expect(renderer!.root.findAllByProps({testID: 'country-app-info'}).length).toBeGreaterThan(0);
  });
});
