import {normaliseTaxonomyContent, recoverTaxonomySnapshot} from '../../services/taxonomyRecovery';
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
