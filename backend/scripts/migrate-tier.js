// 启发式给旧数据打 tier
import { db } from '../src/db.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const priority = JSON.parse(
  readFileSync(join(__dirname, '..', '..', 'config', 'priority-products.json'), 'utf8'),
);

const tierAProductsLower = priority.tier_a_desci.products.map((p) => p.toLowerCase());
const tierAConceptsLower = priority.tier_a_desci.concepts.map((p) => p.toLowerCase());
const tierBProductsLower = priority.tier_b_research_ai.products.map((p) => p.toLowerCase());
const tierBConceptsLower = priority.tier_b_research_ai.concepts.map((p) => p.toLowerCase());

const RELATED_KW = [
  'desci', 'decentralized science', 'science dao', 'ip-nft', 'tokenized research',
  'ai for science', 'ai4science', 'research agent', 'literature review',
  'scientific copilot', 'paper summarization',
];

function classifyTier(item) {
  const text = `${item.title} ${item.raw_content || ''} ${item.summary || ''} ${item.tags || ''}`.toLowerCase();

  // 核心：命中具体产品名
  if (tierAProductsLower.some((p) => text.includes(p))) return '核心';
  if (tierBProductsLower.some((p) => text.includes(p))) return '核心';

  // 相关：命中概念词或泛 DeSci/AI4Science 关键词
  if (tierAConceptsLower.some((c) => text.includes(c))) return '相关';
  if (tierBConceptsLower.some((c) => text.includes(c))) return '相关';
  if (RELATED_KW.some((k) => text.includes(k))) return '相关';

  return '边缘';
}

// 旧分数也需要重映射：边缘最高 2 分，核心保留原分（如 ≥3 才有意义）
function adjustScore(item, tier) {
  const oldScore = item.score || 0;
  if (tier === '边缘') return Math.min(oldScore, 2);
  if (tier === '相关') return Math.min(oldScore, 3);
  return oldScore; // 核心保留
}

const rows = db.prepare('SELECT * FROM items').all();
console.log(`scanning ${rows.length} items...`);

const upd = db.prepare('UPDATE items SET tier = ?, score = ? WHERE id = ?');
const counts = { 核心: 0, 相关: 0, 边缘: 0 };
const tx = db.transaction((rows) => {
  for (const r of rows) {
    const tier = classifyTier(r);
    const score = adjustScore(r, tier);
    upd.run(tier, score, r.id);
    counts[tier]++;
  }
});

tx(rows);
console.log('tier 分布:', counts);

// 抽查
console.log('\n核心层级样例:');
db.prepare("SELECT title FROM items WHERE tier = '核心' LIMIT 8").all()
  .forEach((r) => console.log('  -', r.title.slice(0, 80)));
