import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { fetchRSS } from './fetchers/rss.js';
import { fetchGitHubTrending } from './fetchers/github-trending.js';
import { fetchHFPapers } from './fetchers/hf-papers.js';
import { searchAllKeywords } from './fetchers/search.js';
import { enrichWithArticles } from './fetchers/article.js';
import { discoverViaQwen } from './fetchers/qwen-discovery.js';
import { discoverViaSogou } from './fetchers/baidu-search.js';
import { summarizeItems } from './summarizer.js';
import { insertItems, urlExists } from './db.js';
import { filterByFreshness, HARD_HOURS } from './freshness.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CONFIG_DIR = join(__dirname, '..', '..', 'config');

const sources = JSON.parse(readFileSync(join(CONFIG_DIR, 'sources.json'), 'utf8'));

function loadSearchQueries() {
  const f = join(CONFIG_DIR, 'search-queries.json');
  if (!existsSync(f)) return [];
  return JSON.parse(readFileSync(f, 'utf8')).queries || [];
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export async function runPipeline(onProgress) {
  const fetchedDate = todayStr();
  const warnings = [];
  const errors = [];
  const report = (stage, detail = {}) => {
    if (typeof onProgress === 'function') onProgress({ stage, ...detail });
  };
  console.log(`[pipeline] starting for ${fetchedDate}`);
  report('starting', { label: '初始化' });

  // Step 1: RSS fetch（每个源单独捕获错误）
  report('rss', { label: 'RSS 抓取', total: sources.rss.length, done: 0 });
  let rssDone = 0;
  const rssResults = await Promise.all(
    sources.rss.map(async (s) => {
      const r = await fetchRSS(s, { hoursBack: 36 });
      if (r.error) errors.push({ stage: 'rss', source: s.name, error: r.error });
      rssDone++;
      report('rss', { label: 'RSS 抓取', total: sources.rss.length, done: rssDone, current: s.name });
      return r.items;
    }),
  );
  const rssItems = rssResults.flat();
  console.log(`[pipeline] RSS: ${rssItems.length} items`);

  // Step 2: scrape
  report('scrape', { label: '网页抓取（GitHub/HF）', total: sources.scrape.length, done: 0 });
  const scrapeItems = [];
  let scrapeDone = 0;
  for (const s of sources.scrape) {
    try {
      if (s.type === 'github-trending') {
        scrapeItems.push(...(await fetchGitHubTrending({ since: 'daily' })));
      } else if (s.type === 'hf-papers') {
        scrapeItems.push(...(await fetchHFPapers()));
      }
    } catch (e) {
      errors.push({ stage: 'scrape', source: s.name, error: e.message });
    }
    scrapeDone++;
    report('scrape', { label: '网页抓取', total: sources.scrape.length, done: scrapeDone, current: s.name });
  }
  console.log(`[pipeline] scrape: ${scrapeItems.length} items`);

  // Step 3: keyword search
  let searchItems = [];
  if (process.env.KEYWORD_SEARCH_ENABLED !== 'false') {
    const queries = loadSearchQueries();
    console.log(`[pipeline] running ${queries.length} keyword searches…`);
    report('search', { label: '关键词搜索（HN + GNews）', total: queries.length, done: 0 });
    try {
      searchItems = await searchAllKeywords(queries, {
        resultsPerQuery: parseInt(process.env.KEYWORD_RESULTS_PER_QUERY || '10', 10),
        concurrency: 4,
        onQuery: (done, total, q) => report('search', { label: '关键词搜索', total, done, current: q }),
      });
    } catch (e) {
      errors.push({ stage: 'search', source: 'HN+GNews', error: e.message });
    }
    console.log(`[pipeline] keyword search: ${searchItems.length} items`);
    if (searchItems.length === 0 && queries.length > 0) {
      warnings.push('关键词搜索 0 命中（HN+Google News 都没结果）');
    }
  }

  // Step 3b: Qwen 联网检索
  let qwenItems = [];
  let qwenAttempted = false;
  if (process.env.QWEN_DISCOVERY_ENABLED !== 'false' && process.env.QWEN_API_KEY) {
    qwenAttempted = true;
    report('qwen', { label: '千问联网检索' });
    try {
      qwenItems = await discoverViaQwen();
      console.log(`[pipeline] qwen-discovery: ${qwenItems.length} items (URL-verified)`);
      if (qwenItems.length === 0) {
        warnings.push('千问联网检索 0 命中（DashScope 可能限频或主线无新闻）');
      }
    } catch (e) {
      console.warn('[pipeline] qwen-discovery failed:', e.message);
      errors.push({ stage: 'qwen-discovery', source: 'DashScope', error: e.message });
    }
  }

  // Step 3c: 搜狗中文检索（千问 0 命中时尤其重要）
  let sogouItems = [];
  if (process.env.SOGOU_DISCOVERY_ENABLED !== 'false') {
    report('sogou', { label: '搜狗中文检索' });
    try {
      sogouItems = await discoverViaSogou();
      console.log(`[pipeline] sogou-discovery: ${sogouItems.length} items (URL-verified)`);
    } catch (e) {
      console.warn('[pipeline] sogou-discovery failed:', e.message);
      errors.push({ stage: 'sogou-discovery', source: 'Sogou', error: e.message });
    }
  }

  // Step 4: dedup
  report('dedup', { label: '去重' });
  const all = [...rssItems, ...scrapeItems, ...searchItems, ...qwenItems, ...sogouItems];
  const seen = new Set();
  const dedupedAll = all.filter((it) => {
    if (!it.url || seen.has(it.url)) return false;
    seen.add(it.url);
    if (urlExists(it.url)) return false;
    return true;
  });

  // Step 4b: 时间窗过滤（硬边界 72h，超出的丢弃）
  const { kept: deduped, dropped: tooOld } = filterByFreshness(dedupedAll);
  console.log(`[pipeline] after dedup: ${dedupedAll.length} new items, ${tooOld} dropped (> ${HARD_HOURS}h)`);
  if (tooOld > 0) {
    warnings.push(`${tooOld} 条因发布时间超过 ${HARD_HOURS} 小时被过滤`);
  }

  if (!deduped.length) {
    if (rssItems.length + scrapeItems.length + searchItems.length + qwenItems.length === 0) {
      errors.push({ stage: 'fetch', error: '所有抓取源都返回 0 条' });
    } else {
      warnings.push('全部抓到的内容都已在库中（去重后 0 新增）');
    }
    return { fetched: 0, summarized: 0, inserted: 0, warnings, errors };
  }

  // Step 5: enrich（GNews 是代理跳转 URL 抓不到，跳过；用 title+源 做摘要）
  const needArticleFetch = deduped.filter(
    (it) => it.source_category === 'search-hn' || it.source_category === 'qwen-discovery' || it.source_category === 'sogou-discovery',
  );
  let articleStats = null;
  if (needArticleFetch.length) {
    console.log(`[pipeline] fetching article bodies for ${needArticleFetch.length} URLs`);
    report('article', { label: '正文抓取', total: needArticleFetch.length, done: 0 });
    await enrichWithArticles(needArticleFetch, {
      onProgress: (done, total, ok) => report('article', { label: '正文抓取', total, done, ok }),
    });
    // 只统计 needArticleFetch 这部分的成功率（RSS 自带正文不计入）
    const droppedFromFetch = needArticleFetch.filter((it) => (it.raw_content || '').length < 100).length;
    const successFromFetch = needArticleFetch.length - droppedFromFetch;
    // 整体过滤
    const usable = deduped.filter((it) => (it.raw_content || '').length >= 100);
    const totalDropped = deduped.length - usable.length;
    deduped.length = 0;
    deduped.push(...usable);
    articleStats = {
      attempted: needArticleFetch.length,
      success: successFromFetch,
      dropped: droppedFromFetch,
    };
    if (needArticleFetch.length > 30 && droppedFromFetch / needArticleFetch.length > 0.85) {
      warnings.push(`正文抓取成功率仅 ${Math.round(successFromFetch/needArticleFetch.length * 100)}%（${successFromFetch}/${needArticleFetch.length}）`);
    }
    console.log(`[pipeline] dropped ${totalDropped} with no usable body (article-fetch: ${droppedFromFetch}/${needArticleFetch.length})`);
  }

  // Step 6: summarize
  report('summarize', { label: 'LLM 摘要', total: deduped.length, done: 0 });
  let enriched;
  try {
    enriched = await summarizeItems(deduped, {
      onBatch: (done, total) => report('summarize', { label: 'LLM 摘要', total, done }),
    });
  } catch (e) {
    errors.push({ stage: 'summarize', error: e.message });
    return { fetched: deduped.length, summarized: 0, inserted: 0, warnings, errors };
  }
  const toInsert = enriched
    .filter((it) => it.summary)
    .map((it) => ({ ...it, fetched_date: fetchedDate }));

  const summarizeFailed = enriched.length - toInsert.length;
  if (summarizeFailed > 0 && summarizeFailed / enriched.length > 0.2) {
    warnings.push(`摘要失败 ${summarizeFailed}/${enriched.length} 条（LLM 返回为空）`);
  }

  report('inserting', { label: '入库' });
  const inserted = insertItems(toInsert);
  console.log(`[pipeline] inserted ${inserted}/${toInsert.length} items`);
  report('done', { label: '完成' });

  return {
    fetched: deduped.length,
    summarized: toInsert.length,
    inserted,
    breakdown: {
      rss: rssItems.length,
      scrape: scrapeItems.length,
      search: searchItems.length,
      qwen: qwenAttempted ? qwenItems.length : null,
      sogou: sogouItems.length,
    },
    article: articleStats,
    warnings,
    errors,
  };
}
