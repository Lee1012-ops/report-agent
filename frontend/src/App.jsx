import { useEffect, useState } from 'react';

const TABS = [
  { key: 'all', label: '全部' },
  { key: 'AI', label: 'AI' },
  { key: 'Web3', label: 'Web3' },
  { key: '科研', label: '科研' },
  { key: '产研', label: '产研' },
];

const TIER_BADGES = {
  'DeSci 产品': { cls: 'bg-rose-600 text-white', label: '🧬 DeSci' },
  'ASCI 产品': { cls: 'bg-violet-600 text-white', label: '🤖 ASCI' },
  '相关': { cls: 'bg-emerald-600 text-white', label: '★ 相关' },
  '边缘': { cls: 'bg-zinc-100 text-zinc-400', label: '边缘' },
};

// 高亮匹配关键词
function highlight(text, terms) {
  if (!terms?.length || !text) return text;
  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).filter(Boolean);
  if (!escaped.length) return text;
  const re = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = String(text).split(re);
  return parts.map((p, i) =>
    re.test(p) ? <mark key={i} className="bg-yellow-200 px-0.5 rounded">{p}</mark> : p
  );
}

function relativeTime(ts) {
  if (!ts) return null;
  const t = new Date(ts).getTime();
  if (isNaN(t)) return null;
  const h = (Date.now() - t) / 3600000;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}m`;
  if (h < 24) return `${Math.round(h)}h`;
  return `${Math.round(h / 24)}d`;
}

function NewsCard({ item, onToggleApprove, onChangeTier, highlightTerms = [] }) {
  const tierBadge = TIER_BADGES[item.tier] || TIER_BADGES['边缘'];
  const pushed = !!item.pushed_at;
  const approved = !!item.approved;
  const rel = relativeTime(item.published_at);

  let outerCls = 'bg-white rounded-lg border p-4 hover:shadow-md transition ';
  if (approved) outerCls += 'border-amber-300 ring-2 ring-amber-100';
  else if (item.tier === 'DeSci 产品') outerCls += 'border-rose-200 ring-1 ring-rose-100';
  else if (item.tier === 'ASCI 产品') outerCls += 'border-violet-200 ring-1 ring-violet-100';
  else if (item.tier === '相关') outerCls += 'border-emerald-200 ring-1 ring-emerald-100';
  else outerCls += 'border-zinc-200';

  return (
    <div className={outerCls}>
      <div className="flex items-start justify-between gap-3 mb-2">
        <label className="flex items-start gap-2 flex-1 cursor-pointer">
          <input
            type="checkbox"
            checked={approved}
            onChange={() => onToggleApprove(item.id, !approved)}
            className="mt-1 w-4 h-4 accent-amber-500 cursor-pointer"
            title={pushed ? '已推送过；勾选 + 点 ↻ 可再推一次' : '勾选保存到 MD + 推送飞书'}
          />
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-zinc-900 hover:text-blue-600 leading-snug flex-1"
            onClick={(e) => e.stopPropagation()}
          >
            {highlight(item.title, highlightTerms)}
          </a>
        </label>
        <div className="shrink-0 flex items-center gap-1.5">
          <select
            value={item.tier || '边缘'}
            onChange={(e) => {
              const newTier = e.target.value;
              if (newTier === item.tier) return;
              if (!confirm(`将「${item.title.slice(0, 30)}…」\n从「${item.tier}」改为「${newTier}」？`)) {
                // 取消：让 select 显式回到旧值（防止 DOM 闪烁）
                e.target.value = item.tier;
                return;
              }
              onChangeTier(item.id, newTier);
            }}
            onClick={(e) => e.stopPropagation()}
            className={`text-xs px-2 py-0.5 rounded font-medium border-0 cursor-pointer appearance-none focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-blue-300 ${tierBadge.cls}`}
            title="点击切换标签"
            style={{
              paddingRight: '1.5rem',
              backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='${item.tier === '边缘' ? '%23a1a1aa' : '%23ffffff'}'><path d='M3 5l3 3 3-3z'/></svg>")`,
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'right 0.35rem center',
            }}
          >
            <option value="DeSci 产品">🧬 DeSci</option>
            <option value="ASCI 产品">🤖 ASCI</option>
            <option value="相关">★ 相关</option>
            <option value="边缘">· 边缘</option>
          </select>
        </div>
      </div>
      {item.summary && (
        <p className="text-sm text-zinc-700 leading-relaxed mb-2 pl-6">
          {highlight(item.summary, highlightTerms)}
        </p>
      )}
      <div className="flex items-center gap-2 flex-wrap text-xs text-zinc-500 pl-6">
        <span className="px-1.5 py-0.5 bg-zinc-100 rounded">{item.source}</span>
        {rel && (
          <span
            className={`px-1.5 py-0.5 rounded ${
              rel.endsWith('h') || rel.endsWith('m') ? 'bg-emerald-50 text-emerald-700' :
              parseInt(rel) <= 2 ? 'bg-yellow-50 text-yellow-700' :
              'bg-zinc-50 text-zinc-500'
            }`}
            title={new Date(item.published_at).toLocaleString()}
          >
            {rel} 前
          </span>
        )}
        {item.stage && (
          <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 rounded font-medium">
            {item.stage}
          </span>
        )}
        {(item.categories || []).map((c) => (
          <span key={c} className="px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded font-medium">
            {c}
          </span>
        ))}
        {(item.tags || []).map((t) => (
          <span key={t} className="px-1.5 py-0.5 bg-zinc-50 text-zinc-500 rounded">
            #{t}
          </span>
        ))}
        {pushed && (
          <span className="px-1.5 py-0.5 bg-amber-50 text-amber-700 rounded font-medium">
            ✓ 已推送
          </span>
        )}
        {item.summarized_by && (
          <span className="ml-auto px-1.5 py-0.5 text-zinc-400 italic">{item.summarized_by}</span>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [data, setData] = useState({ date: '', items: [] });
  const [tab, setTab] = useState('all');
  const [keywordInput, setKeywordInput] = useState('');
  const [activeKeywords, setActiveKeywords] = useState([]); // 用户激活的关键词
  const [keywordCatalog, setKeywordCatalog] = useState(null);
  const [showKeywordPanel, setShowKeywordPanel] = useState(false);
  const [newKeyword, setNewKeyword] = useState('');
  const [savingKeyword, setSavingKeyword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [health, setHealth] = useState(null);
  const [providers, setProviders] = useState([]);
  const [activeProvider, setActiveProvider] = useState(null);
  const [discoveryProviders, setDiscoveryProviders] = useState([]);
  const [activeDiscovery, setActiveDiscovery] = useState(null);
  const [switching, setSwitching] = useState(false);
  const [tierFilter, setTierFilter] = useState(localStorage.getItem('tierFilter') || '全部');
  const [pushing, setPushing] = useState(false);
  const [sources, setSources] = useState(null);
  const [showSources, setShowSources] = useState(false);
  const [editingTime, setEditingTime] = useState(false);
  const [scheduleTime, setScheduleTime] = useState('09:30');
  const [larkBots, setLarkBots] = useState([]);
  const [activeLarkBot, setActiveLarkBot] = useState(localStorage.getItem('larkBot') || 'personal');
  const [blocklist, setBlocklist] = useState([]);
  const [newBlockword, setNewBlockword] = useState('');
  const [pushPreview, setPushPreview] = useState(null); // {items, intro, featured: Set<id>}
  const [dragId, setDragId] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const r = await fetch('/api/today?minScore=0');
      const j = await r.json();
      setData(j);
    } finally {
      setLoading(false);
    }
  }

  async function loadHealth() {
    try {
      const r = await fetch('/api/health');
      setHealth(await r.json());
    } catch {}
  }

  // 抓取中时加快轮询
  useEffect(() => {
    if (!health?.pipelineRunning) return;
    const t = setInterval(loadHealth, 1500);
    return () => clearInterval(t);
  }, [health?.pipelineRunning]);

  async function loadProviders() {
    try {
      const r = await fetch('/api/providers');
      const j = await r.json();
      setProviders(j.providers || []);
      setActiveProvider(j.active);
      setDiscoveryProviders(j.discoveryProviders || []);
      setActiveDiscovery(j.activeDiscovery);
    } catch {}
  }

  async function loadSources() {
    try {
      const r = await fetch('/api/sources-summary');
      setSources(await r.json());
    } catch {}
  }

  async function loadKeywords() {
    try {
      const r = await fetch('/api/keywords');
      setKeywordCatalog(await r.json());
    } catch {}
  }

  async function addUserKeyword() {
    const kw = newKeyword.trim();
    if (!kw) return;
    setSavingKeyword(true);
    try {
      const r = await fetch('/api/keywords', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: kw }),
      });
      const j = await r.json();
      if (j.error) {
        alert('添加失败：' + j.error);
        return;
      }
      setNewKeyword('');
      await loadKeywords();
    } finally {
      setSavingKeyword(false);
    }
  }

  async function deleteUserKeyword(kw) {
    if (!confirm(`删除关键词「${kw}」？`)) return;
    try {
      await fetch(`/api/keywords/${encodeURIComponent(kw)}`, { method: 'DELETE' });
      // 同时从激活列表里移除
      setActiveKeywords((cur) => cur.filter((k) => k !== kw));
      await loadKeywords();
    } catch (e) {
      alert('删除失败：' + e.message);
    }
  }

  async function loadBlocklist() {
    try {
      const r = await fetch('/api/blocklist');
      const j = await r.json();
      setBlocklist(j.blocklist || []);
    } catch {}
  }

  async function addBlockword() {
    const kw = newBlockword.trim();
    if (!kw) return;
    try {
      const r = await fetch('/api/blocklist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: kw }),
      });
      const j = await r.json();
      if (j.error) {
        alert('添加失败：' + j.error);
        return;
      }
      setNewBlockword('');
      setBlocklist(j.blocklist || []);
    } catch (e) {
      alert('添加失败：' + e.message);
    }
  }

  async function deleteBlockword(kw) {
    try {
      const r = await fetch(`/api/blocklist/${encodeURIComponent(kw)}`, { method: 'DELETE' });
      const j = await r.json();
      setBlocklist(j.blocklist || []);
    } catch (e) {
      alert('删除失败：' + e.message);
    }
  }

  async function loadLarkBots() {
    try {
      const r = await fetch('/api/lark-bots');
      const j = await r.json();
      setLarkBots(j.bots || []);
      // 如果当前选中的 bot 不可用，切到第一个可用的
      const stored = localStorage.getItem('larkBot') || j.default;
      const found = (j.bots || []).find((b) => b.id === stored && b.available);
      if (found) setActiveLarkBot(stored);
      else {
        const first = (j.bots || []).find((b) => b.available);
        if (first) setActiveLarkBot(first.id);
      }
    } catch {}
  }

  async function saveSchedule() {
    try {
      const r = await fetch('/api/cron-schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ time: scheduleTime }),
      });
      const j = await r.json();
      if (j.error) {
        alert('保存失败：' + j.error);
        return;
      }
      setEditingTime(false);
      await loadHealth();
    } catch (e) {
      alert('保存失败：' + e.message);
    }
  }

  async function toggleCronEnabled() {
    const cur = !!health?.schedule?.enabled;
    const next = !cur;
    if (cur && !confirm('关闭定时抓取后，每天不会自动跑，需要手动点「立即抓取」。继续？')) return;
    try {
      const r = await fetch('/api/cron-enabled', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      });
      const j = await r.json();
      if (j.error) {
        alert('切换失败：' + j.error);
        return;
      }
      await loadHealth();
    } catch (e) {
      alert('切换失败：' + e.message);
    }
  }

  async function switchProvider(id) {
    setSwitching(true);
    try {
      const r = await fetch('/api/active-provider', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const j = await r.json();
      if (j.error) {
        alert('切换失败：' + j.error);
        return;
      }
      setActiveProvider(j.active);
    } finally {
      setSwitching(false);
    }
  }

  async function switchDiscovery(id) {
    setSwitching(true);
    try {
      const r = await fetch('/api/active-discovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const j = await r.json();
      if (j.error) {
        alert('切换失败：' + j.error);
        return;
      }
      setActiveDiscovery(j.activeDiscovery);
    } finally {
      setSwitching(false);
    }
  }

  useEffect(() => {
    load();
    loadHealth();
    loadProviders();
    loadSources();
    loadLarkBots();
    loadKeywords();
    loadBlocklist();
    const t = setInterval(loadHealth, 5000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (health?.schedule?.time) setScheduleTime(health.schedule.time);
  }, [health?.schedule?.time]);

  async function toggleApprove(id, approved) {
    // 乐观更新
    setData((d) => ({
      ...d,
      items: d.items.map((it) => (it.id === id ? { ...it, approved } : it)),
    }));
    try {
      await fetch(`/api/items/${id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approved }),
      });
    } catch (e) {
      // 回滚
      setData((d) => ({
        ...d,
        items: d.items.map((it) => (it.id === id ? { ...it, approved: !approved } : it)),
      }));
    }
  }

  async function changeTier(id, tier) {
    const prevTier = data.items.find((it) => it.id === id)?.tier;
    setData((d) => ({
      ...d,
      items: d.items.map((it) => (it.id === id ? { ...it, tier } : it)),
    }));
    try {
      const r = await fetch(`/api/items/${id}/tier`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier }),
      });
      const j = await r.json();
      if (j.error) throw new Error(j.error);
    } catch (e) {
      // 回滚
      setData((d) => ({
        ...d,
        items: d.items.map((it) => (it.id === id ? { ...it, tier: prevTier } : it)),
      }));
      alert('修改失败：' + e.message);
    }
  }

  // 打开预览编辑框
  function openPushPreview() {
    const TIER_ORDER_LOCAL = { 'DeSci 产品': 0, 'ASCI 产品': 1, '相关': 2, '边缘': 3 };
    const items = data.items
      .filter((it) => it.approved)
      .sort((a, b) => (TIER_ORDER_LOCAL[a.tier] ?? 4) - (TIER_ORDER_LOCAL[b.tier] ?? 4));
    if (!items.length) {
      alert('没有勾选的内容');
      return;
    }
    setPushPreview({
      items,
      intro: '今日精选 AI×Web3×科研动态，欢迎查看。',
      featured: new Set(),
      overrides: {},
    });
  }

  function updateOverride(id, field, value) {
    setPushPreview((p) => ({
      ...p,
      overrides: { ...p.overrides, [id]: { ...p.overrides[id], [field]: value } },
    }));
  }

  function resetOverride(id) {
    setPushPreview((p) => {
      const { [id]: _, ...rest } = p.overrides;
      return { ...p, overrides: rest };
    });
  }

  async function confirmPush() {
    if (!pushPreview) return;
    setPushing(true);
    try {
      const r = await fetch('/api/push-approved', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'all',
          bot: activeLarkBot,
          intro: pushPreview.intro,
          featuredIds: Array.from(pushPreview.featured),
          overrides: pushPreview.overrides,
        }),
      });
      const j = await r.json();
      if (j.error) {
        alert('推送失败：' + j.error);
      } else if (j.sent === 0) {
        alert(j.message || '没有可推送的内容');
      } else {
        const lines = [`✓ 已推送 ${j.sent} 条到飞书`];
        if (j.archivePath) lines.push(`📦 已归档: ${j.archivePath}`);
        alert(lines.join('\n'));
        setPushPreview(null);
        await load();
      }
    } catch (e) {
      alert('推送失败：' + e.message);
    } finally {
      setPushing(false);
    }
  }

  function toggleFeatured(id) {
    setPushPreview((p) => {
      const f = new Set(p.featured);
      if (f.has(id)) f.delete(id);
      else f.add(id);
      return { ...p, featured: f };
    });
  }

  async function fetchNow() {
    setRefreshing(true);
    try {
      await fetch('/api/fetch-now', { method: 'POST' });
      const poll = setInterval(async () => {
        const r = await fetch('/api/health');
        const h = await r.json();
        setHealth(h);
        if (!h.pipelineRunning) {
          clearInterval(poll);
          await load();
          setRefreshing(false);
        }
      }, 3000);
    } catch (e) {
      setRefreshing(false);
    }
  }

  const tierAllowed = (t) => {
    if (tierFilter === '全部') return true;
    if (tierFilter === '产品') return t === 'DeSci 产品' || t === 'ASCI 产品';
    if (tierFilter === 'DeSci') return t === 'DeSci 产品';
    if (tierFilter === 'ASCI') return t === 'ASCI 产品';
    if (tierFilter === '产品+相关') return t === 'DeSci 产品' || t === 'ASCI 产品' || t === '相关';
    if (tierFilter === '相关') return t === '相关';
    return true;
  };

  // 关键词搜索：手动输入（按空格分多个，全部 OR 命中）+ 激活的快捷关键词（OR）
  const allTerms = [
    ...keywordInput.split(/\s+/).filter(Boolean),
    ...activeKeywords,
  ];
  const matchKeywords = (it) => {
    if (!allTerms.length) return true;
    const hay = `${it.title} ${it.summary || ''} ${(it.tags || []).join(' ')} ${(it.categories || []).join(' ')}`.toLowerCase();
    return allTerms.some((kw) => hay.includes(kw.toLowerCase()));
  };

  // 屏蔽词：命中任意一个即过滤掉
  const isBlocked = (it) => {
    if (!blocklist.length) return false;
    const hay = `${it.title} ${it.summary || ''} ${(it.tags || []).join(' ')}`.toLowerCase();
    return blocklist.some((kw) => hay.includes(String(kw).toLowerCase()));
  };

  const blockedCount = data.items.filter(isBlocked).length;

  const TIER_ORDER = { 'DeSci 产品': 0, 'ASCI 产品': 1, '相关': 2, '边缘': 3 };

  // 新鲜度权重（小=新）
  const freshnessRank = (it) => {
    if (!it.published_at) return 4;
    const hours = (Date.now() - new Date(it.published_at).getTime()) / 3600000;
    if (isNaN(hours)) return 4;
    if (hours <= 24) return 0;
    if (hours <= 48) return 1;
    if (hours <= 72) return 2;
    return 5;
  };

  const filtered = data.items.filter((it) => {
    if (isBlocked(it)) return false;
    if (!tierAllowed(it.tier || '边缘')) return false;
    if (tab !== 'all' && !(it.categories || []).includes(tab)) return false;
    if (!matchKeywords(it)) return false;
    return true;
  }).sort((a, b) => {
    const ao = TIER_ORDER[a.tier] ?? 3;
    const bo = TIER_ORDER[b.tier] ?? 3;
    if (ao !== bo) return ao - bo;
    const fa = freshnessRank(a);
    const fb = freshnessRank(b);
    if (fa !== fb) return fa - fb;
    return (b.score ?? 0) - (a.score ?? 0);
  });

  const counts = TABS.reduce((acc, t) => {
    const base = data.items.filter((i) => !isBlocked(i) && tierAllowed(i.tier || '边缘') && matchKeywords(i));
    if (t.key === 'all') acc[t.key] = base.length;
    else acc[t.key] = base.filter((i) => (i.categories || []).includes(t.key)).length;
    return acc;
  }, {});

  const tierCounts = ['DeSci 产品', 'ASCI 产品', '相关', '边缘'].reduce((acc, t) => {
    acc[t] = data.items.filter((i) => (i.tier || '边缘') === t).length;
    return acc;
  }, {});

  const pendingCount = data.items.filter((i) => i.approved && !i.pushed_at).length;
  const approvedCount = data.items.filter((i) => i.approved).length;

  const activeProviderObj = providers.find((p) => p.id === activeProvider);

  return (
    <div className="min-h-screen">
      <header className="bg-white border-b border-zinc-200 sticky top-0 z-10">
        <div className="max-w-6xl ml-16 mr-auto px-6 py-4 flex items-start justify-between gap-6">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-semibold text-zinc-900">新闻抓取 Agent</h1>
            <div className="text-xs text-zinc-500 mt-1 flex items-center gap-x-4 gap-y-1 flex-wrap">
              <span className="font-medium text-zinc-700">{data.date}</span>
              <span>
                {data.items.length} 条
                {allTerms.length > 0 && ` · 过滤 ${filtered.length}/${data.items.length}`}
                {blockedCount > 0 && <span className="text-zinc-400 ml-1" title={`屏蔽词命中：${blocklist.join(', ')}`}>· 屏蔽 {blockedCount}</span>}
              </span>
              {health?.lastRun?.at && (() => {
                const lr = health.lastRun;
                const hasErr = lr.error || (lr.errors && lr.errors.length > 0);
                const hasWarn = lr.warnings && lr.warnings.length > 0;
                const status = hasErr ? '❌' : hasWarn ? '⚠️' : '✓';
                const statusCls = hasErr ? 'text-red-600' : hasWarn ? 'text-amber-600' : 'text-emerald-600';
                return (
                  <span title={new Date(lr.at).toLocaleString()}>
                    上次抓取 <span className="font-mono text-zinc-700">
                      {new Date(lr.at).toLocaleTimeString('zh-CN', { hour12: false })}
                    </span>
                    <span className="text-zinc-400 ml-1">
                      ({lr.trigger === 'cron' ? '定时' : '手动'})
                    </span>
                    <span className={`ml-1 ${statusCls}`}>{status}</span>
                    {!hasErr && lr.summarized != null && (
                      <span className="text-zinc-400 ml-1">入库 {lr.inserted}/{lr.summarized}</span>
                    )}
                  </span>
                );
              })()}
              <span className="flex items-center gap-1">
                <button
                  onClick={toggleCronEnabled}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded ${
                    health?.schedule?.enabled
                      ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      : 'bg-zinc-100 text-zinc-400 hover:bg-zinc-200'
                  }`}
                  title={health?.schedule?.enabled ? '点击关闭定时抓取' : '点击开启定时抓取'}
                >
                  <span
                    className={`inline-block w-3 h-3 rounded-full transition ${
                      health?.schedule?.enabled ? 'bg-emerald-500' : 'bg-zinc-400'
                    }`}
                  />
                  {health?.schedule?.enabled ? '定时开启' : '定时关闭'}
                </button>
                <span className={health?.schedule?.enabled ? '' : 'opacity-40 line-through'}>每日</span>
                {!editingTime ? (
                  <button
                    onClick={() => setEditingTime(true)}
                    disabled={!health?.schedule?.enabled}
                    className={`font-mono text-zinc-700 underline decoration-dotted hover:text-blue-600 ${health?.schedule?.enabled ? '' : 'opacity-40 line-through cursor-not-allowed'}`}
                  >
                    {health?.schedule?.time || '09:30'}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <input
                      type="time"
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                      className="border border-zinc-200 rounded px-1 py-0 text-xs"
                    />
                    <button onClick={saveSchedule} className="text-blue-600 px-1">✓</button>
                    <button onClick={() => setEditingTime(false)} className="text-zinc-400 px-1">✗</button>
                  </span>
                )}
              </span>
              {sources?.totals && (
                <button
                  onClick={() => setShowSources(true)}
                  className="underline decoration-dotted hover:text-blue-600"
                >
                  数据源 {sources.totals.distinct_sources} 个 · 每次 {sources.totals.total_calls_per_run} 次调用
                </button>
              )}
              {approvedCount > 0 && (
                <span className="text-amber-600 font-medium">
                  已勾选 {approvedCount} 条
                </span>
              )}
              {health?.pipelineRunning && <span className="text-blue-600 font-medium">· 抓取中…</span>}
            </div>
          </div>
          <div className="flex items-end gap-3 shrink-0">
            {/* 摘要模型 */}
            <div className="flex flex-col">
              <label className="text-[10px] text-zinc-400 leading-tight mb-0.5">摘要模型</label>
              <select
                value={activeProvider || ''}
                onChange={(e) => switchProvider(e.target.value)}
                disabled={switching || refreshing || health?.pipelineRunning}
                className="h-8 text-sm border border-zinc-200 rounded px-2 bg-white disabled:opacity-50"
                title={activeProviderObj?.notes || ''}
              >
                {providers.map((p) => (
                  <option key={p.id} value={p.id} disabled={!p.available}>
                    {p.name} {!p.available && '⚠ 缺 key'}
                  </option>
                ))}
              </select>
              <span className="text-[10px] text-zinc-400 leading-tight mt-0.5 h-3">
                {activeProviderObj?.pricing || ' '}
              </span>
            </div>

            {/* 联网检索 */}
            <div className="flex flex-col">
              <label className="text-[10px] text-zinc-400 leading-tight mb-0.5">联网检索</label>
              <select
                value={activeDiscovery || ''}
                onChange={(e) => switchDiscovery(e.target.value)}
                disabled={switching || refreshing || health?.pipelineRunning}
                className="h-8 text-sm border border-zinc-200 rounded px-2 bg-white disabled:opacity-50"
                title="千问联网检索使用的模型（独立于摘要模型）"
              >
                {discoveryProviders.map((p) => (
                  <option key={p.id} value={p.id} disabled={!p.available}>
                    {p.name} {!p.available && '⚠ 缺 key'}
                  </option>
                ))}
              </select>
              <span className="text-[10px] text-zinc-400 leading-tight mt-0.5 h-3">独立调用</span>
            </div>

            {/* 飞书群 + 推送 */}
            <div className="flex flex-col">
              <label className="text-[10px] text-zinc-400 leading-tight mb-0.5">push</label>
              <div className="flex h-8">
                <select
                  value={activeLarkBot}
                  onChange={(e) => {
                    setActiveLarkBot(e.target.value);
                    localStorage.setItem('larkBot', e.target.value);
                  }}
                  disabled={pushing}
                  className="h-8 text-sm border border-zinc-200 rounded-l px-2 bg-white disabled:opacity-50 border-r-0"
                >
                  {larkBots.map((b) => (
                    <option key={b.id} value={b.id} disabled={!b.available}>
                      {b.name}{!b.available && ' ⚠'}
                    </option>
                  ))}
                </select>
                <button
                  onClick={openPushPreview}
                  disabled={pushing || refreshing || approvedCount === 0}
                  className="h-8 px-3 text-sm bg-amber-500 text-white rounded-r hover:bg-amber-600 disabled:opacity-40 whitespace-nowrap"
                  title={`预览/编辑后推送 ${approvedCount} 条到 ${larkBots.find(b => b.id === activeLarkBot)?.name || ''}`}
                >
                  {pushing ? '推送中…' : `push (${approvedCount})`}
                </button>
              </div>
              <span className="text-[10px] text-zinc-400 leading-tight mt-0.5 h-3">
                {approvedCount > 0 ? `${approvedCount} 条已勾选` : ' '}
              </span>
            </div>

            {/* 立即抓取 */}
            <div className="flex flex-col">
              <label className="text-[10px] text-zinc-400 leading-tight mb-0.5 invisible">.</label>
              <button
                onClick={fetchNow}
                disabled={refreshing || health?.pipelineRunning}
                className="h-8 px-3 text-sm bg-zinc-900 text-white rounded hover:bg-zinc-700 disabled:opacity-40 whitespace-nowrap"
              >
                {refreshing || health?.pipelineRunning ? '抓取中…' : '立即抓取'}
              </button>
              <span className="text-[10px] text-zinc-400 leading-tight mt-0.5 h-3"> </span>
            </div>
          </div>
        </div>
        {health?.pipelineRunning && health.progress && (() => {
          const p = health.progress;
          const pct = p.total ? Math.round((p.done || 0) / p.total * 100) : null;
          const elapsed = p.startedAt ? Math.floor((Date.now() - new Date(p.startedAt).getTime()) / 1000) : 0;
          const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
          const ss = String(elapsed % 60).padStart(2, '0');
          return (
            <div className="max-w-6xl ml-16 mr-auto px-6 pb-2">
              <div className="rounded bg-blue-50 border border-blue-200 px-3 py-2">
                <div className="flex items-center justify-between text-xs text-blue-900 mb-1">
                  <span>
                    <span className="inline-block w-2 h-2 bg-blue-500 rounded-full animate-pulse mr-2"></span>
                    <strong>{p.label || p.stage}</strong>
                    {p.total != null && <span className="ml-2 font-mono">{p.done || 0} / {p.total}</span>}
                    {p.ok != null && <span className="ml-2 text-emerald-700">已抓 {p.ok}</span>}
                    {p.current && <span className="ml-2 text-blue-700 truncate inline-block max-w-md align-bottom">{p.current}</span>}
                  </span>
                  <span className="font-mono text-blue-700">{mm}:{ss}</span>
                </div>
                {pct != null && (
                  <div className="h-1.5 bg-blue-100 rounded overflow-hidden">
                    <div className="h-full bg-blue-500 transition-all" style={{ width: pct + '%' }} />
                  </div>
                )}
              </div>
            </div>
          );
        })()}
        {health?.lastRun && (health.lastRun.error || health.lastRun.errors?.length > 0 || health.lastRun.warnings?.length > 0) && (
          <div className="max-w-6xl ml-16 mr-auto px-6 pb-2">
            {health.lastRun.error && (
              <div className="rounded bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800 mb-1">
                ❌ <strong>抓取失败：</strong>{health.lastRun.error}
              </div>
            )}
            {health.lastRun.errors?.length > 0 && (
              <details className="rounded bg-red-50 border border-red-200 px-3 py-1.5 text-xs text-red-800 mb-1" open>
                <summary className="cursor-pointer font-medium">
                  ❌ 错误 {health.lastRun.errors.length} 条
                </summary>
                <ul className="mt-1 ml-4 list-disc space-y-0.5">
                  {health.lastRun.errors.map((e, i) => (
                    <li key={i}>
                      <span className="font-mono">[{e.stage}{e.source ? ' · ' + e.source : ''}]</span> {e.error}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {health.lastRun.warnings?.length > 0 && (
              <details className="rounded bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs text-amber-800">
                <summary className="cursor-pointer font-medium">
                  ⚠️ 警告 {health.lastRun.warnings.length} 条
                </summary>
                <ul className="mt-1 ml-4 list-disc space-y-0.5">
                  {health.lastRun.warnings.map((w, i) => <li key={i}>{w}</li>)}
                </ul>
              </details>
            )}
          </div>
        )}
        <div className="max-w-6xl ml-16 mr-auto px-6 pb-3 flex items-center gap-2 overflow-x-auto">
          <div className="flex items-center gap-2">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`h-7 px-3 text-sm rounded-full whitespace-nowrap inline-flex items-center ${
                  tab === t.key
                    ? 'bg-zinc-900 text-white'
                    : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                }`}
              >
                {t.label} <span className="opacity-60 ml-1">{counts[t.key] || 0}</span>
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-2 text-sm text-zinc-600">
            <select
              value={tierFilter}
              onChange={(e) => { setTierFilter(e.target.value); localStorage.setItem('tierFilter', e.target.value); }}
              className="h-7 border border-zinc-200 rounded px-2 text-sm bg-white"
              title="层级过滤"
            >
              <option value="全部">全部 ({data.items.length})</option>
              <option value="产品">DeSci+ASCI ({tierCounts['DeSci 产品'] + tierCounts['ASCI 产品']})</option>
              <option value="DeSci">仅 DeSci ({tierCounts['DeSci 产品']})</option>
              <option value="ASCI">仅 ASCI ({tierCounts['ASCI 产品']})</option>
              <option value="产品+相关">产品+相关 ({tierCounts['DeSci 产品'] + tierCounts['ASCI 产品'] + tierCounts['相关']})</option>
              <option value="相关">仅相关 ({tierCounts['相关']})</option>
            </select>
            <input
              type="text"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder="🔍 关键词…（空格分隔）"
              className="h-7 border border-zinc-200 rounded px-2 text-sm w-48"
            />
            <button
              onClick={() => setShowKeywordPanel(!showKeywordPanel)}
              className={`h-7 px-2 text-xs rounded border whitespace-nowrap ${showKeywordPanel ? 'bg-blue-50 border-blue-300 text-blue-700' : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'}`}
              title="主线产品快捷标签"
            >
              标签{activeKeywords.length > 0 && ` (${activeKeywords.length})`}
            </button>
            {(keywordInput || activeKeywords.length > 0) && (
              <button
                onClick={() => { setKeywordInput(''); setActiveKeywords([]); }}
                className="h-7 px-2 text-zinc-400 hover:text-red-500 text-xs"
                title="清空过滤"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </header>

      {pushPreview && (() => {
        const today = data.date || new Date().toISOString().slice(0, 10);
        const botName = larkBots.find((b) => b.id === activeLarkBot)?.name || '';
        const featuredItems = pushPreview.items.filter((it) => pushPreview.featured.has(it.id));
        const remaining = pushPreview.items.filter((it) => !pushPreview.featured.has(it.id));
        const SECTIONS = [
          { tier: 'DeSci 产品', label: '🧬 DeSci 产品' },
          { tier: 'ASCI 产品', label: '🤖 ASCI 产品' },
          { tier: '相关',      label: '★ 相关' },
        ];
        const grouped = SECTIONS.map((s) => ({ ...s, list: remaining.filter((it) => it.tier === s.tier) }));
        const others = remaining.filter((it) => !SECTIONS.some((s) => s.tier === it.tier));
        if (others.length) grouped.push({ tier: '其他', label: '其他', list: others });

        function renderItemCard(it, idx, featured = false) {
          const tierBadge = TIER_BADGES[it.tier] || TIER_BADGES['边缘'];
          const score = it.score ?? 0;
          const stars = '★'.repeat(score) + '☆'.repeat(5 - score);
          const cats = (it.categories || []).join('/');
          const ov = pushPreview.overrides[it.id] || {};
          const editedTitle = ov.title ?? it.title;
          const editedSummary = ov.summary ?? (it.summary || '');
          const isEdited = ov.title !== undefined || ov.summary !== undefined;
          return (
            <div
              key={it.id}
              className={`pl-3 border-l-2 pr-2 py-1.5 ${featured ? 'border-orange-400 bg-orange-50' : isEdited ? 'border-blue-400 bg-blue-50/40' : 'border-zinc-200'} ${dragId === it.id ? 'opacity-40' : ''}`}
            >
              {/* 拖拽手柄 + 元信息 */}
              <div
                draggable
                onDragStart={(e) => {
                  setDragId(it.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => setDragId(null)}
                className="flex items-center gap-2 text-[11px] mb-1 cursor-grab active:cursor-grabbing select-none"
                title="按住此区域拖动到重点区 / 普通区"
              >
                <span className="text-zinc-400">⠿</span>
                {featured && <span className="px-1.5 py-0.5 rounded bg-orange-500 text-white font-medium">🔥 重点</span>}
                <span className={`px-1.5 py-0.5 rounded font-medium ${tierBadge.cls}`}>{tierBadge.label}</span>
                <span className="text-amber-500 font-mono">{stars}</span>
                {cats && <code className="bg-zinc-100 px-1 rounded text-zinc-600">{cats}{it.stage ? ' · ' + it.stage : ''}</code>}
                <span className="text-zinc-500 truncate">· {it.source}</span>
                {isEdited && (
                  <button
                    onClick={() => resetOverride(it.id)}
                    className="text-[10px] text-blue-600 hover:underline"
                  >
                    重置
                  </button>
                )}
                <button
                  onClick={() => toggleFeatured(it.id)}
                  className={`${isEdited ? '' : 'ml-auto'} text-[10px] px-2 py-0.5 rounded border ${featured ? 'border-orange-300 text-orange-600 bg-white hover:bg-orange-100' : 'border-zinc-200 text-zinc-500 bg-white hover:border-orange-300 hover:text-orange-600'}`}
                  title={featured ? '取消重点' : '标为重点'}
                >
                  {featured ? '取消重点' : '🔥 标重点'}
                </button>
              </div>
              {/* 标题（可编辑）*/}
              <input
                type="text"
                value={editedTitle}
                onChange={(e) => updateOverride(it.id, 'title', e.target.value)}
                className="w-full text-sm font-semibold text-zinc-900 px-2 py-1 border border-zinc-200 rounded mb-1 focus:outline-none focus:border-blue-400 bg-white"
                placeholder="标题"
              />
              {/* 摘要（可编辑）*/}
              <textarea
                value={editedSummary}
                onChange={(e) => updateOverride(it.id, 'summary', e.target.value)}
                rows={2}
                className="w-full text-xs text-zinc-700 px-2 py-1 border border-zinc-200 rounded leading-relaxed focus:outline-none focus:border-blue-400 resize-y mb-1 bg-white"
                placeholder="摘要"
              />
              <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                {(it.tags || []).map((t) => (
                  <span key={t} className="px-1 py-0.5 bg-zinc-50 text-zinc-500 rounded">#{t}</span>
                ))}
                <a
                  href={it.url}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-auto text-blue-600 hover:underline truncate max-w-md"
                  title={it.url}
                >
                  {it.url}
                </a>
              </div>
            </div>
          );
        }

        // 拖拽放置区
        function makeDropHandlers(makeFeatured) {
          return {
            onDragOver: (e) => {
              if (!dragId) return;
              const it = pushPreview.items.find((x) => x.id === dragId);
              if (!it) return;
              const isFeat = pushPreview.featured.has(dragId);
              if (isFeat !== makeFeatured) {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
              }
            },
            onDrop: (e) => {
              e.preventDefault();
              if (!dragId) return;
              const isFeat = pushPreview.featured.has(dragId);
              if (isFeat !== makeFeatured) toggleFeatured(dragId);
              setDragId(null);
            },
          };
        }

        return (
          <div
            className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"
            onClick={() => !pushing && setPushPreview(null)}
          >
            <div
              className="bg-white rounded-lg max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3 border-b border-zinc-200 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-zinc-900">推送预览</h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    完整模拟飞书卡片 · 推送到 <strong>{botName}</strong> · 拖动新闻到 🔥 区域 / 点「标重点」按钮
                  </p>
                </div>
                <button
                  onClick={() => !pushing && setPushPreview(null)}
                  className="text-zinc-400 hover:text-zinc-600 text-xl"
                  disabled={pushing}
                >
                  ✕
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-5 bg-zinc-50">
                {/* 模拟飞书卡片 */}
                <div className="bg-white rounded-lg overflow-hidden shadow-sm border border-zinc-200">
                  {/* 卡片 header */}
                  <div className="bg-blue-500 text-white px-4 py-3">
                    <div className="font-semibold text-sm">
                      📰 每日简报 · {today}（{pushPreview.items.length} 条精选）
                    </div>
                  </div>
                  {/* 引导词 */}
                  <div className="px-4 pt-3 pb-2 border-b border-zinc-100">
                    <label className="text-[10px] text-zinc-400 mb-1 block">引导词（推送在卡片正文最上方）</label>
                    <textarea
                      value={pushPreview.intro}
                      onChange={(e) => setPushPreview((p) => ({ ...p, intro: e.target.value }))}
                      rows={2}
                      placeholder="输入引导词…（可空）"
                      className="w-full text-sm px-2 py-1.5 border border-zinc-200 rounded focus:outline-none focus:border-blue-400 resize-y"
                    />
                  </div>
                  <div className="p-4 space-y-5">
                    {/* 重点区 (drop zone) */}
                    <div
                      {...makeDropHandlers(true)}
                      className={`rounded border-2 border-dashed transition ${dragId && !pushPreview.featured.has(dragId) ? 'border-orange-400 bg-orange-50' : 'border-orange-200 bg-orange-50/30'} p-3`}
                    >
                      <div className="font-semibold text-orange-700 text-sm mb-2 flex items-center gap-2">
                        🔥 重点新闻
                        <span className="text-[10px] font-normal text-orange-500">
                          ({featuredItems.length}) · 拖动新闻到这里 / 点「🔥 标重点」按钮
                        </span>
                      </div>
                      {featuredItems.length === 0 ? (
                        <div className="text-center text-xs text-orange-400 py-4">
                          ⠿ 拖动下方新闻到此处标为重点
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {featuredItems.map((it, i) => renderItemCard(it, i, true))}
                        </div>
                      )}
                    </div>

                    {/* 普通区（按 tier 分组）*/}
                    <div
                      {...makeDropHandlers(false)}
                      className="space-y-4"
                    >
                      {grouped.map((sec) => sec.list.length > 0 && (
                        <div key={sec.tier}>
                          <div className="font-semibold text-zinc-900 text-sm mb-2">
                            {sec.label}（{sec.list.length}）
                          </div>
                          <div className="space-y-2">
                            {sec.list.map((it, idx) => renderItemCard(it, idx, false))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <div className="px-5 py-3 border-t border-zinc-200 flex items-center justify-between bg-white rounded-b-lg">
                <span className="text-xs text-zinc-500">
                  {featuredItems.length > 0
                    ? <span className="text-orange-600">🔥 重点 {featuredItems.length}</span>
                    : '未标重点'}
                  {' · '}
                  {Object.keys(pushPreview.overrides).length > 0
                    ? <span className="text-blue-600">已编辑 {Object.keys(pushPreview.overrides).length} 条</span>
                    : '原文'}
                  {' · '}{pushPreview.intro?.trim() ? '含引导词' : '无引导词'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => !pushing && setPushPreview(null)}
                    disabled={pushing}
                    className="px-4 py-1.5 text-sm border border-zinc-300 rounded hover:bg-zinc-100 disabled:opacity-40"
                  >
                    取消
                  </button>
                  <button
                    onClick={confirmPush}
                    disabled={pushing}
                    className="px-4 py-1.5 text-sm bg-amber-500 text-white rounded hover:bg-amber-600 disabled:opacity-40"
                  >
                    {pushing ? '推送中…' : `确认推送 (${pushPreview.items.length})`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {showSources && sources && (
        <div
          className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"
          onClick={() => setShowSources(false)}
        >
          <div
            className="bg-white rounded-lg max-w-2xl w-full max-h-[80vh] overflow-y-auto p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between mb-4">
              <h2 className="text-lg font-semibold text-zinc-900">数据源清单</h2>
              <button onClick={() => setShowSources(false)} className="text-zinc-400 hover:text-zinc-600">✕</button>
            </div>
            <div className="grid grid-cols-2 gap-3 mb-5 text-sm">
              <div className="bg-zinc-50 rounded p-3">
                <div className="text-2xl font-semibold text-zinc-900">{sources.totals.distinct_sources}</div>
                <div className="text-xs text-zinc-500">独立数据源</div>
              </div>
              <div className="bg-zinc-50 rounded p-3">
                <div className="text-2xl font-semibold text-zinc-900">{sources.totals.total_calls_per_run}</div>
                <div className="text-xs text-zinc-500">每次抓取调用次数</div>
              </div>
            </div>
            <div className="space-y-4 text-sm">
              <div>
                <h3 className="font-semibold text-zinc-700 mb-1">RSS Feed（{sources.rss.length}）</h3>
                <div className="text-zinc-600 text-xs">{sources.rss.join('、')}</div>
              </div>
              <div>
                <h3 className="font-semibold text-zinc-700 mb-1">网页爬取（{sources.scrape.length}）</h3>
                <div className="text-zinc-600 text-xs">{sources.scrape.join('、')}</div>
              </div>
              <div>
                <h3 className="font-semibold text-zinc-700 mb-1">
                  关键词搜索引擎（{sources.search_engines.length}） × {sources.totals.keyword_queries} 个 query = {sources.search_engines.length * sources.totals.keyword_queries} 次
                </h3>
                <div className="text-zinc-600 text-xs">{sources.search_engines.join('、')}</div>
              </div>
              {sources.qwen_discovery.length > 0 && (
                <div>
                  <h3 className="font-semibold text-zinc-700 mb-1">千问联网检索（{sources.qwen_discovery.length} 主题）</h3>
                  <div className="text-zinc-600 text-xs">{sources.qwen_discovery.join('、')}</div>
                </div>
              )}
              {sources.sogou_discovery && sources.sogou_discovery.length > 0 && (
                <div>
                  <h3 className="font-semibold text-zinc-700 mb-1">搜狗中文检索（{sources.totals.sogou_queries} 个 query）</h3>
                  <div className="text-zinc-600 text-xs">{sources.sogou_discovery.join('、')}</div>
                </div>
              )}
              <details className="text-xs">
                <summary className="cursor-pointer font-semibold text-zinc-700">关键词 query 列表 ({sources.totals.keyword_queries})</summary>
                <ul className="mt-2 ml-4 list-disc space-y-0.5 text-zinc-600">
                  {sources.keyword_queries.map((q, i) => <li key={i} className="font-mono">{q}</li>)}
                </ul>
              </details>
            </div>
          </div>
        </div>
      )}

      {showKeywordPanel && keywordCatalog && (
        <div className="bg-zinc-50 border-b border-zinc-200">
          <div className="max-w-6xl ml-16 mr-auto px-6 py-3">
            <div className="text-xs text-zinc-500 mb-2">
              点击任一标签即过滤（多选 = OR，命中其一即显示）。
              <span className="text-zinc-400"> 默认两组锁定不可改；自定义组可增删。</span>
            </div>
            {[
              {
                key: 'tier_a',
                emoji: '🧬',
                activeCls: 'bg-amber-500 text-white border-amber-600',
                hoverCls: 'bg-white text-zinc-600 border-zinc-200 hover:border-amber-400 hover:text-amber-700',
              },
              {
                key: 'tier_b',
                emoji: '🤖',
                activeCls: 'bg-emerald-500 text-white border-emerald-600',
                hoverCls: 'bg-white text-zinc-600 border-zinc-200 hover:border-emerald-400 hover:text-emerald-700',
              },
              {
                key: 'user',
                emoji: '🏷️',
                activeCls: 'bg-blue-500 text-white border-blue-600',
                hoverCls: 'bg-white text-zinc-600 border-zinc-200 hover:border-blue-400 hover:text-blue-700',
              },
            ].map(({ key, emoji, activeCls, hoverCls }) => {
              const group = keywordCatalog[key];
              if (!group) return null;
              const isUser = !group.locked;
              return (
                <div key={key} className="mb-2 last:mb-0">
                  <div className="text-xs font-semibold text-zinc-600 mb-1 flex items-center gap-2">
                    <span>{emoji} {group.label}</span>
                    {group.locked && (
                      <span className="text-[10px] text-zinc-400 font-normal">🔒 默认锁定</span>
                    )}
                    {isUser && (
                      <span className="text-[10px] text-zinc-400 font-normal">{group.products.length} 个 · 可增删</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1 items-center">
                    {group.products.map((p) => {
                      const active = activeKeywords.includes(p);
                      return (
                        <span key={p} className="inline-flex items-center">
                          <button
                            onClick={() => {
                              setActiveKeywords(active
                                ? activeKeywords.filter((k) => k !== p)
                                : [...activeKeywords, p]);
                            }}
                            className={`px-2 py-0.5 text-xs rounded${isUser ? '-l' : ''} border transition ${active ? activeCls : hoverCls}`}
                          >
                            {p}
                          </button>
                          {isUser && (
                            <button
                              onClick={() => deleteUserKeyword(p)}
                              className="px-1 py-0.5 text-xs rounded-r border border-l-0 border-zinc-200 bg-white text-zinc-400 hover:text-red-500 hover:border-red-300"
                              title={`删除 ${p}`}
                            >
                              ✕
                            </button>
                          )}
                        </span>
                      );
                    })}
                    {isUser && (
                      <span className="inline-flex items-center gap-1 ml-1">
                        <input
                          type="text"
                          value={newKeyword}
                          onChange={(e) => setNewKeyword(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') addUserKeyword(); }}
                          placeholder="+ 添加关键词"
                          className="px-2 py-0.5 text-xs border border-zinc-200 rounded w-32"
                          disabled={savingKeyword}
                        />
                        <button
                          onClick={addUserKeyword}
                          disabled={savingKeyword || !newKeyword.trim()}
                          className="px-2 py-0.5 text-xs rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-40"
                        >
                          {savingKeyword ? '…' : '添加'}
                        </button>
                      </span>
                    )}
                    {isUser && group.products.length === 0 && (
                      <span className="text-xs text-zinc-400 italic">还没有自定义关键词，输入回车即添加</span>
                    )}
                  </div>
                </div>
              );
            })}
            {activeKeywords.length > 0 && (
              <div className="mt-2 pt-2 border-t border-zinc-200 text-xs text-zinc-500">
                已选 <strong className="text-zinc-700">{activeKeywords.length}</strong> 个关键词，命中任一即显示 ·
                <button
                  onClick={() => setActiveKeywords([])}
                  className="ml-2 text-red-500 hover:underline"
                >
                  全部取消
                </button>
              </div>
            )}

            {/* 屏蔽词（黑名单）*/}
            <div className="mt-3 pt-3 border-t border-zinc-200">
              <div className="text-xs font-semibold text-zinc-600 mb-1 flex items-center gap-2">
                <span>🚫 屏蔽词</span>
                <span className="text-[10px] text-zinc-400 font-normal">
                  {blocklist.length} 个 · 命中任一即不显示（当前屏蔽 {blockedCount} 条）
                </span>
              </div>
              <div className="flex flex-wrap gap-1 items-center">
                {blocklist.map((kw) => (
                  <span key={kw} className="inline-flex items-center">
                    <span className="px-2 py-0.5 text-xs rounded-l border border-r-0 border-red-200 bg-red-50 text-red-700">
                      {kw}
                    </span>
                    <button
                      onClick={() => deleteBlockword(kw)}
                      className="px-1 py-0.5 text-xs rounded-r border border-red-200 bg-white text-zinc-400 hover:text-red-500 hover:bg-red-50"
                      title={`移除屏蔽词 ${kw}`}
                    >
                      ✕
                    </button>
                  </span>
                ))}
                <span className="inline-flex items-center gap-1 ml-1">
                  <input
                    type="text"
                    value={newBlockword}
                    onChange={(e) => setNewBlockword(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') addBlockword(); }}
                    placeholder="+ 添加屏蔽词"
                    className="px-2 py-0.5 text-xs border border-zinc-200 rounded w-32"
                  />
                  <button
                    onClick={addBlockword}
                    disabled={!newBlockword.trim()}
                    className="px-2 py-0.5 text-xs rounded bg-red-500 text-white hover:bg-red-600 disabled:opacity-40"
                  >
                    添加
                  </button>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      <main className="max-w-6xl ml-16 mr-auto px-6 py-6">
        <div className="flex gap-6">
          <div className="flex-1 min-w-0">
            {loading ? (
              <div className="text-center py-12 text-zinc-400">加载中…</div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-12 text-zinc-400">
                {allTerms.length > 0 ? '没有匹配关键词的内容，可调整或清空过滤条件。' : '暂无数据。点击「立即抓取」运行一次。'}
              </div>
            ) : (
              <div className="grid gap-3">
                {filtered.map((it) => (
                  <NewsCard key={it.id} item={it} onToggleApprove={toggleApprove} onChangeTier={changeTier} highlightTerms={allTerms} />
                ))}
              </div>
            )}
          </div>

          {/* 右侧已勾选侧栏（嵌入文档流，sticky 跟随滚动）*/}
          <aside className="hidden lg:block w-72 shrink-0">
            <div className="sticky top-24 bg-white border border-amber-200 rounded-lg flex flex-col" style={{ maxHeight: 'calc(100vh - 7rem)' }}>
              <div className="px-3 py-2 border-b border-amber-200 bg-amber-50 rounded-t-lg">
                <span className="text-sm font-semibold text-amber-900">
                  已勾选 <span className="font-mono">{approvedCount}</span> 条
                </span>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-1.5 min-h-[120px]">
                {approvedCount === 0 ? (
                  <div className="text-center text-xs text-zinc-400 py-8 px-2">
                    勾选左侧新闻 ☑<br />
                    <span className="text-[10px]">这里实时显示</span>
                  </div>
                ) : (
                  data.items
                    .filter((it) => it.approved)
                    .sort((a, b) => {
                      const order = { 'DeSci 产品': 0, 'ASCI 产品': 1, '相关': 2, '边缘': 3 };
                      return (order[a.tier] ?? 4) - (order[b.tier] ?? 4);
                    })
                    .map((it) => {
                      const tierBadge = TIER_BADGES[it.tier] || TIER_BADGES['边缘'];
                      return (
                        <div key={it.id} className="group text-xs p-2 rounded border border-zinc-100 bg-white hover:bg-amber-50 hover:border-amber-200 transition">
                          <div className="flex items-start gap-1.5">
                            <span className={`shrink-0 text-[10px] px-1 py-0.5 rounded ${tierBadge.cls}`}>
                              {it.tier === 'DeSci 产品' ? '🧬' : it.tier === 'ASCI 产品' ? '🤖' : it.tier === '相关' ? '★' : '·'}
                            </span>
                            <a
                              href={it.url}
                              target="_blank"
                              rel="noreferrer"
                              className="flex-1 leading-snug text-zinc-800 hover:text-blue-600 line-clamp-3"
                              title={it.title}
                            >
                              {it.title}
                            </a>
                            <button
                              onClick={() => toggleApprove(it.id, false)}
                              className="shrink-0 text-zinc-300 hover:text-red-500 text-xs opacity-0 group-hover:opacity-100 transition"
                              title="取消勾选"
                            >
                              ✕
                            </button>
                          </div>
                          <div className="flex items-center gap-1 mt-1 ml-6 flex-wrap">
                            <span className="text-[10px] text-zinc-400 truncate">{it.source}</span>
                            {it.pushed_at && (
                              <span className="text-[10px] px-1 bg-amber-50 text-amber-700 rounded shrink-0">✓ 已推送</span>
                            )}
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
              {approvedCount > 0 && (
                <div className="px-3 py-1.5 border-t border-zinc-100 text-[10px] text-zinc-400 rounded-b-lg flex items-center justify-between">
                  <span>实时同步</span>
                  <button
                    onClick={() => {
                      if (!confirm(`取消所有 ${approvedCount} 条勾选？`)) return;
                      data.items.filter((it) => it.approved).forEach((it) => toggleApprove(it.id, false));
                    }}
                    className="text-zinc-400 hover:text-red-500"
                  >
                    全部取消
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
