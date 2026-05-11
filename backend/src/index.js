import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'fs';
import { getItemsByDate, getRecentDates, setApproved, setTier, getApprovedNotPushed, getAllApproved, markPushed } from './db.js';
import { runPipeline } from './pipeline.js';
import { listProviders, listDiscoveryProviders, getActiveProviderId, setActiveProviderId, getActiveDiscoveryId, setActiveDiscoveryId } from './providers.js';
import { pushToLark } from './lark.js';
import { listBots, getDefaultBotId } from './lark-bots.js';
import { writeReport } from './reports.js';
import { initSchedule, setSchedule, setEnabled, isEnabled, getSchedule, timeToCron, cronToTime, getTimezone } from './scheduler.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CONFIG_DIR = join(__dirname, '..', '..', 'config');
const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3001;

let pipelineRunning = false;
let lastRun = null;
let pipelineProgress = null;

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

async function runWithLock(triggerLabel) {
  if (pipelineRunning) return;
  pipelineRunning = true;
  pipelineProgress = { stage: 'starting', label: '初始化', startedAt: new Date().toISOString() };
  console.log(`[${triggerLabel}] firing at ${new Date().toISOString()}`);
  try {
    const result = await runPipeline((p) => {
      pipelineProgress = { ...p, startedAt: pipelineProgress?.startedAt };
    });
    lastRun = { at: new Date().toISOString(), trigger: triggerLabel, ...result };
    console.log('[pipeline] complete:', result);
  } catch (e) {
    console.error('[pipeline] error:', e);
    lastRun = { at: new Date().toISOString(), trigger: triggerLabel, error: String(e) };
  } finally {
    pipelineRunning = false;
    pipelineProgress = null;
  }
}

app.get('/api/health', (req, res) => {
  const sched = getSchedule();
  res.json({
    ok: true,
    lastRun,
    pipelineRunning,
    progress: pipelineProgress,
    activeProvider: getActiveProviderId(),
    activeDiscovery: getActiveDiscoveryId(),
    schedule: { cron: sched, time: cronToTime(sched), timezone: getTimezone(), enabled: isEnabled() },
  });
});

app.get('/api/providers', (req, res) => {
  res.json({
    providers: listProviders(),
    active: getActiveProviderId(),
    discoveryProviders: listDiscoveryProviders(),
    activeDiscovery: getActiveDiscoveryId(),
  });
});

app.post('/api/active-provider', (req, res) => {
  const { id } = req.body || {};
  if (!id) return res.status(400).json({ error: 'id required' });
  try {
    setActiveProviderId(id);
    res.json({ active: id });
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) });
  }
});

app.post('/api/active-discovery', (req, res) => {
  const { id } = req.body || {};
  if (!id) return res.status(400).json({ error: 'id required' });
  try {
    setActiveDiscoveryId(id);
    res.json({ activeDiscovery: id });
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) });
  }
});

app.get('/api/cron-schedule', (req, res) => {
  const cron = getSchedule();
  res.json({ cron, time: cronToTime(cron), timezone: getTimezone(), enabled: isEnabled() });
});

app.post('/api/cron-schedule', (req, res) => {
  const { time, cron: cronExpr } = req.body || {};
  try {
    const newCron = cronExpr || (time ? timeToCron(time) : null);
    if (!newCron) return res.status(400).json({ error: 'time (HH:MM) or cron required' });
    setSchedule(newCron, () => runWithLock('cron'));
    res.json({ cron: newCron, time: cronToTime(newCron), timezone: getTimezone(), enabled: isEnabled() });
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) });
  }
});

app.post('/api/cron-enabled', (req, res) => {
  const enabled = req.body?.enabled !== false;
  setEnabled(enabled);
  res.json({ enabled: isEnabled() });
});

