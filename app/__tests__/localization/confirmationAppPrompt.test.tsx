import {canUseSelectedCatalogue} from '../../services/contentReplacement';
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Alert, Linking, Modal, Platform, ScrollView} from 'react-native';
import {ThemeProvider} from 'styled-components/native';
import {appTheme} from '../../instances/bebbo/styles/theme';
import Confirmation from '../../screens/localization/CountryLanguageConfirmation';
import {checkCountryAppAvailability} from '../../services/checkCountryAppAvailability';

const mockLanguage = {locale: 'en', languageCode: 'en', displayName: 'English'};
const mockCountries = [{CountryID: 999, name: 'Rest of the world', languages: [mockLanguage]}];
const mockNavigation = {navigate: jest.fn(), reset: jest.fn(), dispatch: jest.fn(), canGoBack: jest.fn()};
let mockOnboarded = false;
const mockChangeLanguage = jest.fn(async () => {});
jest.mock('../../../App', () => ({
  useAppDispatch: () => jest.fn(),
  useAppSelector: (selector: any) => selector({selectedCountry: {countryId: 999, locale: 'en', languageCode: 'en'}, utilsData: {userIsOnboarded: mockOnboarded}}),
}));
jest.mock('../../services/selectors', () => ({selectAllCountries: () => mockCountries}));
jest.mock('../../redux/reducers/localizationSlice', () => ({onLocalizationSelect: jest.fn(), setSponsorStore: jest.fn()}));
jest.mock('../../redux/reducers/utilsSlice', () => ({setInfoModalOpened: jest.fn()}));
jest.mock('../../instances', () => ({
  appConfig: {restOfTheWorldCountryId: 999, apiConfig: {articles:"articles",strings:"strings"}, allApisObject: () => []},
  localization: [{languages: [{locale: 'en'}, {locale: 'ru'}]}],
}));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: jest.fn(), useIsFocused: () => true, useNavigation: () => mockNavigation,
}));
jest.mock('react-i18next', () => ({useTranslation: () => ({
  t: (key: string) => key,
  i18n: {changeLanguage: mockChangeLanguage, getFixedT: () => (key: string) => key},
})}));
jest.mock('../../customHooks/useNetInfoHook', () => () => ({isConnected: true}));
jest.mock('../../services/contentReplacement', () => ({saveContentReplacement: jest.fn(), canUseSelectedCatalogue: jest.fn()}));
jest.mock('../../services/childCRUD', () => ({apiJsonDataGet: jest.fn(() => [])}));
jest.mock('../../services/checkCountryAppAvailability', () => ({checkCountryAppAvailability: jest.fn()}));
jest.mock('../../localization/layoutDirection', () => ({applyLanguageDirection: jest.fn(async () => false)}));
jest.mock('../../services/firebaseAnalytics', () => ({setUserProperties: jest.fn()}));
jest.mock('../../services/Utils', () => ({getLanguageCode: () => 'en'}));
jest.mock('../../components/FocusAwareStatusBar', () => () => null);
jest.mock('../../components/shared/Icon', () => ({__esModule: true, default: () => null, OuterIconLeft: 'View', OuterIconRow: 'View'}));
jest.mock('../../components/shared/ProfileEditIcon', () => () => null);
jest.mock('react-native-localize', () => ({getLocales: () => [{languageTag: 'en-US', languageCode: 'en'}], getCountry: () => 'US'}));

let view: TestRenderer.ReactTestRenderer;
const update = {flag: 1, google_play_url: 'https://play.google.com/store/apps/details?id=example.app', app_store_url: 'https://apps.apple.com/app/id123'};
async function press(id: string) {
  await act(async () => {await view.root.findAllByProps({testID: id})[0].props.onPress();});
}
beforeEach(async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockOnboarded = false;
  jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({width: 400, height: 800, scale: 1, fontScale: 1});
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.mocked(checkCountryAppAvailability).mockResolvedValue(update);
  await act(async () => {view = TestRenderer.create(<ThemeProvider theme={appTheme}><Confirmation route={{}} navigation={mockNavigation as any} /></ThemeProvider>);});
});
afterEach(() => {act(() => view.unmount()); jest.restoreAllMocks();});

