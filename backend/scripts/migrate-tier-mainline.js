// 把命中具体主线产品名的「核心」条目升级为「主线」
import { db } from '../src/db.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const priority = JSON.parse(
  readFileSync(join(__dirname, '..', '..', 'config', 'priority-products.json'), 'utf8'),
);

// 只用长度 ≥ 4 的产品名做精确命中（避免 "BIO" / "AI" 等短词误判）
const products = [
  ...priority.tier_a_desci.products,
  ...priority.tier_b_research_ai.products,
].filter((p) => p && p.length >= 4);

const productsLower = products.map((p) => p.toLowerCase());

function hitsProduct(item) {
  const hay = `${item.title} ${item.raw_content || ''} ${item.summary || ''} ${item.tags || ''}`.toLowerCase();
  return productsLower.some((p) => hay.includes(p));
}

const rows = db.prepare("SELECT * FROM items WHERE tier = '核心' OR tier = '相关'").all();
console.log(`scanning ${rows.length} 核心/相关 items…`);

const upd = db.prepare('UPDATE items SET tier = ? WHERE id = ?');
let moved = 0;
const tx = db.transaction((rows) => {
  for (const r of rows) {
    if (hitsProduct(r)) {
      upd.run('主线', r.id);
      moved++;
    } else if (r.tier === '相关') {
      upd.run('核心', r.id);
    }
  }
});
tx(rows);

console.log(`moved to 主线: ${moved}`);
console.log('after:');
console.log(db.prepare("SELECT tier, COUNT(*) c FROM items GROUP BY tier").all());

console.log('\n主线样例 (10):');
db.prepare("SELECT title FROM items WHERE tier='主线' LIMIT 10").all()
  .forEach(r => console.log('  ★', r.title.slice(0, 80)));