app.get('/api/sources-summary', (req, res) => {
  const sources = JSON.parse(readFileSync(join(CONFIG_DIR, 'sources.json'), 'utf8'));
  const queries = JSON.parse(readFileSync(join(CONFIG_DIR, 'search-queries.json'), 'utf8')).queries || [];
  const rss = sources.rss.map((s) => s.name);
  const scrape = sources.scrape.map((s) => s.name);
  const searchEngines = ['HN Algolia', 'Google News RSS'];
  const qwenEnabled = !!process.env.QWEN_API_KEY && process.env.QWEN_DISCOVERY_ENABLED !== 'false';
  const sogouEnabled = process.env.SOGOU_DISCOVERY_ENABLED !== 'false';
  const sogouQueries = 10; // hardcoded in baidu-search.js (5 per topic × 2 topics)

  const totalDistinct = rss.length + scrape.length + searchEngines.length + (qwenEnabled ? 1 : 0) + (sogouEnabled ? 1 : 0);

  res.json({
    totals: {
      distinct_sources: totalDistinct,
      rss_count: rss.length,
      scrape_count: scrape.length,
      search_engines: searchEngines.length,
      keyword_queries: queries.length,
      qwen_topics: qwenEnabled ? 2 : 0,
      sogou_queries: sogouEnabled ? sogouQueries : 0,
      total_calls_per_run: rss.length + scrape.length + queries.length * searchEngines.length + (qwenEnabled ? 2 : 0) + (sogouEnabled ? sogouQueries : 0),
    },
    rss,
    scrape,
    search_engines: searchEngines,
    keyword_queries: queries,
    qwen_discovery: qwenEnabled ? ['DeSci 产品（Web3 × 科学）', '科研辅助 AI 工具'] : [],
    sogou_discovery: sogouEnabled ? ['DeSci × 5 query', 'AI 科研工具 × 5 query'] : [],
  });
});

app.post('/api/items/:id/approve', (req, res) => {
  const approved = req.body?.approved !== false;
  const changed = setApproved(req.params.id, approved);
  if (!changed) return res.status(404).json({ error: 'item not found' });
  res.json({ id: req.params.id, approved });
});

