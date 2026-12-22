// Inspect the release graph, including embedded translations and configuration.
// The shared English fallback is approved; other edition resources stay isolated.
const fs = require('node:fs');
const [flavour, file] = process.argv.slice(2);
const owners = new Set();
let sharedEnglish = false;
function inspect(map) {
  for (const source of map.sources || []) {
    const normalised = source.replaceAll('\\', '/');
    const match = normalised.match(/(?:^|\/)app\/instances\/([^/]+)\//);
    if (!match) continue;
    if (match[1] !== flavour && /(?:^|\/)app\/instances\/bebbo\/assets\/locale\/en\.ts$/.test(normalised)) {
      sharedEnglish = true;
      continue;
    }
    owners.add(match[1]);
  }
  for (const section of map.sections || []) inspect(section.map);
}
inspect(JSON.parse(fs.readFileSync(file, 'utf8')));
if (owners.size !== 1 || !owners.has(flavour)) {
  throw new Error('Expected ' + flavour + ' modules only, found: ' + [...owners].join(', '));
}
console.log('Release graph contains only the selected instance: ' + flavour +
  (sharedEnglish ? ' and the approved shared English fallback' : ''));
