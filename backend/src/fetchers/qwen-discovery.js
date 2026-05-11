// 千问 DashScope 联网检索（用原生 API，不是 OpenAI 兼容路径）
// 关键：直接从 search_info.search_results 读 URL，不依赖模型文本
import crypto from 'crypto';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { verifyUrls } from './url-verify.js';
import { getActiveDiscoveryProvider } from '../providers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const priority = JSON.parse(
  readFileSync(join(__dirname, '..', '..', '..', 'config', 'priority-products.json'), 'utf8'),
);

const DASHSCOPE_NATIVE = 'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation';

function makeId(url) {
  return crypto.createHash('sha1').update(`qwen::${url}`).digest('hex').slice(0, 16);
}

function withinDays(dateStr, days) {
  if (!dateStr) return true;
  const t = new Date(dateStr).getTime();
  if (isNaN(t)) return true;
  return Date.now() - t < days * 86400 * 1000;
}

async function callDashScopeSearch(apiKey, model, userMsg, attempt = 1) {
  const r = await fetch(DASHSCOPE_NATIVE, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      input: { messages: [{ role: 'user', content: userMsg }] },
      parameters: {
        enable_search: true,
        search_options: {
          forced_search: true,
          enable_source: true,
          enable_citation: true,
          search_strategy: 'max',
        },
        result_format: 'message',
      },
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!r.ok) {
    throw new Error(`DashScope ${r.status}: ${await r.text()}`);
  }
  const data = await r.json();
  // 0 命中重试一次
  const hits = data?.output?.search_info?.search_results?.length || 0;
  if (hits === 0 && attempt < 2) {
    console.log(`[qwen-discovery]   retry attempt ${attempt + 1}…`);
    await new Promise((r) => setTimeout(r, 1500));
    return callDashScopeSearch(apiKey, model, userMsg, attempt + 1);
  }
  return data;
}

const TOPICS = [
  {
    name: 'DeSci 产品（Web3 × 科学）',
    products: priority.tier_a_desci.products,
    concepts: priority.tier_a_desci.concepts,
    sourceLabel: 'Qwen·DeSci',
  },
  {
    name: '科研辅助 AI 工具',
    products: priority.tier_b_research_ai.products,
    concepts: priority.tier_b_research_ai.concepts,
    sourceLabel: 'Qwen·AIResearch',
  },
];

function buildQuery(topic) {
  // 一个让千问真的去搜索的 prompt，但不依赖它的文本输出（我们用 search_info）
  return `请联网搜索过去 3 天内关于「${topic.name}」的新闻动态。

具体关注的产品/项目：
${topic.products.slice(0, 30).join('、')}

相关概念：${topic.concepts.join('、')}

请尽可能多地检索具体的新闻报道页面（不是项目首页/Twitter 主页），优先来源：CoinDesk, The Block, Decrypt, TechCrunch, Bankless, Mirror, Medium, 钛媒体, 36氪, 链闻 ChainNews。`;
}

export async function discoverViaQwen() {
  let provider;
  try {
    provider = getActiveDiscoveryProvider();
  } catch (e) {
    console.log('[qwen-discovery] skipped:', e.message);
    return [];
  }
  const apiKey = provider.apiKey;
  const model = provider.model;
  console.log(`[qwen-discovery] using ${provider.name} (${model})`);
  const allResults = [];

  for (const topic of TOPICS) {
    console.log(`[qwen-discovery] querying: ${topic.name}`);
    let resp;
    try {
      resp = await callDashScopeSearch(apiKey, model, buildQuery(topic));
    } catch (e) {
      console.warn(`[qwen-discovery]   ${topic.name} failed:`, e.message);
      continue;
    }
    const searchResults = resp?.output?.search_info?.search_results || [];
    console.log(`[qwen-discovery]   ${topic.name}: ${searchResults.length} search hits`);

    for (const sr of searchResults) {
      if (!sr.url || !sr.title) continue;
      allResults.push({
        id: makeId(sr.url),
        source: topic.sourceLabel + (sr.site_name ? ` (${sr.site_name})` : ''),
        source_category: 'qwen-discovery',
        title: String(sr.title).trim(),
        url: sr.url,
        raw_content: (sr.snippet || sr.summary || '').slice(0, 500),
        published_at: sr.publish_time || sr.published_at || null,
        topic: topic.name,
      });
    }
  }

  // 跨 topic 去重
  const seen = new Set();
  const dedup = allResults.filter((it) => {
    if (seen.has(it.url)) return false;
    seen.add(it.url);
    return true;
  });

  console.log(`[qwen-discovery] verifying ${dedup.length} URLs (HEAD)…`);
  const status = await verifyUrls(dedup.map((it) => it.url), { concurrency: 8 });
  const verified = dedup.filter((it) => status.get(it.url));
  const dropped = dedup.length - verified.length;
  console.log(`[qwen-discovery] verified: ${verified.length} real, ${dropped} dead/blocked`);

  return verified;
}