test.each(['android', 'ios'] as const)('%s checks on Continue and sequences ROTW Attention after popup dismissal', async os => {
  jest.replaceProperty(Platform, 'OS', os);
  expect(view.root.findByType(Modal).props.visible).toBe(false);
  await press('localization-confirm');
  expect(checkCountryAppAvailability).toHaveBeenCalledWith(999, true);
  expect(view.root.findByType(Modal).props.visible).toBe(true);
  expect(Alert.alert).not.toHaveBeenCalled();
  await press('country-app-alert-continue');
  expect(view.root.findByType(Modal).props.visible).toBe(false);
  if (os === 'ios') {
    expect(Alert.alert).not.toHaveBeenCalled();
    await act(async () => view.root.findByType(Modal).props.onDismiss());
  }
  expect(Alert.alert).toHaveBeenCalledWith('restOfTheWorldAlertTitle', 'restOfTheWorldAlertText', expect.any(Array));
  expect(mockNavigation.navigate).not.toHaveBeenCalled();
  const buttons = jest.mocked(Alert.alert).mock.calls[0][2]!;
  await act(async () => {await buttons[0].onPress!();});
  expect(mockNavigation.navigate).toHaveBeenCalledWith('LoadingScreen', expect.any(Object));
});
test('Back dismisses the new-app popup and leaves selection unchanged', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await press('localization-confirm');
  await press('country-app-alert-back');
  expect(view.root.findByType(Modal).props.visible).toBe(false);
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(mockNavigation.navigate).not.toHaveBeenCalled();
});
test('a disabled flag continues directly to the existing ROTW Attention alert', async () => {
  jest.mocked(checkCountryAppAvailability).mockResolvedValueOnce(null);
  await press('localization-confirm');
  expect(view.root.findByType(Modal).props.visible).toBe(false);
  expect(Alert.alert).toHaveBeenCalledWith('restOfTheWorldAlertTitle', 'restOfTheWorldAlertText', expect.any(Array));
});
test.each(['android', 'ios'] as const)('%s downloads only after dismissal and does not proceed with onboarding', async os => {
  jest.replaceProperty(Platform, 'OS', os);
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await press('localization-confirm');
  await press('country-app-alert-download');
  if (os === 'ios') {
    expect(open).not.toHaveBeenCalled();
    await act(async () => view.root.findByType(Modal).props.onDismiss());
  }
  expect(open).toHaveBeenCalledWith(os === 'ios' ? update.app_store_url : update.google_play_url);
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(mockNavigation.navigate).not.toHaveBeenCalled();
});
test('short viewports scroll the same layout without compact styling', () => {
  const scroll = view.root.findAllByType(ScrollView).find(node => node.props.onLayout)!;
  act(() => scroll.props.onLayout({nativeEvent: {layout: {height: 700}}}));
  expect(scroll.props.scrollEnabled).toBe(false);
  expect(scroll.props.contentContainerStyle[1].height).toBe(700);
  act(() => scroll.props.onLayout({nativeEvent: {layout: {height: 500}}}));
  expect(scroll.props.scrollEnabled).toBe(true);
  expect(scroll.props.contentContainerStyle[1].height).toBe(660);
  // Both sizes use the original styled components without spacing overrides.
  const container = view.root.findByType(require('../../components/shared/OnboardingContainer').default);
  expect(container.props.style).toBeUndefined();
  const styles = require('../../components/shared/OnboardingContainer');
  expect(view.root.findByType(styles.OnboardingConfirmationHead).props.style).toBeUndefined();
  expect(view.root.findByType(styles.LocalizationRow).props.style).toBeUndefined();
  expect(view.root.findAllByType(styles.LocalizationAction)).toHaveLength(1);
});


test.each([true,false])('reconfirmation returns Home only when the selected catalogue is installed=%s', async installed => {
  mockOnboarded = true;
  jest.mocked(canUseSelectedCatalogue).mockResolvedValue(installed);
  jest.mocked(checkCountryAppAvailability).mockResolvedValue(null);
  await act(async () => view.update(<ThemeProvider theme={appTheme}><Confirmation route={{}} navigation={mockNavigation as any} /></ThemeProvider>));
  await press('localization-confirm');
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)![2]!;
  await act(async () => {await buttons[0].onPress!();});
  expect(canUseSelectedCatalogue).toHaveBeenCalled();
  if (installed) expect(mockNavigation.reset).toHaveBeenCalledWith({index:0,routes:[{name:'HomeDrawerNavigator'}]});
  else {
    expect(mockNavigation.reset).not.toHaveBeenCalled();
    expect(mockNavigation.navigate).toHaveBeenCalledWith('LoadingScreen',expect.objectContaining({prevPage:'CountryLangChange'}));
  }
});
