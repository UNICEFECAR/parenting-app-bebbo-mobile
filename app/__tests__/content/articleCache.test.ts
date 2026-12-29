import {dataRealmCommon} from '../../database/dbquery/dataRealmCommon';
import {ArticleEntitySchema} from '../../database/schema/ArticleSchema';
jest.mock('../../instances', () => ({appConfig: {isArticlePinned: '1'}}));
jest.mock('../../database/config/dataDbConfig', () => ({openDataRealm: jest.fn(), deleteDataRealm: jest.fn()}));
let rows: any[];
let realm: any;
beforeEach(() => {
  rows = [{id: 1, title: 'Old content', isarticle_pinned: ''}];
  realm = {
    write: (work: () => void) => work(),
    delete: jest.fn(),
    objects: () => ({filtered: (query: string) => rows.filter(row => query.includes(String(row.id)))}),
    objectForPrimaryKey: (_schema: string, id: number) => rows.find(row => row.id === id),
    create: (_schema: string, record: any) => {const i = rows.findIndex(row => row.id === record.id); if (i < 0) rows.push({...record}); else rows[i] = {...rows[i], ...record};},
  };
  dataRealmCommon.realm = realm;
});
afterEach(() => {dataRealmCommon.realm = undefined;});

test('pinning an existing article also refreshes its downloaded content', async () => {
  await dataRealmCommon.createArticles(ArticleEntitySchema, [{id: 1, title: 'Updated content'}], '1');
  expect(rows[0]).toMatchObject({id: 1, title: 'Updated content', isarticle_pinned: '1'});
});

test('cache writes return a usable completion result', async () => {
  await expect(dataRealmCommon.createArticles(ArticleEntitySchema, [{id: 2, title: 'New'}], '')).resolves.toBe('success');
});

test('refreshing regular content retains an existing pinned flag', async () => {
  rows[0].isarticle_pinned = '1';
  await dataRealmCommon.createArticles(ArticleEntitySchema, [{id: 1, title: 'Fresh regular result'}], '');
  expect(rows[0]).toMatchObject({id: 1, title: 'Fresh regular result', isarticle_pinned: '1'});
});

test('a failed insert rolls back the whole downloaded article batch', async () => {
  realm.write = (work: () => void) => {
    const before = JSON.parse(JSON.stringify(rows));
    try {return work();} catch (error) {rows = before; throw error;}
  };
  const failure = new Error('Invalid record for /private/caregiver-name.realm');
  const logged = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  const create = realm.create;
  realm.create = (schema: string, row: any) => {
    if (row.id === 3) throw failure;
    return create(schema, row);
  };
  try {
    await expect(dataRealmCommon.createArticles(ArticleEntitySchema, [{id: 2, title: 'Valid'}, {id: 3, title: 'Bad'}], '')).resolves.toBe('fail');
    expect(rows).toEqual([{id: 1, title: 'Old content', isarticle_pinned: ''}]);
    expect(logged).toHaveBeenCalledTimes(1);
    const detail = logged.mock.calls[0][1] as Error;
    expect(detail.message).toBe('Application operation failed');
    expect(detail.stack).not.toContain('/private/caregiver-name.realm');
  } finally { logged.mockRestore(); }
});

test.each(['regular', 'reference', 'archive'])('%s cache confirms completion outside the Realm transaction callback', async kind => {
  const result = kind === 'regular'
    ? await dataRealmCommon.create(ArticleEntitySchema, [])
    : kind === 'reference'
      ? await dataRealmCommon.createStandardDev({weight_for_height: [], height_for_age: []} as any)
      : await dataRealmCommon.deleteDeltaData('VideoArticles', 'Articles', 'Activities', 'FAQs', {});
  expect(result).toBe('success');
});

test('unavailable storage is not reported as a successful cache update', async () => {
  dataRealmCommon.realm = undefined;
  await expect(dataRealmCommon.createArticles(ArticleEntitySchema, [{id: 1}], '')).resolves.toBe('fail');
});

test('archive cleanup deletes integer primary keys in every content collection, including numeric string IDs', async () => {
  const groups: Record<string, any[]> = {
    Articles: [{id: 58331}, {id: 1761}, {id: 99}],
    Activities: [{id: 10}], VideoArticles: [{id: 20}], FAQs: [{id: 30}],
  };
  realm.objectForPrimaryKey = jest.fn((schema: string, id: number) => groups[schema].find(row => row.id === id));
  realm.delete = (record: any) => {
    for (const key of Object.keys(groups)) groups[key] = groups[key].filter(row => row !== record);
  };
  realm.objects = jest.fn(() => {throw new Error('Archive cleanup must use typed primary keys');});
  const archive = {article: [58331, '1761', 999], activities: [10], video_article: ['20'], faq: [30]};
  await expect(dataRealmCommon.deleteDeltaData('VideoArticles', 'Articles', 'Activities', 'FAQs', archive)).resolves.toBe('success');
  expect(groups).toEqual({Articles: [{id: 99}], Activities: [], VideoArticles: [], FAQs: []});
  expect(realm.objectForPrimaryKey).toHaveBeenCalledWith('Articles', 1761);
  expect(realm.objects).not.toHaveBeenCalled();
});

