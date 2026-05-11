import { db } from '../src/db.js';

const SCIENCE_KW = [
  'arxiv', 'protein', 'molecule', 'drug discovery', 'alphafold', 'genom',
  'biology', 'medical', 'clinical', 'crispr', 'longevity', 'neuroscience',
];
const WEB3_STRONG = [
  'desci', 'depin', 'zkml', 'bittensor', 'vitadao', 'researchhub',
  'ip-nft', 'science dao', 'pump.science', 'biotech dao',
];
const WEB3_GENERAL = [
  'bitcoin', 'ethereum', 'defi', 'stablecoin', 'rollup', 'cex', 'dao ',
  'on-chain', 'onchain', 'crypto', 'blockchain', 'web3',
  'token launch', 'wallet', 'nft', 'l2 ',
];
const FUNDING_KW = [
  'funding', '融资', 'raises', 'series ', 'acquisition', '收购', 'ipo',
  'valuation', '估值', '战略投资',
];
const AI_KW = [
  'ai ', 'agent', 'llm', '模型', 'gpt', 'claude', 'gemini',
  'transformer', 'reasoning', 'fine-tun', 'alignment',
];

function classify(item) {
  const text = `${item.title} ${item.raw_content || ''} ${item.summary || ''} ${item.tags || ''}`.toLowerCase();
  const cats = new Set();

  // 强信号：跨赛道交集词，必须多标签
  const hasIntersection = WEB3_STRONG.some((k) => text.includes(k));
  if (hasIntersection) {
    cats.add('AI');
    cats.add('Web3');
    if (SCIENCE_KW.some((k) => text.includes(k)) || /research|science|学术/.test(text)) cats.add('科研');
  }

  const hasAi = AI_KW.some((k) => text.includes(k));
  const hasWeb3 = WEB3_GENERAL.some((k) => text.includes(k));
  const hasScience = SCIENCE_KW.some((k) => text.includes(k));
  const hasFunding = FUNDING_KW.some((k) => text.includes(k));

  // 来源强信号
  if (item.source_category === 'web3') {
    cats.add('Web3');
    if (hasAi) cats.add('AI');
  } else if (item.source_category === 'vc') {
    cats.add('产研');
    if (hasAi) cats.add('AI');
  } else if (item.source === 'HuggingFace Daily Papers' || item.source === 'arXiv') {
    cats.add('AI');
    if (hasScience) cats.add('科研');
  } else if (item.source === 'GitHub Trending') {
    cats.add('AI');
  } else {
    // 默认主要靠内容判断
    if (hasAi) cats.add('AI');
    if (hasWeb3) cats.add('Web3');
    if (hasScience) cats.add('科研');
    if (hasFunding) cats.add('产研');
  }

  if (cats.size === 0) cats.add('AI');
  return [...cats];
}

const rows = db.prepare('SELECT * FROM items').all();
const upd = db.prepare('UPDATE items SET category = ? WHERE id = ?');
const counts = { 'AI': 0, 'Web3': 0, '科研': 0, '产研': 0 };
let multiCount = 0;

const tx = db.transaction((rows) => {
  for (const r of rows) {
    const cats = classify(r);
    upd.run(JSON.stringify(cats), r.id);
    if (cats.length > 1) multiCount++;
    cats.forEach((c) => { counts[c] = (counts[c] || 0) + 1; });
  }
});

tx(rows);
console.log(`scanned ${rows.length} items`);
console.log('counts (允许重复计入):', counts);
console.log(`多标签: ${multiCount} / ${rows.length}`);

// 抽查
console.log('\n多标签样例:');
const multi = db.prepare("SELECT title, category FROM items WHERE json_array_length(category) > 1 LIMIT 8").all();
multi.forEach(r => console.log(`  ${JSON.parse(r.category).join('+').padEnd(15)} ${r.title.slice(0, 70)}`));
