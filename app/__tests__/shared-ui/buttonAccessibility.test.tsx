import {createInstance} from 'i18next';
import {accessibilityLabel} from '../../components/shared/accessibilityLabels';
import BurgerIcon from '../../components/shared/BurgerIcon';
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import {ThemeProvider} from 'styled-components/native';
import {ButtonPrimary, ButtonWithBorder, ButtonLinkPress, ButtonDelPress} from '../../components/shared/ButtonGlobal';
import {ButtonviewClick} from '../../components/shared/ButtonView';
import {appTheme} from '../../instances/bebbo/styles/theme';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({dispatch: mockNavigate}),
  DrawerActions: {toggleDrawer: () => ({type: 'TOGGLE_DRAWER'})},
}));
jest.mock('react-i18next', () => ({useTranslation: () => ({t: (_key: string, options: {defaultValue: string}) => options.defaultValue})}));
jest.mock('@react-native-vector-icons/fontello', () => ({
  __esModule: true, default: () => require('react-native').Text,
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let renderer: TestRenderer.ReactTestRenderer | undefined;
afterEach(() => {if (renderer) act(() => renderer!.unmount()); renderer = undefined;});
test.each([ButtonPrimary, ButtonWithBorder, ButtonLinkPress, ButtonDelPress, ButtonviewClick])('shared action exposes its role and changing disabled state', Button => {
  const press = jest.fn();
  const tree = (disabled: boolean) => <ThemeProvider theme={appTheme}><Button onPress={press} disabled={disabled} accessibilityState={{busy: true}}><Text>Action</Text></Button></ThemeProvider>;
  act(() => {renderer = TestRenderer.create(tree(true));});
  expect((renderer!.toJSON() as TestRenderer.ReactTestRendererJSON).props).toMatchObject({accessibilityRole: 'button', accessibilityState: {busy: true, disabled: true}});
  act(() => renderer!.update(tree(false)));
  expect((renderer!.toJSON() as TestRenderer.ReactTestRendererJSON).props.accessibilityState).toMatchObject({busy: true, disabled: false});
});
test('explicit roles and other caller state remain available for specialised controls', () => {
  act(() => {renderer = TestRenderer.create(<ThemeProvider theme={appTheme}><ButtonPrimary accessibilityRole="tab" accessibilityState={{selected: true}}><Text>Tab</Text></ButtonPrimary></ThemeProvider>);});
  expect((renderer!.toJSON() as TestRenderer.ReactTestRendererJSON).props).toMatchObject({accessibilityRole: 'tab', accessibilityState: {selected: true}});
});

test('missing locale keys fall back to English and interpolate child names', async () => {
  const i18n = createInstance();
  await i18n.init({lng: 'uz', fallbackLng: false, resources: {uz: {translation: {}}}});
  expect(accessibilityLabel(i18n.t, 'a11yEditChild', {name: 'Ali'})).toBe('Edit child profile: Ali');
  expect(accessibilityLabel(i18n.t, 'a11yOpenMenu')).toBe('Open menu');
  i18n.addResource('uz', 'translation', 'a11yEditChild', 'Profilni tahrirlash: {{name}}');
  expect(accessibilityLabel(i18n.t, 'a11yEditChild', {name: 'Ali'})).toBe('Profilni tahrirlash: Ali');
});

test('menu icon exposes a readable button name, hides its glyph and retains its action', () => {
  act(() => {renderer = TestRenderer.create(<ThemeProvider theme={appTheme}><BurgerIcon /></ThemeProvider>);});
  const button = renderer!.root.findAll(node => typeof node.type === 'string' && node.props.testID === 'header-drawer-open')[0];
  expect(button.props).toMatchObject({accessibilityLabel: 'Open menu', accessibilityRole: 'button'});
  const glyph = renderer!.root.findByType(Text);
  expect(glyph.props).toMatchObject({accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no'});
  act(() => renderer!.root.findAll(node => node.props.testID === 'header-drawer-open' && typeof node.props.onPress === 'function')[0].props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith({type: 'TOGGLE_DRAWER'});
});
