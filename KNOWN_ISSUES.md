# Known Issues & 故障记录

记录运行中遇到的所有报错及处理方式。每次抓取的实时错误展示在前端 header（红色 banner），完成后存到 `lastRun.errors[]` / `lastRun.warnings[]`。

---

## 最近一次 cron 抓取（2026-04-30 09:30）

```
✓ fetched 191, summarized 191, inserted 191
breakdown: rss=72, scrape=38, search=184, qwen=null, sogou=20
article: 15/28 success (54%)
```

### 报错 5 项（都在 RSS 阶段）

| # | 来源 | 错误 | 性质 |
|---|---|---|---|
| 1 | Techmeme | `socket hang up` | 服务器主动断连，临时网络问题 |
| 2 | Smol AI News | `Request timed out after 60000ms` | 美区站点国内访问慢 |
| 3 | a16z Podcast | `Request timed out after 60000ms` | Feed 体积 8.5MB，下载超时 |
| 4 | Lex Fridman | `Request timed out after 60000ms` | Feed 体积大 |
| 5 | OpenAI Blog | `Request timed out after 60000ms` | 美区站点国内访问慢 |

**影响**：5 个源未拿到数据，但其他 10 个 RSS + 2 个 scrape + 关键词搜索 + 搜狗仍正常工作，最终入库 191 条。

**根因**：网络连通性。中国大陆直连 a16z / OpenAI / 部分美区站点延迟高、丢包率高。

**已采取的缓解措施**：
- RSS timeout 已从 20s 提到 60s
- `Promise.all` 单个失败不阻断其他源
- 失败信息收集到 `errors[]` 通过前端可见

**可选的进一步改进**（如需做）：
- 🔄 RSS 失败重试 1-2 次（节流）
- 🌐 配置代理（HTTPS_PROXY 环境变量）
- ⏰ 跳过常超时源 / 降低优先级

---

## 历史已修复问题

### 1. 千问联网检索 0 命中（DashScope 行为变更）

**症状**：`enable_search: true` + `forced_search: true` 调用时，`plugins.search.count=1` 显示搜索被触发，但 `output.search_info.search_results` **永远是空数组**。强制要求模型返回真实 URL 时，模型会编造（example.com）。

**诊断**：DashScope 把联网搜索从「应用可获取 URL」改为「内置增强 RAG」—— 搜索结果只用于增强 LLM 回复，不再透传 URL 列表给客户端。

**处理**：默认禁用千问联网检索（`QWEN_DISCOVERY_ENABLED=false`），改用搜狗中文检索（`fetchers/baidu-search.js`）作为主线情报来源。

**重启策略**：未来 DashScope 可能恢复 `search_results`，可在 `.env` 改回 `QWEN_DISCOVERY_ENABLED=true` 一键启用。

### 2. 正文抓取成功率低（@extractus 失败）

**症状**：`@extractus/article-extractor` 大批量返回 null，曾出现 0/119 全失败。

**根因**：
- Google News RSS 现在返回**代理跳转 URL**（`news.google.com/rss/articles/CBM...`），抓不到原文
- Twitter / YouTube / HuggingFace 是 SPA，extractor 不支持
- 部分 URL 被站点 rate limit

**处理**：
- GNews 项目跳过正文抓取，用 title + 来源名合成 raw_content（`fetchers/search.js`）
- `fetchers/article.js` 加 og:description / meta description **二级兜底**
- SKIP_HOSTS 白名单避免无谓尝试

**当前成功率**：15/28（54%）—— 主要靠 og 兜底。

### 3. DeepSeek API key 泄露事故（2026-04-28）

**事件**：用户在聊天中直接发送了 `sk-249603ae...` 作为 API key，导致 key 进入聊天记录、本地会话日志。

**已处理**：
- 用户重建 key
- README 强调：填 key 直接编辑 `backend/.env`，不要发给 AI / 不要 commit

**预防**：`.gitignore` 已排除 `.env` 文件。

### 4. 飞书 webhook 19024 错误

**症状**：飞书机器人推送返回 `Lark webhook error: 19024 Key Words Not Found`。

**原因**：机器人配置了「关键词」安全验证，但消息标题不含该关键词。

**处理**：
- `.env` 加 `LARK_KEYWORD=111`（默认群）/ `LARK_KEYWORD_2=大家好～`（团队群）
- `lark.js` 自动把关键词追加到卡片标题

### 5. 分类字段被 LLM 造词

**症状**：早期摘要 prompt 让 LLM 输出 `category` 字符串，实际产出 `"政策"`、`"DeFi/Web3"`、`"行业/观点"` 等不在白名单里的值。

**处理**：
- prompt 明确禁止造词
- `summarizer.js` 加 `normalizeCategories()` 白名单兜底
- 旧数据用 `scripts/migrate-to-multi.js` 启发式重映射

### 6. npm cache 权限错误

**症状**：`npm install` 报 `EACCES: permission denied, mkdir '/Users/healy/.npm/_cacache/...'`。

**根因**：之前用过 sudo 装包，cache 目录有 root 拥有的子目录。

**绕过**：用项目本地 cache：
```bash
npm install --cache /tmp/npm-cache-healy
```

**根治**（推荐）：
```bash
sudo chown -R $(whoami) ~/.npm
```

---

## 数据源稳定性档案

> 基于历史抓取数据评估，✓ = 几乎不掉，△ = 偶发问题，✗ = 经常失败。

### RSS Feed（15 个）

| 源 | 稳定性 | 备注 |
|---|---|---|
| Decrypt | ✓ | 国内访问无障碍 |
| The Block | ✓ | 同上 |
| Bankless | ✓ | 修过一次域名（newsletter.banklesshq.com → bankless.com）|
| Techmeme | △ | 偶发 socket hang up |
| HuggingFace Blog | ✓ | |
| LangChain Changelog | ✓ | 但更新频率低（数月一次）|
| TLDR AI | ✓ | |
| Y Combinator Blog | ✓ | |
| Sequoia Perspectives | ✓ | |
| Import AI | ✓ | |
| Latent Space | ✓ | |
| OpenAI Blog | ✗ | 美区，频繁超时 |
| Smol AI News | ✗ | 美区，频繁超时 |
| a16z Podcast | ✗ | feed 8.5MB，60s 仍超时 |
| Lex Fridman | ✗ | feed 大 |

### 网页爬取（2 个）

| 源 | 稳定性 |
|---|---|
| GitHub Trending | ✓ |
| HuggingFace Daily Papers | ✓ |

### 搜索引擎（2 个）

| 源 | 稳定性 | 备注 |
|---|---|---|
| HN Algolia API | ✓ | 免费稳定 |
| Google News RSS | ✓ | 但返回代理 URL，正文抓不到 |

### LLM 联网检索

| 源 | 稳定性 | 备注 |
|---|---|---|
| 千问 DashScope | ✗ | search_results 字段已退化为空 |
| 搜狗中文检索 | ✓ | 默认启用，10 query 兜底 |

---

## 错误监控

- **前端 header**：每次抓取后自动展示 `errors[]` / `warnings[]` 红色/黄色 banner
- **后端日志**：`/tmp/backend.log` 实时 tail
- **API**：`GET /api/health` 返回 `lastRun` 完整对象
