# 每日上新手册（给定时任务的 Agent 看）

目标：**每次运行只新增 1 款经典休闲小游戏**，把它做到完整可玩、风格统一、可被搜索引擎收录，并推送上线。

- 仓库位置（本机）：`/Users/chengyiyu/Documents/MiniMax/okx项目/mini-games`
- GitHub 仓库：`https://github.com/yuchengyi520/mini-games`（分支 `main`）
- 线上地址：`https://yuchengyi520.github.io/mini-games/`
- 站点名：**每天一局**（品牌印章字：`游`；主色：墨绿 `#13201b` + 鼠尾草绿 `#7dd7b9` + 柿子橙 `#e4603a`；底色 `#f4f5f1`）
- 日期以运行当天（北京时间）为准，格式：页面展示用 `YYYY.MM.DD`，sitemap / README 用 `YYYY-MM-DD`。

## 0. 运行前检查

```bash
cd "/Users/chengyiyu/Documents/MiniMax/okx项目/mini-games"
git status --short --branch   # 工作区应干净、与 origin/main 同步；不干净先查明原因
ls -d */                      # 看已有游戏目录
GH_CONFIG_DIR="$HOME/.gh" gh auth status   # 需要 gh 命令时先带 GH_CONFIG_DIR
```

- 先用 `grep` 看 `index.html` 的 `GAMES:START` 区块与 `README.md` 的游戏列表，确认已有哪些游戏，**不要重复做已有游戏**。
- 推荐优先库（做过的跳过）：打砖块 → 扫雷 → 俄罗斯方块 → 井字棋 → 打地鼠 → 五子棋 → 乒乓球 → 数字华容道(15-puzzle) → 贪吃鱼 → 堆叠塔 → 记忆序列(Simon) → 碰碰球。可换同类经典，但必须是大众熟悉的经典休闲玩法。

## 1. 新建游戏页

新建目录 `<slug>/`（英文小写短横线，如 `breakout/`、`minesweeper/`），包含：

- `<slug>/index.html`：页面结构 + 页面专属 `<style>` + JSON-LD
- `<slug>/<slug>.js`：游戏逻辑（原生 JS，自包含；**不引用任何外部 CDN、字体、图片、统计脚本**）

必须复用现有资源（相对路径）：

```html
<link rel="stylesheet" href="../site.css" />
<link rel="stylesheet" href="../assets/game-shell.css" />
```

页面骨架参考 `snake/index.html` / `2048/index.html` / `memory/index.html`，必须包含：

1. `<head>`：唯一 `title`（格式：`游戏名在线玩 · 短描述 | 每天一局`）、`meta description`（80–120 字，含玩法关键词）、`meta keywords`、`canonical`、`og:*`、`twitter:*`、`favicon`（`../favicon.svg`）、`og:image`（`https://yuchengyi520.github.io/mini-games/og-cover.png`）、`VideoGame` JSON-LD（`isPartOf` 指向 `https://yuchengyi520.github.io/mini-games/`）。
2. `<header class="topbar">`：品牌 + 主导航（全部游戏 + 贪吃蛇 + 2048 + 记忆翻牌 + 新游戏，`aria-current="page"` 标当前页；小屏隐藏项加 `nav-hide-m`）。
3. 面包屑 `← 全部游戏 / 游戏名`。
4. `.game-head`：eyebrow（类型：如 `Arcade · 街机`）、`h1` 游戏名、`.game-desc`、`.meta-chips`（操作方式等）。
5. `.stage`：`.hud`（得分 / 最高分或步数 / 用时等 + 按钮）→ 游戏主体 → `.overlay`（开始 / 暂停 / 失败 / 胜利 / 重开状态用 `.overlay-card`，初始与结束状态齐全）→ `.hint`（操作提示，用 `<kbd>`）。
6. `.game-notes`：「玩法说明」+ 两栏（怎么玩 / 小贴士），文字原创、自然、对 SEO 友好。
7. `.more-games`：链接到**其他 2–3 款游戏**（不要链接自己）+ 返回全部游戏。
8. `.site-foot`：与现有页面完全一致，游戏列表里补上新游戏链接。
9. 脚本引入：`<script src="<slug>.js"></script>` 放在 `</body>` 前。

## 2. 质量门槛（务必逐项做到）

- **完整可玩**：开局、计分 / 胜负、结束、重新开始、暂停（适合的玩法）都齐全；不存在卡死或逻辑漏洞。
- **操作**：桌面键盘（方向键 / WASD / Enter 等）+ 触屏（滑动或屏幕按钮）；按钮可点击、可聚焦。
- **移动端**：≤680px 下棋盘/舞台不溢出、不遮挡、不用横向滚动；按钮触控目标 ≥ 40px。
- **记录**：最高分或最佳成绩用 `localStorage`，key 前缀 `daily-mini-games:<slug>:`，用 try/catch 包裹（禁用存储时不崩）。
- **视觉**：沿用站点色板与字体变量（`--serif` / `--sans` / `--mono`），圆角 10–18px，与已有页面像同一个产品；不引入新配色体系。
- **性能与无障碍**：requestAnimationFrame 或定时器合理清理；`aria-label`、`aria-live`（可选）；`prefers-reduced-motion` 下动画减弱；无控制台报错。
- **安全**：不采集个人信息、不调用外部接口、不加入广告/追踪/刷量代码。

