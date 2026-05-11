import * as cheerio from 'cheerio';
import crypto from 'crypto';

function makeId(url) {
  return crypto.createHash('sha1').update(`gh::${url}`).digest('hex').slice(0, 16);
}

export async function fetchGitHubTrending({ language = '', since = 'daily' } = {}) {
  const url = `https://github.com/trending${language ? '/' + language : ''}?since=${since}`;
  try {
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 report-agent/0.1' },
    });
    const html = await resp.text();
    const $ = cheerio.load(html);
    const items = [];
    $('article.Box-row').each((_, el) => {
      const link = $(el).find('h2 a').attr('href');
      if (!link) return;
      const repo = link.replace(/^\//, '').trim();
      const description = $(el).find('p').text().trim();
      const lang = $(el).find('[itemprop="programmingLanguage"]').text().trim();
      const stars = $(el).find('a.Link--muted').first().text().trim();
      const repoUrl = `https://github.com${link}`;
      items.push({
        id: makeId(repoUrl),
        source: 'GitHub Trending',
        source_category: 'tech',
        title: `${repo}${lang ? ` (${lang})` : ''} ★${stars}`,
        url: repoUrl,
        raw_content: description || repo,
        published_at: new Date().toISOString(),
      });
    });
    return items.slice(0, 25);
  } catch (e) {
    console.warn('[github-trending] failed:', e.message);
    return [];
  }
}
