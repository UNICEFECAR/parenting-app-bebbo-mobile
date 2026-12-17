/**
 * @jest-environment node
 * @jest-environment-options {"customExportConditions": ["node", "node-addons"]}
 */
import reducer, {onLocalizationSelect} from '../../redux/reducers/localizationSlice';

test.each([{CountryID: 126}, {countryId: 126}])('confirming country and language commits the API country: %j', country => {
  const previous = {...reducer(undefined, {type: 'init'}), countryId: 125, countrySelectedId: 125};
  const next = reducer(previous, onLocalizationSelect({country, language: {languageCode: 'en', locale: 'en', luxonLocale: 'en', pluralShow: false}}));
  expect(next.countryId).toBe(126);
  expect(next.countrySelectedId).toBe(126);
});
