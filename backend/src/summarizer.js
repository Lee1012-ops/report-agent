import OpenAI from 'openai';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { getActiveProvider } from './providers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const priority = JSON.parse(
  readFileSync(join(__dirname, '..', '..', 'config', 'priority-products.json'), 'utf8'),
);

const BATCH_SIZE = 8;

const ALLOWED_CATEGORIES = ['AI', 'Web3', '科研', '产研'];
const ALLOWED_TIERS = ['DeSci 产品', 'ASCI 产品', '相关', '边缘'];

function mapToCategory(raw) {
  if (!raw) return null;
  if (ALLOWED_CATEGORIES.includes(raw)) return raw;
  const s = String(raw).toLowerCase();
  if (s.includes('web3') || s.includes('defi') || s.includes('链上') || s.includes('crypto') || s.includes('blockchain')) return 'Web3';
  if (s.includes('科研') || s.includes('research') || s.includes('arxiv') || s.includes('科学') || s.includes('学术')) return '科研';
  if (s.includes('产研') || s.includes('融资') || s.includes('投资') || s.includes('vc') || s.includes('政策') || s.includes('行业')) return '产研';
  if (s.includes('ai') || s.includes('模型') || s.includes('agent') || s.includes('论文')) return 'AI';
  return null;
}

function normalizeCategories(raw) {
  let arr;
  if (Array.isArray(raw)) arr = raw;
  else if (typeof raw === 'string') arr = [raw];
  else arr = [];
  const mapped = arr.map(mapToCategory).filter(Boolean);
  const unique = [...new Set(mapped)];
  return unique.length ? unique : ['AI'];
}

function normalizeTier(raw) {
  if (!raw) return '边缘';
  if (ALLOWED_TIERS.includes(raw)) return raw;
  const s = String(raw).toLowerCase();
  // 历史值兼容
  if (raw === '核心') return '相关';
  if (raw === '主线') return 'DeSci 产品';
  if (s.includes('desci') || (s.includes('web3') && s.includes('科学'))) return 'DeSci 产品';
  if (s.includes('asci') || (s.includes('科研') && (s.includes('工具') || s.includes('ai')))) return 'ASCI 产品';
  if (s.includes('相关') || s.includes('核心') || s.includes('related') || s.includes('core')) return '相关';
  return '边缘';
}

function buildClient(provider) {
  return new OpenAI({ apiKey: provider.apiKey, baseURL: provider.baseURL });
}

const SYSTEM_PROMPT = `你是一个专注于「DeSci 产品」和「科研辅助 AI 工具」两条主线的资深研究员，负责评估新闻动态的相关性和商业化价值。

# 主线 A：Web3 × 科学（DeSci 产品）
代表产品/项目：${priority.tier_a_desci.products.join('、')}
相关概念：${priority.tier_a_desci.concepts.join('、')}

# 主线 B：科研辅助 AI 工具
代表产品/项目：${priority.tier_b_research_ai.products.join('、')}
相关概念：${priority.tier_b_research_ai.concepts.join('、')}

---

对每条新闻，输出严格 JSON 数组（不要 markdown，不要解释），每个元素包含：

- "tier": **四选一**（按命中强度从高到低）
  * "DeSci 产品" — **新闻主体就是**主线 A（DeSci）白名单中的具体产品/项目（${priority.tier_a_desci.products.slice(0, 12).join('、')} 等）发生的事件，不是顺带提及。
    ⚠️ 严格判定：标题或核心叙述对象必须是该产品本身。仅在评论/分析里提到产品名 → "相关" 或 "边缘"
    ⚠️ 反例：「DeFi 协议 LayerZero 涉及多链支持，Molecule 等 DeSci 项目可能受益」→ 主体是 LayerZero/DeFi → "相关"
    ⚠️ 反例：「Pump.fun 销毁代币」→ Pump.fun 不在白名单（白名单是 Pump.science），应归 "边缘"
  * "ASCI 产品" — **新闻主体就是**主线 B（科研辅助 AI 工具）白名单中的具体产品（${priority.tier_b_research_ai.products.slice(0, 12).join('、')} 等）。同样严格判定。
    ⚠️ 反例：「FDA 用 AI 加速临床试验」→ 主体是 FDA/AI 应用，不是某具体科研 AI 工具 → "相关"
    ⚠️ 反例：「中科院发布大模型」→ 不是白名单产品 → "相关"
  * "相关" — 涉及更广义的 DeSci / AI4Science / Web3+AI 主题；或主线公司高管 / 投资方动态；或顺带提及白名单产品但主体不是它
  * "边缘" — 纯 AI、纯 Web3、纯学术、其他完全不沾主线的内容

- "score": 1-5 整数，**评分逻辑**：
  * 5 = DeSci/ASCI 产品 + 重大事件（新融资/合作/重大产品发布/新功能上线/团队重大变动）
  * 4 = DeSci/ASCI 产品 + 常规更新；或 相关 + 重大事件
  * 3 = 相关层级常规内容；或产品级别的边缘性提及
  * 2 = 边缘但有一定信息价值
  * 1 = 完全无关或纯噪音
  **注意**：不在主线上的内容**最高 2 分**。OpenAI/Anthropic 融资若不涉及科研工具方向只能给 2。

- "stage": 商业化阶段（核心层级才填，其他填 null）
  * "上线/付费" / "公测增长" / "Beta/路演" / "概念/Demo" / null

- "summary": 2-3 句中文摘要

- "categories": 数组（1-3 个），从 [AI, Web3, 科研, 产研] 中选

- "tags": 1-4 个简短标签

---

判断步骤（务必按顺序）：
1. 先判 tier：内容是否直接命中主线 A/B 的具体产品列表？
2. 再按 tier + 商业化进度打 score
3. 最后填 categories（多赛道交叉则多打）

输出必须是合法 JSON 数组，长度 = 输入新闻条数，顺序对应。`;

