import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dbPath = join(__dirname, '..', 'data', 'news.db');

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY,
    fetched_date TEXT NOT NULL,
    source TEXT NOT NULL,
    source_category TEXT,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    raw_content TEXT,
    published_at TEXT,
    summary TEXT,
    score INTEGER,
    category TEXT,
    tags TEXT,
    summarized_by TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_items_date ON items(fetched_date);
  CREATE INDEX IF NOT EXISTS idx_items_score ON items(score);
  CREATE INDEX IF NOT EXISTS idx_items_url ON items(url);
`);

// Add columns to existing tables (no-op if already added)
for (const col of [
  'ALTER TABLE items ADD COLUMN summarized_by TEXT',
  'ALTER TABLE items ADD COLUMN tier TEXT',
  'ALTER TABLE items ADD COLUMN stage TEXT',
  'ALTER TABLE items ADD COLUMN approved INTEGER DEFAULT 0',
  'ALTER TABLE items ADD COLUMN pushed_at TEXT',
]) {
  try { db.exec(col); } catch (_) { /* exists */ }
}
try { db.exec('CREATE INDEX IF NOT EXISTS idx_items_tier ON items(tier)'); } catch (_) {}
try { db.exec('CREATE INDEX IF NOT EXISTS idx_items_approved ON items(approved)'); } catch (_) {}

const insertStmt = db.prepare(`
  INSERT OR IGNORE INTO items
  (id, fetched_date, source, source_category, title, url, raw_content, published_at, summary, score, category, tags, summarized_by, tier, stage)
  VALUES (@id, @fetched_date, @source, @source_category, @title, @url, @raw_content, @published_at, @summary, @score, @category, @tags, @summarized_by, @tier, @stage)
`);

export function insertItems(items) {
  const insertMany = db.transaction((rows) => {
    let inserted = 0;
    for (const r of rows) {
      const result = insertStmt.run({
        ...r,
        category: Array.isArray(r.categories)
          ? JSON.stringify(r.categories)
          : (r.category || JSON.stringify(['AI'])),
        tags: Array.isArray(r.tags) ? JSON.stringify(r.tags) : r.tags,
        summarized_by: r.summarized_by || null,
        tier: r.tier || '边缘',
        stage: r.stage || null,
      });
      if (result.changes > 0) inserted++;
    }
    return inserted;
  });
  return insertMany(items);
}

function parseCategories(raw) {
  if (!raw) return ['AI'];
  if (raw.startsWith('[')) {
    try { return JSON.parse(raw); } catch { return [raw]; }
  }
  return [raw];
}

export function getItemsByDate(date, minScore = 0) {
  const rows = db.prepare(`
    SELECT * FROM items
    WHERE fetched_date = ? AND COALESCE(score, 0) >= ?
    ORDER BY score DESC, published_at DESC
  `).all(date, minScore);
  return rows.map(r => ({
    ...r,
    categories: parseCategories(r.category),
    tags: r.tags ? JSON.parse(r.tags) : [],
    summarized_by: r.summarized_by || null,
    tier: r.tier || '边缘',
    stage: r.stage || null,
    approved: !!r.approved,
    pushed_at: r.pushed_at || null,
  }));
}

export function setApproved(id, approved) {
  return db.prepare('UPDATE items SET approved = ? WHERE id = ?').run(approved ? 1 : 0, id).changes;
}

export function setTier(id, tier) {
  const allowed = ['DeSci 产品', 'ASCI 产品', '相关', '边缘'];
  if (!allowed.includes(tier)) throw new Error(`Invalid tier: ${tier}`);
  return db.prepare('UPDATE items SET tier = ? WHERE id = ?').run(tier, id).changes;
}

export function getApprovedNotPushed(date) {
  const rows = db.prepare(`
    SELECT * FROM items
    WHERE approved = 1 AND fetched_date = ? AND pushed_at IS NULL
    ORDER BY tier, score DESC
  `).all(date);
  return rows.map(r => ({
    ...r,
    categories: parseCategories(r.category),
    tags: r.tags ? JSON.parse(r.tags) : [],
  }));
}

// 当日所有已勾选的（无论是否已推送），用于"再推一次"
export function getAllApproved(date) {
  const rows = db.prepare(`
    SELECT * FROM items
    WHERE approved = 1 AND fetched_date = ?
    ORDER BY tier, score DESC
  `).all(date);
  return rows.map(r => ({
    ...r,
    categories: parseCategories(r.category),
    tags: r.tags ? JSON.parse(r.tags) : [],
  }));
}

export function markPushed(ids) {
  const now = new Date().toISOString();
  const stmt = db.prepare('UPDATE items SET pushed_at = ? WHERE id = ?');
  const tx = db.transaction((ids) => { for (const id of ids) stmt.run(now, id); });
  tx(ids);
  return now;
}

export function getRecentDates(limit = 30) {
  return db.prepare(`
    SELECT DISTINCT fetched_date FROM items
    ORDER BY fetched_date DESC LIMIT ?
  `).all(limit).map(r => r.fetched_date);
}

export function urlExists(url) {
  return !!db.prepare('SELECT 1 FROM items WHERE url = ? LIMIT 1').get(url);
}