## 3. 更新合集首页 `index.html`

保持标记，**只替换标记之间的内容**：

- `<!-- FEATURED:START -->` 到 `<!-- FEATURED:END -->`：换成今天的新游戏——`.featured-badge` 文案保持 `今日上新 · <span id="today-date">…</span>`（日期由 `hub.js` 自动填），`h3` 游戏名，`.featured-desc` 一句话介绍，`.featured-tags` 3–4 个标签，主按钮链接到 `<slug>/`，右侧 `.featured-art` 用简洁内联 SVG（沿用深色棋盘 + 绿色/橙色元素；**每个 SVG 的 pattern/gradient id 必须唯一**，避免与艺术卡冲突）。
- `<!-- GAMES:START -->` 到 `<!-- GAMES:END -->` 的 `.games-grid`：
  - 在最前面插入新游戏 `<a class="game-card" href="<slug>/">`，缩略图区 `.card-thumb` 用内联 SVG 或已有 `.thumb-*` 风格；徽标 `<span class="card-badge is-new">今日上新</span>`。
  - 把**上一款**游戏的徽标从 `is-new` 改为普通 `<span class="card-badge">类型</span>`，文案去掉“今日上新”。
  - 卡片结构保持：`.card-thumb` → `.card-body`（`.card-cat`、`h3`、`p`、`.card-go`）。
- 更新 `.coming-card` 文案：去掉已经被做出来的游戏名，换成还未做的 2–3 个经典。
- 首页 `<head>` 的 JSON-LD `hasPart` 数组：把新游戏对象加进去（老的保留）。
- 首页 `<meta name="description">` 与 `og:description`：如仍只提旧游戏可顺手更新加入新游戏名（保持 ≤120 字）。
- `hub.js` 的 `game-count` 会自动读取 `.game-card` 数量，无需改数字；`LAUNCH` 日期不要改。

## 4. 更新地图与文档

- `sitemap.xml`：新增 `<url>`（`loc` 为 `https://yuchengyi520.github.io/mini-games/<slug>/`，`lastmod` 今天，`changefreq` `monthly`，`priority` `0.8`），并把首页 `<url>` 的 `lastmod` 改成今天。
- `memory` 等老页面里的「接着玩」不必动。
- `README.md` 的「游戏列表」表格追加一行：`| 中文名 | [slug/](https://yuchengyi520.github.io/mini-games/<slug>/) | 类型 | YYYY-MM-DD |`。

## 5. 本地验证（提交前必须做）

```bash
node --check <slug>/<slug>.js          # 语法检查
python3 -m http.server 8131 &          # 起本地服务；记下 PID，验证完 kill
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --user-data-dir=/tmp/chrome-minigames-cron \
  --virtual-time-budget=4000 --window-size=1440,2600 \
  --screenshot=/tmp/<slug>-desktop.png "http://localhost:8131/<slug>/"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --user-data-dir=/tmp/chrome-minigames-cron \
  --virtual-time-budget=4000 --window-size=500,2600 \
  --screenshot=/tmp/<slug>-mobile.png "http://localhost:8131/<slug>/"
```

- 用图片查看工具**亲自看截图**：检查布局是否错乱、遮挡、溢出（注意：无头 Chrome 窗口宽度最小约 500px，500px 截图代表窄屏断点，不是 bug；不要用 390px 直接截图，那会被裁切造成误判）。
- 检查首页截图 `http://localhost:8131/`，确认新卡片/今日上新显示正常、旧卡片徽标已更新。
- 有条件时用无头浏览器或 DOM 检查确认无 JS 报错；至少确认页面标题与关键 DOM 渲染出来（`--dump-dom` 里能搜到游戏标题与 canvas/棋盘元素）。
- 检查所有相对链接存在：新游戏目录的两个 JS/CSS 文件、`../assets/game-shell.css`、首页卡片链接、sitemap 中 URL 与目录一致。
- 验证完关闭本地服务（`kill <PID>`）。

## 6. 提交并发布

```bash
git add -A
git status --short
git commit -m "每日上新：<中文名>"
git push
```

推送后等待约 30–90 秒，轮询线上：

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://yuchengyi520.github.io/mini-games/<slug>/
curl -s https://yuchengyi520.github.io/mini-games/ | grep -c "<slug>/"
```

两者都应正常（状态码 200、首页能搜到 `<slug>/`）。如果 1–2 分钟仍是 404，检查 GitHub Pages 构建：`GH_CONFIG_DIR="$HOME/.gh" gh api repos/yuchengyi520/mini-games/pages/builds/latest`。

## 7. 边界与禁止

- 只改 `mini-games` 仓库内文件，不碰其他项目目录。
- 不删除、不重写已有游戏（除非本次就是修它明确的 bug）。
- 不引入外部资源、依赖、付费服务、统计/广告/刷量代码；不做虚假点击或机器人流量。
- 不编造简历类个人信息；游戏内文案避免夸大收益、避免医疗/金融等敏感承诺。
- 如果本次运行无法完成验证或推送失败：不要强行记成完成，把具体失败原因和当前 git 状态留在回复里，下次运行先修复。

## 8. 完成标准（回复里报告）

- 新增的游戏名、目录与线上链接
- 首页「今日上新」与卡片已切换
- sitemap / README 已更新
- 本地截图检查结论 + 线上 200 验证结果
