# 每天一局 · Daily Mini Games

每天上新一款经典休闲小游戏，即开即玩。纯静态站点（HTML + CSS + 原生 JS，无外部依赖），托管在 GitHub Pages。

**在线地址：** https://yuchengyi520.github.io/mini-games/

## 游戏列表

| 游戏 | 入口 | 类型 | 上线日期 |
| --- | --- | --- | --- |
| 贪吃蛇 | [snake/](https://yuchengyi520.github.io/mini-games/snake/) | 街机 · 反应 | 2026-12-26 |
| 2048 | [2048/](https://yuchengyi520.github.io/mini-games/2048/) | 益智 · 数字 | 2026-12-26 |
| 记忆翻牌 | [memory/](https://yuchengyi520.github.io/mini-games/memory/) | 记忆 · 休闲 | 2026-12-26 |
| 打砖块 | [breakout/](https://yuchengyi520.github.io/mini-games/breakout/) | 街机 · 反应 | 2026-12-26 |
| 扫雷 | [minesweeper/](https://yuchengyi520.github.io/mini-games/minesweeper/) | 益智 · 逻辑 | 2026-12-27 |
| 俄罗斯方块 | [tetris/](https://yuchengyi520.github.io/mini-games/tetris/) | 益智 · 街机 | 2026-12-28 |
| 井字棋 | [tic-tac-toe/](https://yuchengyi520.github.io/mini-games/tic-tac-toe/) | 棋类 · 益智 | 2026-12-29 |
| 打地鼠 | [whack-a-mole/](https://yuchengyi520.github.io/mini-games/whack-a-mole/) | 街机 · 反应 | 2026-12-30 |

## 目录结构

```text
mini-games/
├── index.html            # 合集首页（今日上新 + 全部游戏 + SEO 内容）
├── site.css              # 站点与游戏页共享样式
├── hub.js                # 首页日期、更新天数、滚动显现
├── assets/game-shell.css # 游戏页通用外壳样式（HUD、浮层、说明区）
├── snake/                # 贪吃蛇
├── 2048/                 # 2048
├── memory/               # 记忆翻牌
├── breakout/             # 打砖块
├── minesweeper/          # 扫雷
├── tetris/               # 俄罗斯方块
├── tic-tac-toe/          # 井字棋
├── whack-a-mole/         # 打地鼠
├── sitemap.xml           # 站点地图
├── robots.txt            # 爬虫规则
├── favicon.svg           # 站点图标
├── og-cover.png          # 社交分享封面图
├── .nojekyll             # 跳过 Jekyll 处理
└── DAILY.md              # 每日上新维护手册
```

## 本地预览

```bash
python3 -m http.server 8080
# 打开 http://localhost:8080
```

## 部署

推送到 GitHub 仓库 `yuchengyi520/mini-games` 的 `main` 分支后，GitHub Pages 会自动重新构建并发布到 https://yuchengyi520.github.io/mini-games/ 。

## 新增游戏

请遵循 [DAILY.md](DAILY.md) 中的每日上新清单：新建子目录 → 更新首页卡片与今日上新 → 更新 sitemap → 本地验证 → 提交推送 → 线上确认。
