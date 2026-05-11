import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = join(__dirname, '..', '..', 'config', 'lark-bots.json');

let _catalog;
function loadCatalog() {
  if (!_catalog) _catalog = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
  return _catalog;
}

export function listBots() {
  const cat = loadCatalog();
  return cat.bots.map((b) => ({
    id: b.id,
    name: b.name,
    available: !!process.env[b.url_env],
  }));
}

export function getDefaultBotId() {
  return loadCatalog().default;
}

export function resolveBot(id) {
  const cat = loadCatalog();
  const wantedId = id || cat.default;
  const b = cat.bots.find((x) => x.id === wantedId);
  if (!b) throw new Error(`Unknown lark bot id: ${wantedId}`);
  const url = process.env[b.url_env];
  if (!url) throw new Error(`飞书机器人「${b.name}」的 ${b.url_env} 未在 .env 配置`);
  const keyword = process.env[b.keyword_env] || '';
  return { id: b.id, name: b.name, url, keyword };
}
