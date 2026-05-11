# Daily AI×Web3×Research×Industry Brief

每天定时抓取 **DeSci 产品**与**科研辅助 AI 工具**两条主线相关新闻，本地面板审核 → 推送飞书 + 导出 Markdown。

> 📋 **报错记录** 见 [`KNOWN_ISSUES.md`](./KNOWN_ISSUES.md) — 含每次抓取的失败原因、数据源稳定性档案、历史已修复问题。

## 一次性配置

```bash
cp .env.example backend/.env
# 编辑 backend/.env，至少填一个 LLM key（QWEN_API_KEY 或 DEEPSEEK_API_KEY）
# 飞书推送：填 LARK_WEBHOOK_URL，开关键词验证则同时填 LARK_KEYWORD
```

依赖已安装（`backend/` 和 `frontend/` 各一份 node_modules）。重装：

```bash
cd backend && npm install --cache /tmp/npm-cache-healy
cd ../frontend && npm install --cache /tmp/npm-cache-healy
```

## 日常使用

两个终端：

```bash
cd backend && npm run dev      # 后端 + 定时任务
cd frontend && npm run dev     # 前端
```

打开 http://localhost:5173

- **每日定时抓取**：默认 09:30 Asia/Shanghai，前端可点击修改时间
- **立即抓取**：头部按钮，或 `cd backend && npm run fetch:now`
- **勾选 + 推送飞书**：点卡片复选框 → 头部「推送飞书」→ 卡片消息送达群 + 写入 `backend/data/reports/YYYY-MM-DD.md`
- **视图过滤**：仅核心 / 核心+相关（默认）/ 全部 + 分数 ≥N
- **赛道 Tab**：AI / Web3 / 科研 / 产研（多标签，一篇可同属多个）
- **模型切换**：头部下拉，支持千问 ×3 + DeepSeek ×2 + Kimi + GLM

## 数据流

```
   RSS (15 sources)
   GitHub Trending + HF Papers (2)
   HN Algolia + Google News RSS  (× 34 keyword queries)
   千问联网检索 (DashScope enable_search × 2 主线)
            │
            ↓  跨源 URL 去重 + 真实性验证
            ↓  正文抓取（@extractus/article-extractor）
            ↓  当前活跃 LLM 批量摘要 + tier/score/categories
            ↓
       SQLite (backend/data/news.db)
            │
   ┌────────┼────────┐
   ↓        ↓        ↓
 Express  Markdown  飞书 webhook
  API    报告     (interactive card)
   ↓
 React 面板
```

## 数据库 Schema (`backend/data/news.db`)

唯一表 `items`，**18 个字段**：

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | TEXT (PK) | sha1(source+url).slice(0,16)，URL 级去重 |
| `fetched_date` | TEXT NOT NULL | 抓取日期 `YYYY-MM-DD` |
| `source` | TEXT NOT NULL | 来源显示名（如 "Decrypt"、"HN"、"Qwen·DeSci"）|
| `source_category` | TEXT | `web3` / `tech` / `vc` / `podcast` / `twitter-digest` / `news` / `search-hn` / `search-gnews` / `qwen-discovery` |
| `title` | TEXT NOT NULL | 原标题 |
| `url` | TEXT NOT NULL | 原文链接 |
| `raw_content` | TEXT | 原文片段或抓取的正文（≤4000 字符）|
| `published_at` | TEXT | 原文发布时间 ISO 8601 |
| `summary` | TEXT | LLM 生成的中文摘要 (2-3 句) |
| `score` | INTEGER | 1-5 评分（核心层 3-5，边缘最高 2）|
| `category` | TEXT | JSON array，从 `[AI, Web3, 科研, 产研]` 选 1-3 个 |
| `tags` | TEXT | JSON array，1-4 个简短标签 |
| `tier` | TEXT | `核心` / `相关` / `边缘` |
| `stage` | TEXT | 商业化阶段：`上线/付费`、`公测增长`、`Beta/路演`、`概念/Demo` |
| `summarized_by` | TEXT | 摘要使用的模型 ID（如 `qwen-plus`）|
| `approved` | INTEGER | 0/1，前端勾选状态 |
| `pushed_at` | TEXT | 推送飞书的 ISO 时间戳 |
| `created_at` | TEXT | 入库时间，DEFAULT CURRENT_TIMESTAMP |