test.each([null, {article: ['bad-id']}, {article: null, faq: {id: 30}}])('invalid archive data is retriable (%j)', async archive => {
  const logged = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  try {
    await expect(dataRealmCommon.deleteDeltaData('VideoArticles', 'Articles', 'Activities', 'FAQs', archive)).resolves.toBe('error');
  } finally {logged.mockRestore();}
});

test('changing content country/language preserves caregiver settings and pending analytics', async () => {
  const groups: Record<string, any[]> = {
    ConfigSettings: [{key: 'userName', value: 'Caregiver'}, {key: 'currentActiveChildId', value: 'saved'}],
    Event: [{name: 'child_added', isSynchronized: false}],
    Articles: [{id: 1}], Country: [{CountryID: 'old'}],
  };
  realm.schema = Object.keys(groups).map(name => ({name}));
  realm.objects = (name: string) => groups[name];
  realm.delete = (records: any[]) => {for (const key of Object.keys(groups)) if (groups[key] === records) groups[key] = [];};
  realm.deleteAll = () => {for (const key of Object.keys(groups)) groups[key] = [];};
  expect(await dataRealmCommon.deleteAllAtOnce()).toBe('success');
  expect(groups.ConfigSettings).toHaveLength(2);
  expect(groups.Event).toHaveLength(1);
  expect(groups.Articles).toHaveLength(0);
  expect(groups.Country).toHaveLength(0);
});

test('accepts CMS empty formatted bodies and numeric strings in a fresh article',async()=>{
  await expect(dataRealmCommon.createArticles(ArticleEntitySchema,
    [{id:2,title:'Article',body:false,do_not_feature:'1'}],'')).resolves.toBe('success');
  expect(rows[1]).toMatchObject({id:2,body:'',do_not_feature:1});
  expect(ArticleEntitySchema.properties.licensed).toMatchObject({type:'int',default:0});
  expect(ArticleEntitySchema.properties.mandatory).toMatchObject({type:'int',default:0});
});

test.each([
  [false, 0], [true, 1], ['0', 0], ['1', 1], [0, 0], [1, 1],
])('normalises CMS checkbox %p to integer %p before the Realm write', async (flag, expected) => {
  const create = realm.create;
  realm.create = (schema: string, record: any) => {
    if (!Number.isInteger(record.do_not_feature)) throw new Error('Expected integer do_not_feature');
    return create(schema, record);
  };
  await expect(dataRealmCommon.createArticles(ArticleEntitySchema,
    [{id: 7716, title: 'Article', do_not_feature: flag}], '')).resolves.toBe('success');
  expect(rows.find(row => row.id === 7716)?.do_not_feature).toBe(expected);
});

test('Babuni boolean checkbox records do not roll back the rest of a downloaded batch', async () => {
  const create = realm.create;
  realm.create = (schema: string, record: any) => {
    if (!Number.isInteger(record.do_not_feature)) throw new Error('Expected integer do_not_feature');
    return create(schema, record);
  };
  const records = [
    {id: 2, title: 'Regular article', do_not_feature: '1'},
    {id: 7716, title: 'Article', do_not_feature: false},
    {id: 7721, title: 'Article', do_not_feature: false},
  ];
  await expect(dataRealmCommon.createArticles(ArticleEntitySchema, records, '')).resolves.toBe('success');
  expect(rows.map(row => row.id)).toEqual([1, 2, 7716, 7721]);
  expect(rows.slice(1).map(row => row.do_not_feature)).toEqual([1, 0, 0]);
  expect(records[1].do_not_feature).toBe(false);
});

test('bundled articles receive required defaults without changing existing CMS opt-outs on partial refresh', async () => {
  rows[0] = {...rows[0], do_not_feature: 1, meta_keywords: 'existing keywords'};
  const create = realm.create;
  realm.create = (schema: string, record: any) => {
    if (!Number.isInteger(record.do_not_feature) || typeof record.meta_keywords !== 'string') {
      throw new Error('Missing required article fields');
    }
    return create(schema, record);
  };
  await expect(dataRealmCommon.createArticles(ArticleEntitySchema,
    [{id: 1, title: 'Partial refresh'}, {id: 331, title: 'Bundled article'}], '')).resolves.toBe('success');
  expect(rows[0]).toMatchObject({do_not_feature: 1, meta_keywords: 'existing keywords'});
  expect(rows[1]).toMatchObject({do_not_feature: 0, meta_keywords: ''});
});


