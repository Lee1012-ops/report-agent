import * as cheerio from 'cheerio';
import crypto from 'crypto';

function makeId(url) {
  return crypto.createHash('sha1').update(`hf::${url}`).digest('hex').slice(0, 16);
}

export async function fetchHFPapers() {
  const url = 'https://huggingface.co/papers';
  try {
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 report-agent/0.1' },
    });
    const html = await resp.text();
    const $ = cheerio.load(html);
    const items = [];
    $('article').each((_, el) => {
      const a = $(el).find('a[href^="/papers/"]').first();
      const href = a.attr('href');
      if (!href) return;
      const title = a.text().trim() || $(el).find('h3').text().trim();
      const summary = $(el).find('p').first().text().trim();
      const paperUrl = `https://huggingface.co${href}`;
      if (!title) return;
      items.push({
        id: makeId(paperUrl),
        source: 'HuggingFace Daily Papers',
        source_category: 'tech',
        title,
        url: paperUrl,
        raw_content: summary,
        published_at: new Date().toISOString(),
      });
    });
    const seen = new Set();
    return items.filter((it) => (seen.has(it.url) ? false : seen.add(it.url))).slice(0, 30);
  } catch (e) {
    console.warn('[hf-papers] failed:', e.message);
    return [];
  }
}
