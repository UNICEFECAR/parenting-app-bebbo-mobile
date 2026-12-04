import * as fs from 'node:fs';
import * as path from 'node:path';
import * as ts from 'typescript';

// Inspect source so every screen is checked, including conditional controls
// that would not appear in a single rendered component tree. Native dialogs
// and WebView HTML provide their own selectors.
const root = path.resolve(__dirname, '../../..');
const handlers = /^(onPress|onLongPress|onChangeText|onValueChange|onSelect|onSlidingComplete|onChangeValue)$/;
const scopedControls = /^(TextInput|TextInputML|SearchInput|MenuTrigger|ToggleRadios|ToggleRadiosBgColor|ShareFavButtons|Ruler)$/;

function missingTestIds(file: string, code: string): string[] {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true,
    /\.tsx?$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.JSX);
  const errors: string[] = [];
  function visit(node: ts.Node): void {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(source);
      const attrs = node.attributes.properties.filter(ts.isJsxAttribute);
      const interactive = attrs.some(attr => handlers.test(attr.name.getText(source)));
      // This adapter delegates to native buttons in ScrollingButtonMenu.js,
      // which are checked separately by the same scan.
      if ((interactive || scopedControls.test(tag)) && tag !== 'ScrollingButtonMenu') {
        const id = attrs.find(attr => attr.name.getText(source) === 'testID')?.initializer;
        const expression = id && ts.isJsxExpression(id) ? id.expression : id;
        const emptyLiteral = expression &&
          (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) &&
          !expression.text.trim();
        const absentValue = !expression || expression.kind === ts.SyntaxKind.NullKeyword ||
          (ts.isIdentifier(expression) && expression.text === 'undefined');
        if (emptyLiteral || absentValue) {
          const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
          errors.push(`${file}:${line} <${tag}> needs a testID`);
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return errors;
}

function appFiles(directory: string): string[] {
  return fs.readdirSync(path.join(root, directory), {withFileTypes: true}).flatMap(entry => {
    if (['__tests__', 'assets', 'instances'].includes(entry.name)) return [];
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return appFiles(file);
    return /\.[jt]sx?$/.test(file) && !file.endsWith('.d.ts') ? [file] : [];
  });
}

test('app-owned interactions and shared control scopes have test IDs', () => {
  const files = ['App.tsx', ...appFiles('app')];
  const missing = files.flatMap(file => missingTestIds(file, fs.readFileSync(path.join(root, file), 'utf8')));
  expect(missing).toEqual([]);
});

test.each([
  '<Pressable onPress={save} />',
  '<Text onLongPress={open} />',
  '<TextInput onChangeText={setName} testID="" />',
  '<Switch onValueChange={toggle} testID={" "} />',
  '<MenuTrigger testID={undefined} />',
  '<ToggleRadios testID={null} />',
])('flags missing or empty IDs: %s', code => {
  expect(missingTestIds('example.tsx', code)).toHaveLength(1);
});

test('accepts explicit IDs and dynamic record IDs without requiring IDs on layout', () => {
  const code = '<View><Pressable testID="save" onPress={save} />' +
    '<Pressable testID={`article-${item.id}`} onPress={open} /></View>';
  expect(missingTestIds('example.tsx', code)).toEqual([]);
});
