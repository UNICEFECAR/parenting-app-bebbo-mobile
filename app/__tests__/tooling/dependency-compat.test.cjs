const cleanups = [];
afterEach(() => { while (cleanups.length) cleanups.pop()(); });
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const babel = require('@babel/core');

test('the patched resolver resolves globbed roots with the maintained glob API', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bebbo-resolver-'));
  cleanups.push(() => fs.rmSync(directory, {recursive: true, force: true}));
  fs.mkdirSync(path.join(directory, 'packages/alpha'), {recursive: true});
  fs.writeFileSync(path.join(directory, 'packages/alpha/shared.js'), 'export default 1;');
  const result = babel.transformSync("import shared from 'shared';", {
    configFile: false, babelrc: false, cwd: directory, filename: path.join(directory, 'entry.js'),
    plugins: [[require.resolve('babel-plugin-module-resolver'), {root: [path.join(directory, 'packages/*')]}]],
  });
  assert.match(result.code, /\.\/packages\/alpha\/shared/);
});

test('application type/value imports avoid TypeScript reserved declaration-package namespace', () => {
  const result = babel.transformSync("import {CHILDREN_PATH} from '@app-types/types'; console.log(CHILDREN_PATH);", {
    filename: path.resolve('app/alias-check.ts'), envName: 'test',
  });
  assert.match(result.code, /(?:\.\.\/)?app\/types\/types|\.\/types\/types/);
  const config = fs.readFileSync('tsconfig.json', 'utf8');
  assert.match(config, /"@app-types\/\*"/);
  assert.doesNotMatch(config, /"@types\/\*"/);
});

test('patched HTML utilities preserve article rendering, selectors and SVG processing', () => {
  // Use Node's real package loader: Jest's native mocks must not conceal an
  // incompatible dependency override or a missing postinstall patch.
  const result = require('node:child_process').spawnSync(process.execPath, ['-e', `
    const assert = require('node:assert/strict');
    const {parseDocument} = require('htmlparser2');
    const dom = require('domutils');
    const html = '<h2>Title</h2><p>Hello <b>parent</b> &amp; child</p>';
    const document = parseDocument(html);
    assert.equal(dom.textContent(document), 'TitleHello parent & child');
    const matches = require('css-select').selectAll('p > b', document);
    assert.deepEqual(matches.map(node => dom.textContent(node)), ['parent']);
    assert.equal(dom.isTag(matches[0]), true);
    const $ = require('cheerio').load(html);
    assert.equal($('p > b:first').text(), 'parent');
    const {TRenderEngine} = require('@native-html/transient-render-engine');
    const tree = new TRenderEngine().buildTTree(html).toString();
    assert.match(tree, /tagName="h2"/);
    assert.match(tree, /data="parent"/);
    const svg = require('svgo').optimize('<svg xmlns="http://www.w3.org/2000/svg"><style>path{fill:red}</style><path d="M0 0h10v10z"/></svg>').data;
    assert.match(svg, /<path/);
    assert.match(svg, /(?:fill="red"|fill:red)/);
  `], {encoding: 'utf8', timeout: 10000});
  assert.equal(result.status, 0, result.stderr || result.error?.message);
});