describe('atomic full content replacement', () => {
 let groups: Record<string, any[]>;
 beforeEach(() => {
  groups = {ArticleEntity: [{id: 9001, title: 'Downloaded article', do_not_feature: 0}],
   Activities: [{id: 9002, title: 'Downloaded game'}], ConfigSettings: [{key: 'userName', value: 'Saved caregiver'}]};
  realm.objects = (name: string) => {
   const values: any = groups[name] ?? [];
   values.filtered = (_query: string, key: string) => values.filter((row: any) => row.key === key);
   return values;
  };
  realm.delete = (records: any[]) => {for (const name of Object.keys(groups)) groups[name] = groups[name].filter(row => !records.includes(row));};
  realm.objectForPrimaryKey = (name: string, id: number) => groups[name]?.find(row => row.id === id);
  realm.create = (name: string, record: any) => {
   if (record.id === 666) throw new Error('Invalid downloaded record');
   (groups[name] ??= []).push({...record});
  };
  realm.write = (work: () => void) => {
   const before = JSON.parse(JSON.stringify(groups));
   try {work();} catch (error) {groups = before; throw error;}
  };
 });
 test('successful replacement removes stale content and preserves caregiver settings', async () => {
  await expect(dataRealmCommon.replaceContent([
   {schema: ArticleEntitySchema, records: [{id: 1, title: 'New article', do_not_feature: 0}], articleRelation: ''},
   {schema: {name: 'Activities', properties: {}}, records: [{id: 2}], articleRelation: ''},
  ])).resolves.toBe('success');
  expect(groups.ArticleEntity.map(row => row.id)).toEqual([1]);
  expect(groups.Activities.map(row => row.id)).toEqual([2]);
  expect(groups.ConfigSettings).toEqual([{key: 'userName', value: 'Saved caregiver'}]);
 });
 test('failure in a later table rolls back all earlier replacements', async () => {
  const before = JSON.parse(JSON.stringify(groups));
  const logged = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
   await expect(dataRealmCommon.replaceContent([
    {schema: ArticleEntitySchema, records: [{id: 1}], articleRelation: ''},
    {schema: {name: 'Activities', properties: {}}, records: [{id: 666}], articleRelation: ''},
   ])).resolves.toBe('fail');
   expect(groups).toEqual(before);
  } finally {logged.mockRestore();}
 });
 test('malformed replacement does not enter a write transaction', async () => {
  const logged = jest.spyOn(console, 'error').mockImplementation(() => {});
  const write = jest.spyOn(realm, 'write');
  try {
   await expect(dataRealmCommon.replaceContent([{schema: ArticleEntitySchema, records: {}, articleRelation: ''}])).resolves.toBe('fail');
   expect(write).not.toHaveBeenCalled();
   expect(groups.ArticleEntity[0].id).toBe(9001);
  } finally {logged.mockRestore();}
 });
 test.each([false,true])('catalogue identity and rows commit together, including rollback on metadata failure=%s', async fails => {
  const create = realm.create;
  realm.create = (name: string, value: any) => {if (fails && value.key === '__content_catalogue_v1') throw new Error('metadata write failed'); return create(name,value);};
  const logged = jest.spyOn(console,'error').mockImplementation(()=>{});
  try {
   const identity = {countryId:141,languageCode:'ro-ro',operationId:'one'};
   expect(await dataRealmCommon.replaceContent([{schema:ArticleEntitySchema,records:[{id:4}],articleRelation:''}],identity)).toBe(fails?'fail':'success');
   expect(groups.ArticleEntity.map(row=>row.id)).toEqual(fails?[9001]:[4]);
   const marker = groups.ConfigSettings.find(row=>row.key==='__content_catalogue_v1');
   if (fails) expect(marker).toBeUndefined(); else expect(JSON.parse(marker.value)).toEqual(identity);
  } finally {logged.mockRestore();}
 });
 test.each([{}, {weight_for_height:[{id:1}],height_for_age:{}}, {weight_for_height:null,height_for_age:[]}])('malformed growth references leave both collections untouched (%j)', async records => {
  groups.StandardDevWeightForHeight = [{id:20}]; groups.StandardDevHeightForAge = [{id:30}];
  const before = JSON.stringify(groups);
  expect(await dataRealmCommon.createStandardDev(records as any)).toBe('fail');
  expect(JSON.stringify(groups)).toBe(before);
 });

});

 test.each(['empty-partner'])('incomplete growth %s is rejected before changing stored references',async fault=>{
  const {standardDevData}=require('../../instances/bebbo/assets/offlinecontent/standardDevData');
  const data=JSON.parse(JSON.stringify(standardDevData['ro-ro'][0]));
  if(fault==='guidance')delete data.weight_for_height[0].goodText;else data.height_for_age=[];
  const write=jest.spyOn(realm,'write');
  const logged=jest.spyOn(console,'error').mockImplementation(()=>{});
  try {
    expect(await dataRealmCommon.createStandardDev(data)).toBe('fail');
    expect(write).not.toHaveBeenCalled();
  } finally {logged.mockRestore();}
 });