**索引**：`idx_items_date` / `idx_items_score` / `idx_items_url` / `idx_items_tier` / `idx_items_approved`

### 当前数据快照（示例）

```
total items: 193
by tier:        核心 10  相关 8   边缘 175
by source category:
  search-gnews   51   ← Google News 关键词搜索
  web3           48   ← Decrypt / The Block / Bankless
  tech           33   ← OpenAI Blog / HF Blog / GitHub Trending / HF Papers
  search-hn      23   ← HN Algolia 关键词搜索
  news           20   ← Techmeme
  qwen-discovery 13   ← 千问联网检索（核心层主要来源）
  vc              2   ← Sequoia / a16z Podcast
  podcast         2   ← Latent Space / Lex Fridman
  twitter-digest  1   ← Smol AI / TLDR AI
approved: 16   pushed: 17
```

## 配置文件

| 文件 | 作用 |
|---|---|
| `config/sources.json` | RSS 列表（15）+ 网页爬取（2）|
| `config/search-queries.json` | 关键词搜索 query 列表（34）|
| `config/priority-products.json` | DeSci 产品 + AI 科研工具白名单（决定 tier）|
| `config/keywords.json` | 旧版关键词分组（保留兼容，summarizer 已不读）|
| `config/llm-providers.json` | 7 个可切换 LLM 配置 |

## 数据源清单（20 个独立源）

| 类型 | 数量 | 明细 |
|---|---|---|
| RSS Feed | 15 | Smol AI News, TLDR AI, a16z Podcast, Sequoia, YC Blog, Latent Space, Lex Fridman, Import AI, HuggingFace Blog, LangChain Changelog, OpenAI Blog, Techmeme, The Block, Decrypt, Bankless |
| 网页爬取 | 2 | GitHub Trending, HuggingFace Daily Papers |
| 关键词搜索引擎 | 2 | HN Algolia, Google News RSS |
| 千问联网检索 | 1 | DashScope `enable_search`，2 主题（DeSci / AI 科研工具）|

每次抓取调用：15 + 2 + 34×2 + 2 = **87 次** API/RSS 请求

## API 端点

```
GET  /api/health              健康 + 上次抓取 + 当前 cron + 当前模型
GET  /api/today?minScore=N    今日新闻
GET  /api/date/:date          按日期查
GET  /api/dates               历史日期列表
POST /api/fetch-now           立即触发抓取

GET  /api/providers           列出可切换的 LLM
POST /api/active-provider     切换：body {id}

GET  /api/cron-schedule       当前定时
POST /api/cron-schedule       改时间：body {time:"09:30"} 或 {cron:"30 9 * * *"}

GET  /api/sources-summary     数据源完整清单
POST /api/items/:id/approve   勾选 / 取消：body {approved:bool}
POST /api/push-approved       推送飞书 + 写 MD：body {mode:"all"|"pending"}
```

## 持久化状态文件

```
backend/data/news.db                    主数据库
backend/data/active-provider.json       当前选中的 LLM
backend/data/cron-schedule.json         自定义的 cron 表达式
backend/data/reports/YYYY-MM-DD.md      推送时生成的当日 MD 报告
```

## 调整

- **关键词查询**：`config/search-queries.json`，加一行字符串即可
- **主线产品白名单**：`config/priority-products.json`（影响 tier 判定）
- **RSS 源**：`config/sources.json`
- **LLM**：前端下拉切换，或在 `config/llm-providers.json` 加任意 OpenAI 兼容 endpoint
- **批大小**：`backend/src/summarizer.js` 顶部 `BATCH_SIZE`（默认 8）

## 关机后会补跑吗？

不会。`node-cron` 只在进程运行时触发。如果电脑会关机，改用 macOS launchd 或部署到 VPS。
