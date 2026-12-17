import { existsSync, readdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';

// Copy every application's flap-sets.json into its demo folder as an ES module, so the demos load
// their drums without a fetch. applications/<app>/ pairs with docs/public/demo/<app>/.
// Resolve from this file so generation is independent of the caller's cwd.
const applications = new URL('../../applications/', import.meta.url);
const demos = new URL('../public/demo/', import.meta.url);

for (const entry of readdirSync(applications, { withFileTypes: true })) {
  const app = entry.name;
  const source = new URL(app + '/flap-sets/flap-sets.json', applications);
  if (!entry.isDirectory() || !existsSync(source) || !existsSync(new URL(app + '/', demos))) continue;
  const data = JSON.parse(await readFile(source, 'utf8'));
  await writeFile(new URL(app + '/flap-sets.generated.js', demos),
    '// Generated from applications/' + app + '/flap-sets/flap-sets.json; do not edit.\n'
    + 'export default ' + JSON.stringify(data, null, 2) + ';\n');
}
