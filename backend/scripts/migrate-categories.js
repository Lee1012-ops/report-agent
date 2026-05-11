import { db } from '../src/db.js';

const INTERSECTION_KW = [
  'desci', 'ip-nft', 'science dao', 'bittensor', 'vitadao', 'researchhub',
  'zkml', 'depin', 'pump.science', 'data dao', 'verifiable inference',
  'decentralized ai', 'decentralized training', 'on-chain agent', 'onchain agent',
  'crypto ai', 'crypto×ai', 'crypto x ai', 'tokenized research', 'biotech dao',
];
const SCIENCE_KW = [
  'arxiv', 'protein', 'molecule', 'drug discovery', 'alphafold', 'genom',
  'biology', 'medical', 'clinical', 'crispr', 'longevity', 'neuroscience',
];
const WEB3_OVERRIDE_KW = [
  'bitcoin', 'ethereum', 'defi', 'stablecoin', 'l2 ', 'rollup', 'cex',
  'token launch', 'wallet', 'chain', 'sec ', 'mica',
];

function classify(item) {
  const text = `${item.title} ${item.raw_content || ''} ${item.summary || ''} ${item.tags || ''}`.toLowerCase();

  if (INTERSECTION_KW.some((k) => text.includes(k))) return '交集';
  if (text.includes(' ai ') && (text.includes('crypto') || text.includes('blockchain') || text.includes('on-chain') || text.includes('onchain') || text.includes('depin'))) return '交集';

  if (item.source_category === 'web3') {
    if (text.includes(' ai ') || text.includes('agent') || text.includes('llm')) return '交集';
    return 'Web3';
  }

  if (item.source === 'HuggingFace Daily Papers' || item.source === 'arXiv') {
    if (SCIENCE_KW.some((k) => text.includes(k))) return '科研';
    return 'AI';
  }

  if (item.source_category === 'vc') return '产研';

  if (WEB3_OVERRIDE_KW.some((k) => text.includes(k))) return 'Web3';
  if (SCIENCE_KW.some((k) => text.includes(k))) return '科研';

  const fundingKw = ['funding', '融资', 'raises', 'series ', 'acquisition', '收购', 'ipo', 'valuation', '估值', '战略投资'];
  if (fundingKw.some((k) => text.includes(k))) return '产研';

  return 'AI';
}

const rows = db.prepare('SELECT id, source, source_category, title, raw_content, summary, tags FROM items').all();
console.log(`scanning ${rows.length} items...`);

const upd = db.prepare('UPDATE items SET category = ? WHERE id = ?');
const tx = db.transaction((rows) => {
  const counts = {};
  for (const r of rows) {
    const newCat = classify(r);
    upd.run(newCat, r.id);
    counts[newCat] = (counts[newCat] || 0) + 1;
  }
  return counts;
});

const result = tx(rows);
console.log('migrated:', result);
console.log('total:', Object.values(result).reduce((a, b) => a + b, 0));
