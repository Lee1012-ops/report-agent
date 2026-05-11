import Parser from 'rss-parser';
import crypto from 'crypto';

const parser = new Parser({
  timeout: 60000,
  headers: { 'User-Agent': 'Mozilla/5.0 report-agent/0.1' },
  maxRedirects: 5,
});

function makeId(source, url) {
  return crypto.createHash('sha1').update(`${source}::${url}`).digest('hex').slice(0, 16);
}

function withinHours(dateStr, hours) {
  if (!dateStr) return true;
  const d = new Date(dateStr).getTime();
  if (isNaN(d)) return true;
  return Date.now() - d < hours * 3600 * 1000;
}

export async function fetchRSS(source, { hoursBack = 72 } = {}) {
  try {
    const feed = await parser.parseURL(source.url);
    const items = (feed.items || [])
      .filter((it) => withinHours(it.isoDate || it.pubDate, hoursBack))
      .map((it) => {
        const url = it.link || it.guid || '';
        return {
          id: makeId(source.name, url),
          source: source.name,
          source_category: source.category,
          title: (it.title || '').trim(),
          url,
          raw_content: (it.contentSnippet || it.content || it.summary || '').slice(0, 4000),
          published_at: it.isoDate || it.pubDate || null,
        };
      })
      .filter((it) => it.url && it.title);
    return { items, error: null };
  } catch (e) {
    console.warn(`[rss] ${source.name} failed:`, e.message);
    return { items: [], error: e.message };
  }
}