async function summarizeBatch(items, provider, client) {
  const userMsg = items
    .map((it, i) => {
      return `[${i + 1}] 来源: ${it.source} | 标题: ${it.title}\n内容: ${(it.raw_content || '').slice(0, 800)}\n链接: ${it.url}`;
    })
    .join('\n\n---\n\n');

  const resp = await client.chat.completions.create({
    model: provider.model,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userMsg },
    ],
    response_format: { type: 'json_object' },
    max_tokens: 4096,
    temperature: 0.3,
  });

  const text = resp.choices?.[0]?.message?.content || '';

  let parsed;
  try {
    const obj = JSON.parse(text);
    parsed = Array.isArray(obj) ? obj : obj.items || obj.results || Object.values(obj)[0];
  } catch (e) {
    const start = text.indexOf('[');
    const end = text.lastIndexOf(']');
    if (start !== -1 && end !== -1) {
      try { parsed = JSON.parse(text.slice(start, end + 1)); } catch {}
    }
  }
  if (!Array.isArray(parsed)) {
    console.warn('[summarizer] could not extract JSON array from:', text.slice(0, 200));
    return items.map(() => null);
  }
  if (parsed.length !== items.length) {
    console.warn(`[summarizer] length mismatch: got ${parsed.length}, expected ${items.length}`);
  }
  return items.map((_, i) => parsed[i] || null);
}

export async function summarizeItems(items, { onBatch } = {}) {
  if (!items.length) return [];
  const provider = getActiveProvider();
  const client = buildClient(provider);
  console.log(`[summarizer] using provider: ${provider.name} (${provider.model})`);

  const enriched = [];
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const batch = items.slice(i, i + BATCH_SIZE);
    console.log(`[summarizer] batch ${i / BATCH_SIZE + 1}: ${batch.length} items`);
    if (typeof onBatch === 'function') onBatch(i, items.length);
    let summaries;
    try {
      summaries = await summarizeBatch(batch, provider, client);
    } catch (e) {
      console.error('[summarizer] batch failed:', e.message);
      summaries = batch.map(() => null);
    }
    batch.forEach((item, j) => {
      const s = summaries[j];
      enriched.push({
        ...item,
        summary: s?.summary || null,
        score: s?.score ?? null,
        tier: normalizeTier(s?.tier),
        stage: s?.stage || null,
        categories: normalizeCategories(s?.categories ?? s?.category),
        tags: s?.tags || [],
        summarized_by: s ? provider.id : null,
      });
    });
    if (typeof onBatch === 'function') onBatch(Math.min(i + BATCH_SIZE, items.length), items.length);
  }
  return enriched;
}
