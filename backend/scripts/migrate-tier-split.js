// 把「主线」拆成「DeSci 产品」和「ASCI 产品」
import { db } from '../src/db.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const priority = JSON.parse(
  readFileSync(join(__dirname, '..', '..', 'config', 'priority-products.json'), 'utf8'),
);

const desciProducts = priority.tier_a_desci.products.filter((p) => p && p.length >= 4).map((p) => p.toLowerCase());
const asciProducts = priority.tier_b_research_ai.products.filter((p) => p && p.length >= 4).map((p) => p.toLowerCase());

function classify(item) {
  const hay = `${item.title} ${item.raw_content || ''} ${item.summary || ''} ${item.tags || ''}`.toLowerCase();
  const hitDesci = desciProducts.some((p) => hay.includes(p));
  const hitAsci = asciProducts.some((p) => hay.includes(p));
  if (hitDesci && !hitAsci) return 'DeSci 产品';
  if (hitAsci && !hitDesci) return 'ASCI 产品';
  if (hitDesci && hitAsci) {
    // 同时命中：看哪边匹配数多
    const dn = desciProducts.filter((p) => hay.includes(p)).length;
    const an = asciProducts.filter((p) => hay.includes(p)).length;
    return dn >= an ? 'DeSci 产品' : 'ASCI 产品';
  }
  return null;
}

const rows = db.prepare("SELECT * FROM items WHERE tier = '主线'").all();
console.log(`scanning ${rows.length} 主线 items…`);

const upd = db.prepare('UPDATE items SET tier = ? WHERE id = ?');
const counts = { 'DeSci 产品': 0, 'ASCI 产品': 0, '核心': 0 };
const tx = db.transaction((rows) => {
  for (const r of rows) {
    const cls = classify(r);
    if (cls) {
      upd.run(cls, r.id);
      counts[cls]++;
    } else {
      upd.run('核心', r.id);
      counts['核心']++;
    }
  }
});
tx(rows);

console.log('migrated:', counts);
console.log('全表 tier 分布:');
console.log(db.prepare("SELECT tier, COUNT(*) c FROM items GROUP BY tier").all());

console.log('\nDeSci 产品样例:');
db.prepare("SELECT title FROM items WHERE tier='DeSci 产品' LIMIT 5").all()
  .forEach(r => console.log('  🧬', r.title.slice(0, 80)));
console.log('\nASCI 产品样例:');
db.prepare("SELECT title FROM items WHERE tier='ASCI 产品' LIMIT 5").all()
  .forEach(r => console.log('  🤖', r.title.slice(0, 80)));
