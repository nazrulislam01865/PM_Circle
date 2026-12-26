/** Lists every fixed text of the translated screens in resources/js/i18n/messages.json (text => where it is shown). */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { inScope } from './scope.mjs';
import { transform } from './transform.mjs';

const root = fileURLToPath(new URL('../../resources/js', import.meta.url));
const messages = new Map();
let files = 0;
for (const name of readdirSync(root, { recursive: true })) {
    const file = path.join(root, name).replaceAll('\\', '/');
    if (!inScope(file)) continue;
    files++;
    const screen = path.basename(file).replace(/\.tsx?$/, '');
    transform(readFileSync(file, 'utf8'), file, { collect: (text, where) => { if (!messages.has(text)) messages.set(text, `${where}, ${screen}`); } });
}
const sorted = Object.fromEntries([...messages].sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(path.join(root, 'i18n/messages.json'), `${JSON.stringify(sorted, null, 4)}\n`);
console.log(`${messages.size} texts in ${files} files`);
