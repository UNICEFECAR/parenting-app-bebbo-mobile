import {normaliseTaxonomyContent, recoverTaxonomySnapshot, validateGrowthReferenceContent} from '../../services/taxonomyRecovery';
const valid = {relationship_to_parent: [{id: 1, unique_name: 'mother'}]};
test('valid cached taxonomy does not open storage or change metadata', async () => {
  const load = jest.fn();
  await expect(recoverTaxonomySnapshot(JSON.stringify(valid),load)).resolves.toEqual({data: valid,recovered:false});
  expect(load).not.toHaveBeenCalled();
});
test.each(['{"truncated":', 'null', '42', '[]'])('invalid persisted JSON is replaced only by valid loaded metadata (%s)', async value => {
  const load = jest.fn().mockResolvedValue(valid);
  await expect(recoverTaxonomySnapshot(value,load)).resolves.toEqual({data:valid,recovered:true});
  expect(load).toHaveBeenCalledTimes(1);
});
test('missing/corrupt fallback remains an explicit failure, without manufacturing metadata or deleting data', async () => {
  await expect(recoverTaxonomySnapshot('bad',async () => undefined)).rejects.toThrow('Invalid taxonomy cache');
});


test('numeric-keyed Drupal taxonomy lists are normalised without changing the source', () => {
  const input = {child_gender: {'40': {id:40, name:'Boy'}, '41':{id:41, name:'Girl'}}};
  expect(normaliseTaxonomyContent(input).child_gender).toEqual([{id:40,name:'Boy'},{id:41,name:'Girl'}]);
  expect(Array.isArray(input.child_gender)).toBe(false);
});
test.each([{id:40,name:'Boy'}, false, null, 'wrong', [42]])('malformed child_gender content is rejected before serialisation (%j)', child_gender => {
  expect(() => normaliseTaxonomyContent({child_gender})).toThrow('Invalid taxonomy collection');
});
test.each(['bebbo', 'bebboDev', 'babuni', 'foleja', 'bebboPacific', 'merhabaBebek', 'reraiUmntwana', 'wawamor'])(
  'valid existing taxonomy packs retain their values in %s', flavour => {
    const {taxonomydata} = require(`../../instances/${flavour}/assets/offlinecontent/taxonomies`);
    for (const rows of Object.values(taxonomydata) as any[]) for (const row of rows) {
      expect(normaliseTaxonomyContent(row.allData)).toEqual(row.allData);
    }
  },
);

 test('string gender IDs become integers without changing their source objects',()=>{
  const input={child_gender:[{id:'40',name:'Boy'},{id:'41',name:'Girl'}]};
  expect(normaliseTaxonomyContent(input,true).child_gender.map((g:any)=>g.id)).toEqual([40,41]);
  expect(input.child_gender[0].id).toBe('40');
 });
 test.each([{}, {child_gender:[]}])('languages requiring gender options reject missing options (%j)',data=>{
  expect(()=>normaliseTaxonomyContent(data,true)).toThrow('Missing child gender');
  expect(()=>normaliseTaxonomyContent(data,false)).not.toThrow();
 });
 test.each(['bebbo','bebboDev','babuni','foleja','bebboPacific','merhabaBebek','reraiUmntwana','wawamor'])('existing paired growth reference packs remain valid in %s',flavour=>{
  const {standardDevData}=require(`../../instances/${flavour}/assets/offlinecontent/standardDevData`);
  for(const rows of Object.values(standardDevData) as any[])for(const row of rows)expect(()=>validateGrowthReferenceContent(row,row)).not.toThrow();
 });

 test('Romanian reference updates cannot omit guidance required by the existing language pack',()=>{
  const {standardDevData}=require('../../instances/bebbo/assets/offlinecontent/standardDevData');
  const reference=standardDevData['ro-ro'][0];const data=JSON.parse(JSON.stringify(reference));
  delete data.weight_for_height[0].goodText;
  expect(()=>validateGrowthReferenceContent(data,reference)).toThrow('Incomplete growth reference guidance');
  expect(()=>validateGrowthReferenceContent({weight_for_height:[],height_for_age:[]},reference)).toThrow('Missing growth reference collections');
 });

test.each([
  [[{id:59, unique_name:'both'}]],
  [[{id:'0', unique_name:'boy'}, {id:'0', unique_name:'girl'}]],
  [[{id:40, unique_name:'boy'}, {id:40, unique_name:'girl'}]],
])('rejects unusable selectable gender options before replacement (%j)', child_gender => {
  expect(()=>normaliseTaxonomyContent({child_gender},true,['boy','girl'])).toThrow('Invalid selectable child gender');
});
test.each(['bebbo','bebboDev','babuni','foleja','bebboPacific','merhabaBebek','reraiUmntwana','wawamor'])(
  'required selectable genders accept every existing language pack in %s', flavour => {
    const {taxonomydata}=require(`../../instances/${flavour}/assets/offlinecontent/taxonomies`);
    for(const rows of Object.values(taxonomydata) as any[])for(const row of rows){
      const genders=row.allData.child_gender || [];
      const names=genders.map((g:any)=>g.unique_name);
      expect(normaliseTaxonomyContent(row.allData,Boolean(genders.length),names)).toEqual(row.allData);
    }
  },
);
