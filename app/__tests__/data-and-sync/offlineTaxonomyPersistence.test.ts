import {getDataToStore, getAllDataOnRetryToStore} from '../../assets/translations/appOfflineData/getDataToStore';
import {dataRealmCommon} from '../../database/dbquery/dataRealmCommon';
import {TaxonomySchema} from '../../database/schema/TaxonomySchema';

jest.mock('../../instances', () => ({appConfig: {apiConfig: {articles: 'articles'}}, articledata: {uk: []}}));
jest.mock('../../database/dbquery/dataRealmCommon', () => ({dataRealmCommon: {
  getData: jest.fn(), create: jest.fn(), createStandardDev: jest.fn(), openRealm: jest.fn(),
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

 test('filling missing height references preserves downloaded weight guidance',async()=>{
  const {standardDevData}=require('../../instances/bebbo/assets/offlinecontent/standardDevData');
  const {StandardDevWeightForHeightSchema:W}=require('../../database/schema/StandardDevWeightForHeightSchema');
  const {StandardDevHeightForAgeSchema:H}=require('../../database/schema/StandardDevHeightForAgeSchema');
  let weight=JSON.parse(JSON.stringify(standardDevData['ro-ro'][0].weight_for_height));
  weight[0].goodText.text='Downloaded guidance';let height:any[]=[];
  jest.mocked(dataRealmCommon.getData).mockImplementation(async schema=>schema.name===W.name?weight:height);
  jest.mocked(dataRealmCommon.createStandardDev).mockImplementation(async data=>{weight=data.weight_for_height as any[];height=data.height_for_age as any[];return 'success';});
  await getDataToStore('ro-ro',jest.fn(),H,{},standardDevData,jest.fn());
  expect(weight[0].goodText.text).toBe('Downloaded guidance');expect(height.length).toBeGreaterThan(0);
 });
 test('committed recovery reads Realm directly, preserving legitimate empty tables without installing a bundle',async()=>{
  const {ArticleEntitySchema}=require('../../database/schema/ArticleSchema');
  const objects=jest.fn(()=>[]);
  jest.mocked(dataRealmCommon.openRealm).mockResolvedValue({objects} as any);
  const dispatch=jest.fn();const action=(payload:any)=>({type:'articles',payload});
  jest.mocked(dataRealmCommon.create).mockClear();
  await expect(getDataToStore('uk',dispatch,ArticleEntitySchema,{}, {uk:[{id:331}]},action,undefined,undefined,true)).resolves.toEqual([]);
  expect(dispatch).toHaveBeenCalledWith({type:'articles',payload:[]});
  expect(dataRealmCommon.create).not.toHaveBeenCalled();
 });
 test('committed recovery does not acknowledge a failed Realm read',async()=>{
  jest.mocked(dataRealmCommon.openRealm).mockResolvedValue(null);
  await expect(getAllDataOnRetryToStore('articles','uk',jest.fn(),'CountryLangChange',undefined,true)).rejects.toThrow('storage unavailable');
 });
