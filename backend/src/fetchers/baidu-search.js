// 中文搜索兜底：搜狗（无需 key，反爬较松）
import * as cheerio from 'cheerio';
import crypto from 'crypto';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { verifyUrls } from './url-verify.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const priority = JSON.parse(
  readFileSync(join(__dirname, '..', '..', '..', 'config', 'priority-products.json'), 'utf8'),
);

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36';

function makeId(prefix, url) {
  return crypto.createHash('sha1').update(`${prefix}::${url}`).digest('hex').slice(0, 16);
}

async function searchSogou(query) {
  const url = `https://www.sogou.com/web?query=${encodeURIComponent(query)}`;
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) return [];
    const html = await r.text();
    const $ = cheerio.load(html);
    const results = [];
    $('.vrwrap, .rb').each((_, el) => {
      const $el = $(el);
      const title = $el.find('h3 a, h3.vr-title a').first().text().trim();
      let link = $el.find('h3 a, h3.vr-title a').first().attr('href');
      const snippet = $el.find('.text-layout, .str-text-box, .ft').first().text().trim();
      // sogou 链接是 /link?url=...，需要解析；很多直接是绝对 URL
      if (!title || !link) return;
      // sogou 的相对链接需要拼接（实际我们要直接 URL）
      if (link.startsWith('/link')) link = 'https://www.sogou.com' + link;
      if (!link.startsWith('http')) return;
      results.push({ title, link, snippet });
    });
    return results;
  } catch (e) {
    return [];
  }
}

const TOPICS = [
  {
    name: 'DeSci 产品',
    queries: [
      'DeSci 项目 最近',
      'VitaDAO 最新',
      'ResearchHub 最新',
      'Bio Protocol 最近',
      'IP-NFT 最新动态',
    ],
    sourceLabel: 'Sogou·DeSci',
  },
  {
    name: '科研辅助 AI 工具',
    queries: [
      '科研 AI 工具 最近',
      'Elicit 学术 AI',
      'Consensus AI 最新',
      'NotebookLM 最近',
      '科研智能体 发布',
    ],
    sourceLabel: 'Sogou·AIResearch',
  },
];

export async function discoverViaSogou() {
  const allResults = [];

  for (const topic of TOPICS) {
    let topicCount = 0;
    for (const q of topic.queries) {
      const results = await searchSogou(q);
      for (const r of results.slice(0, 5)) {
        if (!r.link || !r.title) continue;
        allResults.push({
          id: makeId('sogou', r.link),
          source: topic.sourceLabel,
          source_category: 'sogou-discovery',
          title: r.title.replace(/\s+/g, ' ').slice(0, 200),
          url: r.link,
          raw_content: r.snippet || `[${topic.sourceLabel} · ${q}] ${r.title}`,
          published_at: null,
          topic: topic.name,
        });
        topicCount++;
      }
    }
    console.log(`[sogou-discovery] ${topic.name}: ${topicCount} from ${topic.queries.length} queries`);
  }

  // 跨 topic 去重
  const seen = new Set();
  const dedup = allResults.filter((it) => {
    if (seen.has(it.url)) return false;
    seen.add(it.url);
    return true;
  });

  // URL 验真
  console.log(`[sogou-discovery] verifying ${dedup.length} URLs…`);
  const status = await verifyUrls(dedup.map((it) => it.url), { concurrency: 6 });
  const verified = dedup.filter((it) => status.get(it.url));
  console.log(`[sogou-discovery] verified: ${verified.length} real, ${dedup.length - verified.length} dead`);
  return verified;
}
