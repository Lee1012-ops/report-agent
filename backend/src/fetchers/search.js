import Parser from 'rss-parser';
import crypto from 'crypto';

const parser = new Parser({
  timeout: 20000,
  headers: { 'User-Agent': 'Mozilla/5.0 report-agent/0.1' },
});

function makeId(prefix, url) {
  return crypto.createHash('sha1').update(`${prefix}::${url}`).digest('hex').slice(0, 16);
}

function withinHours(dateStr, hours) {
  if (!dateStr) return true;
  const t = new Date(dateStr).getTime();
  if (isNaN(t)) return true;
  return Date.now() - t < hours * 3600 * 1000;
}

// Hacker News Algolia API — free, no key, unlimited
// docs: https://hn.algolia.com/api
export async function searchHN(query, { limit = 10, hoursBack = 72 } = {}) {
  const sinceTs = Math.floor((Date.now() - hoursBack * 3600 * 1000) / 1000);
  const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=${limit}&numericFilters=created_at_i>${sinceTs}`;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return [];
    const j = await r.json();
    return (j.hits || []).filter((h) => h.url).map((h) => ({
      id: makeId('hn', h.url),
      source: 'HN',
      source_category: 'search-hn',
      title: h.title,
      url: h.url,
      raw_content: `[HN ★${h.points || 0} ${h.num_comments || 0}💬] ${h.story_text || ''}`.slice(0, 600),
      published_at: h.created_at,
      query,
    }));
  } catch (e) {
    return [];
  }
}

// Google News RSS — free, no key, no quota
// URL form: https://news.google.com/rss/search?q=<q>&hl=en-US
export async function searchGNews(query, { limit = 10, hoursBack = 72 } = {}) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}+when:3d&hl=en-US&gl=US&ceid=US:en`;
  try {
    const feed = await parser.parseURL(url);
    return (feed.items || [])
      .slice(0, limit)
      .filter((it) => withinHours(it.isoDate || it.pubDate, hoursBack))
      .map((it) => {
        const link = it.link || '';
        const fullTitle = (it.title || '').trim();
        // Google News 标题尾部的 " - 来源名"
        const sourceMatch = fullTitle.match(/\s*-\s*([^-]+)$/);
        const cleanTitle = sourceMatch ? fullTitle.replace(/\s*-\s*[^-]+$/, '').trim() : fullTitle;
        const sourceName = sourceMatch ? sourceMatch[1].trim() : '';
        // GNews 实际 URL 是代理跳转，无法抓正文。raw_content 用标题+来源+查询词做最小可用上下文
        const synthesized = `[Google News · 关键词: ${query}] 标题: ${cleanTitle}${sourceName ? ' | 来源: ' + sourceName : ''}`;
        return {
          id: makeId('gnews', link),
          source: sourceName ? `Google News (${sourceName})` : 'Google News',
          source_category: 'search-gnews',
          title: cleanTitle,
          url: link,
          raw_content: synthesized,
          published_at: it.isoDate || it.pubDate || null,
          query,
        };
      })
      .filter((it) => it.url && it.title);
  } catch (e) {
    return [];
  }
}

// 把关键词分组拍平：所有 keywords.json 里的词
export function flattenKeywords(keywordsObj) {
  return [...new Set(Object.values(keywordsObj).flat())];
}

// 关键词列表 → 候选 URL 列表（去重 + 各自带原 query 标记）
export async function searchAllKeywords(keywords, { resultsPerQuery = 10, concurrency = 4, onQuery } = {}) {
  const all = [];
  const pool = [...keywords];
  const seen = new Set();
  const total = keywords.length;
  let done = 0;

  async function worker() {
    while (pool.length) {
      const kw = pool.shift();
      const [hn, gn] = await Promise.all([
        searchHN(kw, { limit: resultsPerQuery }),
        searchGNews(kw, { limit: resultsPerQuery }),
      ]);
      for (const it of [...hn, ...gn]) {
        if (!it.url || seen.has(it.url)) continue;
        seen.add(it.url);
        all.push(it);
      }
      done++;
      if (typeof onQuery === 'function') onQuery(done, total, kw);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return all;
}
