import fs from 'node:fs'; import path from 'node:path';
const root = process.cwd();
const src = fs.readFileSync(path.join(root, 'tests', 'guest.e2e.mjs'), 'utf8');
const start = src.indexOf('const HTML = `') + 'const HTML = `'.length;
const end = src.indexOf('`;', start);
const html = src.slice(start, end);
fs.mkdirSync(path.join(root, 'tests', 'fixtures'), { recursive: true });
fs.writeFileSync(path.join(root, 'tests', 'fixtures', 'northstar.html'), html);
console.log('wrote fixture', html.length);