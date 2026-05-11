// 飞书 / Lark 群机器人 webhook 推送（支持多 bot 切换）
import { resolveBot } from './lark-bots.js';

function tierEmoji(tier) {
  if (tier === 'DeSci 产品') return '🧬';
  if (tier === 'ASCI 产品') return '🤖';
  if (tier === '相关') return '★';
  return '·';
}
function scoreBar(score) {
  return '★'.repeat(score) + '☆'.repeat(5 - score);
}

function renderItem(it, prefixEmoji) {
  const stage = it.stage ? ` · ${it.stage}` : '';
  const cats = (it.categories || []).join('/');
  const emoji = prefixEmoji || tierEmoji(it.tier);
  return (
    `${emoji} **[${it.title}](${it.url})**\n` +
    `${scoreBar(it.score || 0)} \`${cats}${stage}\` · ${it.source}\n` +
    `${it.summary || ''}`
  );
}

function buildCard(date, items, { keyword, intro, featuredIds = [] } = {}) {
  const elements = [];
  const featuredSet = new Set(featuredIds);

  // 引导词
  if (intro && intro.trim()) {
    elements.push({
      tag: 'div',
      text: { tag: 'lark_md', content: intro.trim() },
    });
    elements.push({ tag: 'hr' });
  }

  const featured = items.filter((i) => featuredSet.has(i.id));
  const remaining = items.filter((i) => !featuredSet.has(i.id));
  const desci = remaining.filter((i) => i.tier === 'DeSci 产品');
  const asci = remaining.filter((i) => i.tier === 'ASCI 产品');
  const related = remaining.filter((i) => i.tier === '相关');
  const others = remaining.filter((i) =>
    i.tier !== 'DeSci 产品' && i.tier !== 'ASCI 产品' && i.tier !== '相关',
  );

  function addSection(title, list, prefixEmoji) {
    if (!list.length) return;
    elements.push({
      tag: 'div',
      text: { tag: 'lark_md', content: `**${title}（${list.length}）**` },
    });
    for (const it of list) {
      elements.push({
        tag: 'div',
        text: { tag: 'lark_md', content: renderItem(it, prefixEmoji) },
      });
      elements.push({ tag: 'hr' });
    }
  }

  addSection('🔥 重点新闻', featured, '🔥');
  addSection('🧬 DeSci 产品', desci);
  addSection('🤖 ASCI 产品', asci);
  addSection('★ 相关', related);
  addSection('其他', others);

  return {
    msg_type: 'interactive',
    card: {
      config: { wide_screen_mode: true },
      header: {
        title: {
          tag: 'plain_text',
          content: `📰 每日简报 · ${date}（${items.length} 条精选）${keyword ? ' ' + keyword : ''}`,
        },
        template: 'blue',
      },
      elements,
    },
  };
}

function chunkItems(items, perBatch = 8) {
  const chunks = [];
  for (let i = 0; i < items.length; i += perBatch) {
    chunks.push(items.slice(i, i + perBatch));
  }
  return chunks;
}

export async function pushToLark(date, items, botId, opts = {}) {
  const bot = resolveBot(botId); // throws if missing
  if (!items.length) return { sent: 0, bot: bot.id };

  const { intro, featuredIds = [] } = opts;
  const batches = chunkItems(items, 8);
  let sent = 0;
  for (let i = 0; i < batches.length; i++) {
    const dateLabel = batches.length > 1 ? `${date} (${i + 1}/${batches.length})` : date;
    // 引导词只在第一批中带
    const card = buildCard(dateLabel, batches[i], {
      keyword: bot.keyword,
      intro: i === 0 ? intro : null,
      featuredIds,
    });
    const resp = await fetch(bot.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(card),
      signal: AbortSignal.timeout(15000),
    });
    const j = await resp.json().catch(() => ({}));
    if (j.code && j.code !== 0) {
      throw new Error(`Lark "${bot.name}" error ${j.code}: ${j.msg || ''}`);
    }
    sent += batches[i].length;
    if (i < batches.length - 1) await new Promise((r) => setTimeout(r, 500));
  }
  return { sent, bot: bot.id, name: bot.name, batches: batches.length };
}
