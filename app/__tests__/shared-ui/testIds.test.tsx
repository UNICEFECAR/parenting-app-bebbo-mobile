import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {ThemeProvider} from 'styled-components/native';
import CountryItem from '../../components/CountryItem';
import LanguageItem from '../../components/LanguageItem';
import ToggleRadios from '../../components/ToggleRadios';
import ToggleRadiosBgColor from '../../components/ToggleRadiosBgColor';
import DatePickerField from '../../screens/vaccination/DatePickerField';
import TimePickerField from '../../screens/vaccination/TimePickerField';
import {appTheme} from '../../instances/bebbo/styles/theme';

jest.mock('../../components/shared/Icon', () => ({
  __esModule: true,
  default: require('react-native').View,
  IconViewBorder: require('react-native').View,
}));
jest.mock('../../services/Utils', () => ({formatStringDate: String, formatStringTime: String}));
jest.mock('@react-native-community/datetimepicker', () => require('react-native').View);
jest.mock('react-native-modal-datetime-picker', () => require('react-native').View);

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let view: TestRenderer.ReactTestRenderer;
afterEach(() => {if (view) act(() => view.unmount());});

function nativeIds(): string[] {
  return view.root.findAll(node => typeof node.type === 'string' && typeof node.props.testID === 'string')
    .map(node => node.props.testID);
}
function render(children: React.ReactNode) {
  const tree = <ThemeProvider theme={appTheme}>{children}</ThemeProvider>;
  act(() => {if (view) view.update(tree); else view = TestRenderer.create(tree);});
}
beforeEach(() => {view = undefined as unknown as TestRenderer.ReactTestRenderer;});

test('country and language selectors survive reordering and translated labels', () => {
  const chooseCountry = jest.fn();
  const chooseLanguage = jest.fn();
  const countries = [{CountryID: 1, name: 'One'}, {CountryID: 2, name: 'Two'}];
  const languages = [{languageCode: 'en', displayName: 'English'}, {languageCode: 'ar', displayName: 'Arabic'}];
  const tree = (reverse: boolean) => <>
    {(reverse ? [...countries].reverse() : countries).map(item => (
      <CountryItem key={item.CountryID} item={{...item, name: reverse ? 'Translated' : item.name}}
        currentItem={countries[0]} setCountry={chooseCountry} />
    ))}
    {(reverse ? [...languages].reverse() : languages).map(item => (
      <LanguageItem key={item.languageCode} item={{...item, displayName: reverse ? 'Translated' : item.displayName}}
        currentItem={languages[0]} setLanguage={chooseLanguage} />
    ))}
  </>;
  render(tree(false));
  const ids = nativeIds().sort();
  expect(ids).toEqual(['country-1', 'country-2', 'language-ar', 'language-en']);
  render(tree(true));
  expect(nativeIds().sort()).toEqual(ids);
  act(() => view.root.findAll(node => node.props.testID === 'country-2' && typeof node.props.onPress === 'function')[0].props.onPress());
  expect(chooseCountry).toHaveBeenCalledWith(expect.objectContaining({CountryID: 2}));
});

test.each([ToggleRadios, ToggleRadiosBgColor])('reused radio groups expose unique native IDs independent of labels/order', Radios => {
  const options = [{id: 'yes', title: 'Yes'}, {id: 'no', title: 'No'}];
  const selected = jest.fn();
  const tree = (items: typeof options) => <>
    <Radios testID="vaccinated" options={items} getCheckedItem={selected} />
    <Radios testID="measured" options={items} getCheckedItem={selected} />
  </>;
  render(tree(options));
  const ids = nativeIds().sort();
  expect(ids).toEqual(['measured-no', 'measured-yes', 'vaccinated-no', 'vaccinated-yes']);
  render(tree([...options].reverse().map(item => ({...item, title: 'Translated'}))));
  expect(nativeIds().sort()).toEqual(ids);
  act(() => view.root.findAll(node => node.props.testID === 'vaccinated-yes' && typeof node.props.onPress === 'function')[0].props.onPress());
  expect(selected).toHaveBeenCalledWith(expect.objectContaining({id: 'yes'}));
});

test('reminder field IDs reach the native date/time launchers, including follow-up fields', () => {
  const press = jest.fn();
  const props = {value: null, placeholder: 'Choose', locale: 'en', showPicker: false,
    iosVisible: false, onPress: press, onAndroidChange: jest.fn(), onIOSConfirm: jest.fn(), onIOSCancel: jest.fn()};
  render(<>
    <DatePickerField {...props} testID="reminder-date" />
    <TimePickerField {...props} testID="reminder-time" />
    <DatePickerField {...props} testID="reminder-followup-date" />
    <TimePickerField {...props} testID="reminder-followup-time" />
  </>);
  expect(nativeIds().sort()).toEqual(['reminder-date', 'reminder-followup-date', 'reminder-followup-time', 'reminder-time']);
  act(() => view.root.findAll(node => node.props.testID === 'reminder-followup-date' && typeof node.props.onPress === 'function')[0].props.onPress());
  expect(press).toHaveBeenCalledTimes(1);
});
