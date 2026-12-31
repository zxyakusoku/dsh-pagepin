import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const fail = (message) => { console.error('market index check failed: ' + message); process.exit(1); };

const pkg = readJson('package.json');
const index = readJson('market/index.json');
if (index.format !== 1) fail('format must be 1');
if (!Array.isArray(index.plugins) || index.plugins.length === 0) fail('plugins must be a non-empty array');
const plugin = index.plugins.find((entry) => entry.name === pkg.name);
if (!plugin) fail('plugin ' + pkg.name + ' is not listed');
if (!Array.isArray(plugin.versions) || plugin.versions.length === 0) fail('plugin has no versions');
const icon = plugin.icon;
if (typeof icon === 'string' && !icon.startsWith('data:') && !/^https?:\/\//.test(icon)) {
  const iconPath = path.resolve(root, 'market', icon);
  if (!fs.existsSync(iconPath)) fail('icon file not found: ' + iconPath);
}
for (const version of plugin.versions) {
  if (version.version !== pkg.version) fail('version ' + version.version + ' does not match package.json ' + pkg.version);
  if (!Number.isInteger(version.publishTimestamp) || version.publishTimestamp <= 0) fail('publishTimestamp must be a positive Unix timestamp');
  if (version.source?.type !== 'git') fail('this repository is published via git sources');
  if (!/^[0-9a-f]{40}$/.test(version.source.commit)) fail('source.commit must be a full 40-character SHA');
  if (version.source.url !== 'https://github.com/zxyakusoku/dsh-pagepin') fail('unexpected source.url');
  if (version.source.path !== undefined) fail('package is at repository root; remove source.path');
  if ((version.engines?.dsh ?? null) !== (pkg.engines?.dsh ?? null)) fail('engines.dsh must match package.json');
  console.log('entry: ' + plugin.name + '@' + version.version + ' -> ' + version.source.url + '@' + version.source.commit.slice(0, 12));
}

const indexUrl = 'https://raw.githubusercontent.com/zxyakusoku/dsh-pagepin/main/market/index.json';
let parserPath = process.env.DSH_PLUGIN_MARKET_INDEX;
if (!parserPath && process.env.DSH_INSTALL_DIR) {
  const candidate = path.resolve(process.env.DSH_INSTALL_DIR, '..', 'dsh-plugin-market-index', 'lib', 'index.js');
  if (fs.existsSync(candidate)) parserPath = candidate;
}
if (parserPath && fs.existsSync(parserPath)) {
  const { parseMarketIndex } = await import(pathToFileURL(parserPath).href);
  const parsed = parseMarketIndex(index, indexUrl);
  console.log('official DSH parser: valid (' + parsed.plugins.length + ' plugin, ' + parsed.plugins[0].versions.length + ' version)');
} else {
  console.log('official DSH parser: skipped (set DSH_PLUGIN_MARKET_INDEX to its lib/index.js to enable)');
}
console.log('market index check passed');
