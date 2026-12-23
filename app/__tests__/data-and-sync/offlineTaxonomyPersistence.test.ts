import {getDataToStore, getAllDataOnRetryToStore} from '../../assets/translations/appOfflineData/getDataToStore';
import {dataRealmCommon} from '../../database/dbquery/dataRealmCommon';
import {TaxonomySchema} from '../../database/schema/TaxonomySchema';

jest.mock('../../instances', () => ({appConfig: {apiConfig: {articles: 'articles'}}, articledata: {uk: []}}));
jest.mock('../../database/dbquery/dataRealmCommon', () => ({dataRealmCommon: {
  getData: jest.fn(), create: jest.fn(),
}}));
jest.mock('../../redux/reducers/articlesSlice', () => ({setAllArticleData: (payload: any) => ({type: 'articles', payload})}));
jest.mock('../../redux/reducers/utilsSlice', () => ({}));
jest.mock('../../redux/reducers/localizationSlice', () => ({}));

test('offline taxonomy persists as a row and subsequent reads use the stored metadata', async () => {
  let stored: any[] = [];
  jest.mocked(dataRealmCommon.getData).mockImplementation(async () => JSON.parse(JSON.stringify(stored)));
  jest.mocked(dataRealmCommon.create).mockImplementation(async (_schema, records: any[]) => {
    // Match the shared writer's array contract, including its old silent no-op.
    if (records?.length) stored = JSON.parse(JSON.stringify(records));
    return 'success';
  });
  const taxonomy = {child_age: [{id: 900, days_from: 0, days_to: 30}]};
  const deviation = {weight_for_height: [], height_for_age: []};
  const bundle = {en: [{langCode: 'en', allData: taxonomy, standardDevData: {standard_deviation: deviation}}]};
  const dispatch = jest.fn();
  const action = (payload: any) => ({type: 'taxonomy', payload});
  const result = await getDataToStore('en', dispatch, TaxonomySchema, {}, bundle, action);
  expect(stored).toEqual([{langCode: 'en', allData: JSON.stringify(taxonomy), standardDevData: JSON.stringify(deviation)}]);
  expect(result).toEqual(stored);
  expect(dispatch).toHaveBeenLastCalledWith(action(stored));
  // A later offline load must use saved metadata rather than a bundled fallback.
  await expect(getDataToStore('en', dispatch, TaxonomySchema, {}, {}, action)).resolves.toEqual(stored);
  expect(dataRealmCommon.create).toHaveBeenCalledTimes(1);
});


test('restart recovery refreshes article selectors from Realm without an active child', async () => {
  const targetArticles = [{id: 331, title: 'Ukrainian article'}];
  jest.mocked(dataRealmCommon.getData).mockResolvedValue(targetArticles);
  const dispatch = jest.fn();
  await getAllDataOnRetryToStore('articles', 'uk', dispatch, 'CountryLangChange');
  expect(dispatch).toHaveBeenCalledWith({type: 'articles', payload: targetArticles});
});
