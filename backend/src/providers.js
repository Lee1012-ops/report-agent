import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = join(__dirname, '..', '..', 'config', 'llm-providers.json');
const STATE_DIR = join(__dirname, '..', 'data');

// 两个角色：摘要 (summarize) + 联网检索 (discovery)
const STATE_FILES = {
  summarize: join(STATE_DIR, 'active-provider.json'),
  discovery: join(STATE_DIR, 'active-discovery.json'),
};

const ROLE_DEFAULTS = {
  summarize: null, // 用 catalog.default
  discovery: 'qwen-plus',
};

let _catalog;
function loadCatalog() {
  if (!_catalog) _catalog = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
  return _catalog;
}

export function listProviders() {
  const cat = loadCatalog();
  return cat.providers.map((p) => ({
    ...p,
    available: !!process.env[p.apiKeyEnv],
  }));
}

// 联网检索可用模型：仅支持 supportsSearch + key 在线的
export function listDiscoveryProviders() {
  return listProviders().filter((p) => p.supportsSearch);
}

function readState(role) {
  const path = STATE_FILES[role];
  if (existsSync(path)) {
    try { return JSON.parse(readFileSync(path, 'utf8')).id; } catch {}
  }
  return ROLE_DEFAULTS[role] || loadCatalog().default;
}

function writeState(role, id) {
  if (!existsSync(STATE_DIR)) mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(STATE_FILES[role], JSON.stringify({ id, updated_at: new Date().toISOString() }));
}

export function getActiveProviderId() { return readState('summarize'); }
export function getActiveDiscoveryId() { return readState('discovery'); }

export function setActiveProviderId(id) {
  const p = loadCatalog().providers.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown provider id: ${id}`);
  writeState('summarize', id);
  return id;
}

export function setActiveDiscoveryId(id) {
  const p = loadCatalog().providers.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown provider id: ${id}`);
  if (!p.supportsSearch) throw new Error(`Provider "${p.name}" 不支持联网检索（只千问系列支持）`);
  writeState('discovery', id);
  return id;
}

function resolve(id) {
  const p = loadCatalog().providers.find((x) => x.id === id);
  if (!p) throw new Error(`Active provider ${id} not in catalog`);
  const apiKey = process.env[p.apiKeyEnv];
  if (!apiKey) {
    throw new Error(`Provider "${p.name}" needs ${p.apiKeyEnv} in backend/.env (currently empty)`);
  }
  return {
    id: p.id,
    name: p.name,
    model: p.model,
    apiKey,
    baseURL: process.env[p.baseUrlEnv] || p.baseUrlDefault,
  };
}

export function getActiveProvider() { return resolve(getActiveProviderId()); }
export function getActiveDiscoveryProvider() { return resolve(getActiveDiscoveryId()); }
