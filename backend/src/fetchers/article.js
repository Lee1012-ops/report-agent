import { extract } from '@extractus/article-extractor';
import * as cheerio from 'cheerio';

const TIMEOUT = parseInt(process.env.ARTICLE_FETCH_TIMEOUT_MS || '12000', 10);
const CONCURRENCY = parseInt(process.env.ARTICLE_FETCH_CONCURRENCY || '4', 10);
const MAX_CONTENT_LEN = 4000;

const SKIP_HOSTS = new Set([
  'www.bloomberg.com', 'bloomberg.com',
  'www.wsj.com', 'wsj.com',
  'www.ft.com', 'ft.com',
  'www.economist.com', 'economist.com',
  'www.nytimes.com', 'nytimes.com',
  'www.theinformation.com', 'theinformation.com',
  'twitter.com', 'x.com',
  'www.youtube.com', 'youtube.com', 'youtu.be',
  'news.google.com',  // Google News 是代理跳转，正文抓不到
]);

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36';

function shouldSkip(url) {
  try {
    const u = new URL(url);
    return SKIP_HOSTS.has(u.hostname);
  } catch { return true; }
}

function stripHtml(s) {
  return String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

// 兜底：抓页面 og:description / meta description
async function fetchMetaFallback(url) {
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(TIMEOUT),
      redirect: 'follow',
    });
    if (!r.ok) return null;
    const html = await r.text();
    const $ = cheerio.load(html);
    const og = $('meta[property="og:description"]').attr('content')
      || $('meta[name="description"]').attr('content')
      || $('meta[name="twitter:description"]').attr('content')
      || '';
    const ogTitle = $('meta[property="og:title"]').attr('content')
      || $('title').text();
    const text = stripHtml(og);
    if (text.length < 50) return null;
    return {
      title: stripHtml(ogTitle) || null,
      content: text.slice(0, MAX_CONTENT_LEN),
      via: 'og',
    };
  } catch {
    return null;
  }
}

export async function fetchArticle(url) {
  if (shouldSkip(url)) return null;
  // Step 1: 用 article-extractor
  try {
    const article = await extract(url, {}, { signal: AbortSignal.timeout(TIMEOUT) });
    if (article) {
      const text = stripHtml(article.content || article.description || '');
      if (text.length >= 100) {
        return {
          title: article.title || null,
          content: text.slice(0, MAX_CONTENT_LEN),
          author: article.author || null,
          published: article.published || null,
          via: 'extractor',
        };
      }
    }
  } catch {}
  // Step 2: og/meta 兜底
  return await fetchMetaFallback(url);
}

// Batch with concurrency limit
export async function enrichWithArticles(items, { onProgress } = {}) {
  let i = 0;
  let ok = 0, fail = 0;
  let viaExtractor = 0, viaOg = 0;
  const queue = [...items];
  const total = items.length;

  async function worker() {
    while (queue.length) {
      const it = queue.shift();
      const idx = ++i;
      const article = await fetchArticle(it.url);
      if (article) {
        it.raw_content = article.content;
        if (article.title && article.title.length > it.title.length) {
          it.title = article.title;
        }
        ok++;
        if (article.via === 'extractor') viaExtractor++;
        else if (article.via === 'og') viaOg++;
      } else {
        fail++;
      }
      if (typeof onProgress === 'function') onProgress(idx, total, ok);
      if (idx % 20 === 0) {
        console.log(`[article] progress ${idx}/${total} (ok=${ok} [ext=${viaExtractor}/og=${viaOg}], fail=${fail})`);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  console.log(`[article] done: ${ok} ok (extractor=${viaExtractor}, og=${viaOg}), ${fail} failed (of ${total})`);
  return { items, ok, fail, viaExtractor, viaOg };
}
