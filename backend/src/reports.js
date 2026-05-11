// 把核心新闻写成 markdown 报告
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
// 项目根目录下的 daily-push-report，按飞书群分子目录
const REPORTS_ROOT = join(__dirname, '..', '..', 'daily-push-report');

// 文件名安全化（中文字符保留，去除路径分隔符等）
function sanitize(name) {
  return String(name || 'unknown').replace(/[/\\:*?"<>|]/g, '_').trim() || 'unknown';
}

function group(items, featuredSet = new Set()) {
  const featured = items.filter((i) => featuredSet.has(i.id));
  const remaining = items.filter((i) => !featuredSet.has(i.id));
  return {
    featured,
    desci: remaining.filter((i) => i.tier === 'DeSci 产品'),
    asci: remaining.filter((i) => i.tier === 'ASCI 产品'),
    related: remaining.filter((i) => i.tier === '相关'),
    others: remaining.filter((i) =>
      i.tier !== 'DeSci 产品' && i.tier !== 'ASCI 产品' && i.tier !== '相关',
    ),
  };
}

function renderItem(it) {
  const score = `${'★'.repeat(it.score || 0)}${'☆'.repeat(5 - (it.score || 0))}`;
  const cats = (it.categories || []).join('/');
  const stage = it.stage ? ` · ${it.stage}` : '';
  const tags = (it.tags || []).map((t) => `\`#${t}\``).join(' ');
  return [
    `### [${it.title}](${it.url})`,
    `${score} · \`${cats}${stage}\` · *${it.source}* ${tags ? '· ' + tags : ''}`,
    '',
    it.summary || '',
    '',
  ].join('\n');
}

function renderSection(title, list) {
  if (!list.length) return '';
  return `\n## ${title}（${list.length}）\n\n` + list.map(renderItem).join('\n');
}

export function renderMarkdown(date, items, { intro, featuredIds = [] } = {}) {
  const featuredSet = new Set(featuredIds);
  const { featured, desci, asci, related, others } = group(items, featuredSet);
  let md = `# 📰 每日精选简报 · ${date}\n\n`;
  if (intro && intro.trim()) {
    md += `> ${intro.trim().split('\n').join('\n> ')}\n\n`;
  }
  md += `共 **${items.length}** 条`;
  if (featured.length) md += ` · 🔥 重点 ${featured.length}`;
  md += ` · DeSci ${desci.length} · ASCI ${asci.length} · 相关 ${related.length} · 其他 ${others.length}\n`;
  md += renderSection('🔥 重点新闻', featured);
  md += renderSection('🧬 DeSci 产品', desci);
  md += renderSection('🤖 ASCI 产品', asci);
  md += renderSection('★ 相关', related);
  md += renderSection('其他', others);
  md += `\n---\n*Generated at ${new Date().toISOString()}*\n`;
  return md;
}

export function writeReport(date, items, { meta = {}, intro, featuredIds = [] } = {}) {
  // 按飞书群分子目录：daily-push-report/<botName>/<stamp>.md
  const botFolder = sanitize(meta.botName || meta.bot || 'unknown');
  const dir = join(REPORTS_ROOT, botFolder);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

  const md = renderMarkdown(date, items, { intro, featuredIds });

  const ts = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${date}-${pad(ts.getHours())}${pad(ts.getMinutes())}${pad(ts.getSeconds())}`;
  const archivePath = join(dir, `${stamp}.md`);

  const header = [
    '<!-- 此文件为推送时刻归档，不会被覆盖 -->',
    `<!-- pushed_at: ${ts.toISOString()} -->`,
    meta.bot ? `<!-- bot_id: ${meta.bot} -->` : '',
    meta.botName ? `<!-- bot_name: ${meta.botName} -->` : '',
    meta.mode ? `<!-- mode: ${meta.mode} -->` : '',
    `<!-- count: ${items.length} -->`,
    '',
  ].filter(Boolean).join('\n');
  writeFileSync(archivePath, header + '\n' + md, 'utf8');

  return { archivePath };
}
