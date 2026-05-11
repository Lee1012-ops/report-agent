// 时间新鲜度判定
// 硬边界：72 小时（3 天内必须，否则丢弃）
// 软边界：48 小时（48h 内为"前一天最新"，优先级更高）
// 软软边界：24 小时（24h 内为"今天发布"，最优先）

export const HARD_HOURS = 72;
export const SOFT_HOURS = 48;
export const VERY_FRESH_HOURS = 24;

// 来源不带时间戳：信任源本身（trending/papers/搜索结果都是当天的）
const NO_TIMESTAMP_SOURCES = new Set([
  'github-trending',
  'qwen-discovery',
  'sogou-discovery',
  'search-hn',     // HN 一般有 created_at，但兜底跳过
]);

function hoursAgo(ts) {
  if (!ts) return Infinity;
  const t = new Date(ts).getTime();
  if (isNaN(t)) return Infinity;
  return (Date.now() - t) / (3600 * 1000);
}

// 严格判定：超过硬边界丢弃
export function isFreshEnough(item) {
  if (!item.published_at) {
    // 无时间戳：来源在白名单里就放过，否则丢
    return NO_TIMESTAMP_SOURCES.has(item.source_category);
  }
  return hoursAgo(item.published_at) <= HARD_HOURS;
}

// 新鲜度等级（用于排序）：越新越大
export function freshnessTier(item) {
  if (!item.published_at) return NO_TIMESTAMP_SOURCES.has(item.source_category) ? 1 : 0;
  const h = hoursAgo(item.published_at);
  if (h <= VERY_FRESH_HOURS) return 3;   // 24h 内
  if (h <= SOFT_HOURS) return 2;          // 48h 内
  if (h <= HARD_HOURS) return 1;          // 72h 内
  return 0;                               // 超界
}

// 过滤一批 items，返回 { kept, dropped }
export function filterByFreshness(items) {
  const kept = [];
  let dropped = 0;
  for (const it of items) {
    if (isFreshEnough(it)) kept.push(it);
    else dropped++;
  }
  return { kept, dropped };
}
