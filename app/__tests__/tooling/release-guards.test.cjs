const cleanups = [];
afterEach(() => { while (cleanups.length) cleanups.pop()(); });
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {verifyManifest} = require('../../../scripts/vector-assets.cjs');
const {flavourCacheVersion} = require('../../../scripts/flavour-cache.cjs');

test('Metro cannot share cached transforms across flavours or changed environment files', () => {
  const original = flavourCacheVersion('bebbo', 'key=value');
  assert.equal(original, flavourCacheVersion('bebbo', 'key=value'));
  assert.notEqual(original, flavourCacheVersion('reraiUmntwana', 'key=value'));
  assert.notEqual(original, flavourCacheVersion('bebbo', 'key=changed'));
});

test('native resource verification rejects missing, altered and out-of-date assets', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bebbo-resource-test-'));
  cleanups.push(() => fs.rmSync(directory, {recursive: true, force: true}));
  const file = path.join(directory, 'rerai.xml');
  fs.writeFileSync(file, 'green-logo');
  const hash = crypto.createHash('sha256').update('green-logo').digest('hex');
  const manifest = {fingerprint: 'source', files: {'rerai.xml': hash}};
  assert.doesNotThrow(() => verifyManifest(directory, manifest, 'source'));
  assert.throws(() => verifyManifest(directory, manifest, 'changed'), /SVG sources changed/);
  fs.writeFileSync(file, 'different-logo');
  assert.throws(() => verifyManifest(directory, manifest, 'source'), /Missing or stale/);
  fs.unlinkSync(file);
  assert.throws(() => verifyManifest(directory, manifest, 'source'), /Missing or stale/);
});

// A reset onboarding flag is recoverable cache state, not authority to delete
// local caregiver records. Keep this boundary across both localisation paths.
test('country/language setup never automatically deletes child profiles', () => {
  for (const screen of ['CountrySelection', 'LanguageSelection']) {
    const source = fs.readFileSync(path.join(__dirname, '../../screens/localization', screen + '.tsx'), 'utf8');
    assert.doesNotMatch(source, /userRealmCommon\.(deleteBy|deleteAllAtOnce|deleteAll|deleteChild)/);
    assert.doesNotMatch(source, /isMigrated\s*==\s*false/);
  }
});

test('vector verification exits unsuccessfully if the asset collector never finishes', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bebbo-incomplete-assets-'));
  cleanups.push(() => fs.rmSync(directory, {recursive: true, force: true}));
  const collector = require.resolve('../../../scripts/collect-vector-assets.cjs');
  const preload = path.join(directory, 'preload.cjs');
  // A pending promise with no live I/O handles otherwise allows Node to exit successfully.
  fs.writeFileSync(preload, `require.cache[${JSON.stringify(collector)}] = {exports: {collectAssets: () => new Promise(() => {})}};`);
  const result = require('node:child_process').spawnSync(process.execPath,
    ['--require', preload, require.resolve('../../../scripts/vector-assets.cjs')], {
      env: {...process.env, FLAVOR: 'foleja', BUNDLE_PLATFORM: 'ios'}, encoding: 'utf8',
    });
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr, '');
  assert.doesNotMatch(result.stdout, /referenced vectors verified/);
});

test('countries can disable archive symbol uploads without Firebase files or credentials', () => {
  const env = {...process.env, BEBBO_SKIP_CRASHLYTICS_UPLOAD: 'YES', CODE_SIGNING_ALLOWED: 'YES'};
  delete env.ARCHIVE_PATH;
  delete env.SRCROOT;
  const result = require('node:child_process').spawnSync('bash',
    [path.join(__dirname, '../../../scripts/ios-archive-symbols.sh'), 'App.app'],
    {env, encoding: 'utf8'});
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Skipping Firebase symbol upload by target configuration/);
});