app.post('/api/items/:id/tier', (req, res) => {
  const tier = req.body?.tier;
  try {
    const changed = setTier(req.params.id, tier);
    if (!changed) return res.status(404).json({ error: 'item not found' });
    res.json({ id: req.params.id, tier });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.get('/api/lark-bots', (req, res) => {
  res.json({ bots: listBots(), default: getDefaultBotId() });
});

const USER_KEYWORDS_PATH = join(__dirname, '..', 'data', 'user-keywords.json');

function readUserKeywords() {
  if (!existsSync(USER_KEYWORDS_PATH)) return [];
  try {
    return JSON.parse(readFileSync(USER_KEYWORDS_PATH, 'utf8')).keywords || [];
  } catch {
    return [];
  }
}

function writeUserKeywords(list) {
  const dir = dirname(USER_KEYWORDS_PATH);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(
    USER_KEYWORDS_PATH,
    JSON.stringify({ keywords: list, updated_at: new Date().toISOString() }, null, 2),
  );
}

app.get('/api/keywords', (req, res) => {
  try {
    const priority = JSON.parse(readFileSync(join(CONFIG_DIR, 'priority-products.json'), 'utf8'));
    res.json({
      tier_a: {
        label: priority.tier_a_desci.description,
        products: priority.tier_a_desci.products,
        locked: true,
      },
      tier_b: {
        label: priority.tier_b_research_ai.description,
        products: priority.tier_b_research_ai.products,
        locked: true,
      },
      user: {
        label: '自定义关键词',
        products: readUserKeywords(),
        locked: false,
      },
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/keywords', (req, res) => {
  const kw = (req.body?.keyword || '').trim();
  if (!kw) return res.status(400).json({ error: 'keyword required' });
  if (kw.length > 64) return res.status(400).json({ error: 'keyword too long (max 64)' });
  const list = readUserKeywords();
  if (list.includes(kw)) return res.json({ keywords: list, message: 'already exists' });
  list.push(kw);
  writeUserKeywords(list);
  res.json({ keywords: list });
});

app.delete('/api/keywords/:keyword', (req, res) => {
  const kw = decodeURIComponent(req.params.keyword);
  const list = readUserKeywords().filter((k) => k !== kw);
  writeUserKeywords(list);
  res.json({ keywords: list });
});

// 屏蔽词（黑名单）：命中即不显示在前端
const BLOCKLIST_PATH = join(__dirname, '..', 'data', 'blocklist.json');
const DEFAULT_BLOCKLIST = ['货币', '币价', '币安', 'meme币'];

function readBlocklist() {
  if (!existsSync(BLOCKLIST_PATH)) {
    writeBlocklist(DEFAULT_BLOCKLIST);
    return [...DEFAULT_BLOCKLIST];
  }
  try {
    return JSON.parse(readFileSync(BLOCKLIST_PATH, 'utf8')).blocklist || [];
  } catch { return []; }
}

function writeBlocklist(list) {
  const dir = dirname(BLOCKLIST_PATH);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(BLOCKLIST_PATH, JSON.stringify({ blocklist: list, updated_at: new Date().toISOString() }, null, 2));
}

app.get('/api/blocklist', (req, res) => {
  res.json({ blocklist: readBlocklist() });
});

app.post('/api/blocklist', (req, res) => {
  const kw = (req.body?.keyword || '').trim();
  if (!kw) return res.status(400).json({ error: 'keyword required' });
  if (kw.length > 64) return res.status(400).json({ error: 'too long' });
  const list = readBlocklist();
  if (list.includes(kw)) return res.json({ blocklist: list, message: 'already exists' });
  list.push(kw);
  writeBlocklist(list);
  res.json({ blocklist: list });
});

app.delete('/api/blocklist/:keyword', (req, res) => {
  const kw = decodeURIComponent(req.params.keyword);
  const list = readBlocklist().filter((k) => k !== kw);
  writeBlocklist(list);
  res.json({ blocklist: list });
});

app.get('/api/push-history', (req, res) => {
  const root = join(__dirname, '..', '..', 'daily-push-report');
  if (!existsSync(root)) return res.json({ history: [] });
  const all = [];
  for (const bot of readdirSync(root)) {
    const botDir = join(root, bot);
    let s;
    try { s = statSync(botDir); } catch { continue; }
    if (!s.isDirectory()) continue;
    for (const f of readdirSync(botDir)) {
      if (!f.endsWith('.md')) continue;
      const full = join(botDir, f);
      const stat = statSync(full);
      all.push({ bot, file: f, path: full, size: stat.size, mtime: stat.mtime.toISOString() });
    }
  }
  all.sort((a, b) => b.mtime.localeCompare(a.mtime));
  res.json({ history: all });
});

app.post('/api/push-approved', async (req, res) => {
  const date = req.body?.date || todayStr();
  const mode = req.body?.mode === 'all' ? 'all' : 'pending';
  const botId = req.body?.bot || undefined;
  const intro = typeof req.body?.intro === 'string' ? req.body.intro : '';
  const featuredIds = Array.isArray(req.body?.featuredIds) ? req.body.featuredIds : [];
  const overrides = req.body?.overrides || {}; // { itemId: { title?, summary? } }
  let items = mode === 'all' ? getAllApproved(date) : getApprovedNotPushed(date);
  if (!items.length) {
    const msg = mode === 'all'
      ? 'no approved items'
      : 'no new approved items (use mode="all" to re-push)';
    return res.json({ sent: 0, mode, message: msg });
  }
  // 应用前端编辑后的 title/summary
  items = items.map((it) => {
    const ov = overrides[it.id];
    if (!ov) return it;
    return {
      ...it,
      title: typeof ov.title === 'string' && ov.title.trim() ? ov.title.trim() : it.title,
      summary: typeof ov.summary === 'string' ? ov.summary : it.summary,
    };
  });

  let lark;
  try {
    lark = await pushToLark(date, items, botId, { intro, featuredIds });
  } catch (e) {
    return res.status(500).json({ error: 'lark push failed: ' + e.message });
  }

  // 推送成功后再落盘归档（失败不写 archive，避免噪音）
  let mdPaths;
  try {
    mdPaths = writeReport(date, items, {
      meta: { bot: botId, botName: lark?.name, mode },
      intro,
      featuredIds,
    });
  } catch (e) {
    return res.status(500).json({ error: 'md write failed: ' + e.message, lark });
  }

  const ts = markPushed(items.map((it) => it.id));
  res.json({
    sent: items.length,
    mode,
    archivePath: mdPaths.archivePath,
    lark,
    pushed_at: ts,
  });
});

app.get('/api/today', (req, res) => {
  const minScore = parseInt(req.query.minScore || '0', 10);
  const items = getItemsByDate(todayStr(), minScore);
  res.json({ date: todayStr(), items });
});

app.get('/api/date/:date', (req, res) => {
  const minScore = parseInt(req.query.minScore || '0', 10);
  const items = getItemsByDate(req.params.date, minScore);
  res.json({ date: req.params.date, items });
});

app.get('/api/dates', (req, res) => {
  res.json({ dates: getRecentDates() });
});

app.post('/api/fetch-now', async (req, res) => {
  if (pipelineRunning) {
    return res.status(409).json({ error: 'Pipeline already running' });
  }
  res.json({ started: true });
  await runWithLock('manual');
});

const initial = initSchedule(() => runWithLock('cron'));

app.listen(PORT, () => {
  console.log(`[server] listening on http://localhost:${PORT}`);
  console.log(`[cron] schedule "${initial.schedule}" (${getTimezone()}) · ${initial.enabled ? 'ENABLED' : 'DISABLED'}`);
});
