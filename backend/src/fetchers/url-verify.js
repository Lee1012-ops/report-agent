// HEAD-then-GET 验证 URL 是否真实可达，过滤千问/LLM 幻觉链接
const TIMEOUT = 10000;

async function probe(url, method = 'HEAD') {
  try {
    const r = await fetch(url, {
      method,
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT),
      headers: { 'User-Agent': 'Mozilla/5.0 report-agent/0.1 url-verify' },
    });
    return r.ok || (r.status >= 200 && r.status < 400);
  } catch {
    return false;
  }
}

export async function verifyUrl(url) {
  if (!url || !/^https?:\/\//.test(url)) return false;
  // 一些站点禁 HEAD，回落到 GET
  if (await probe(url, 'HEAD')) return true;
  return probe(url, 'GET');
}

// 并发验证一批 URL，返回 [{url, ok}]
export async function verifyUrls(urls, { concurrency = 8 } = {}) {
  const results = new Map();
  const queue = [...urls];
  async function worker() {
    while (queue.length) {
      const u = queue.shift();
      results.set(u, await verifyUrl(u));
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return results;
}
