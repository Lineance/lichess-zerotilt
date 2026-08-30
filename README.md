# lichess-ZeroTilt

> 自律扩展：同一天内连输两场，自动封锁 Lichess，直到本地零点自动解锁。

一个零依赖、无构建的 Chrome MV3 扩展，帮你控制棋瘾：一旦当天连输两场，就立刻把整个 `lichess.org` 重定向到一个封锁页，让你冷静到第二天零点。

<https://github.com/Lineance/lichess-zerotilt>

## 功能

- **连败计数**：当天每输一局 `连败 +1`，赢棋清零，平局不影响连败。
- **两连败即封锁**：同一日历天内连输两场（中间无胜局）触发，立即锁定整个 lichess.org。
- **次日自动解锁**：本地时间零点自动清空计数、移除封锁，无需任何手动操作。
- **只统计你的对局**：观战别人的棋不算；未登录或身份无法识别时不计数。
- **去重**：同一局被重复上报（刷新页面、多标签页）只计一次。
- **无手动重置、无强制解锁**：唯一出口是等到零点 —— 这就是设计本身。

## 规则速览

| 事件        | 连败计数 | 说明                         |
| ----------- | -------- | ---------------------------- |
| 输（负）    | +1       | 达到 2 立即封锁当天          |
| 赢（胜）    | 清零     | 中断连败                     |
| 和（平局）  | 不变     | 不中断连败                   |

封锁后无论胜负（此时也无法继续对局）均保持封锁，直到本地零点。

## 工作原理

1. **检测**（`content.js` + `lib/game.js`）：棋局页内嵌了服务端最新的对局 JSON。扩展每 5 秒同源请求当前页面，解析出 `status`、`winner` 与双方 `username`，判定是你赢、输还是和棋。标签页切到后台时暂停轮询；请求失败自动退避（最长 60 秒）。
2. **封锁**（`background.js`）：状态机计算连败，达到阈值后写入 `declarativeNetRequest` 动态规则，把 `lichess.org` 主框架重定向到内置的 `/blocked.html`，并立即踢出所有已打开的 Lichess 标签页。
3. **解锁**：`chrome.alarms` 调度到本地零点，清除计数并移除规则；封锁页同时显示到零点倒计时，到点自动放行。

不依赖任何外部 API、不需要 token、不上传任何数据。检测到的对局结果与计数只保存在本地 `chrome.storage`。

## 安装（开发者模式）

1. 克隆或下载本仓库。
2. 打开 `chrome://extensions`。
3. 右上角开启「开发者模式」。
4. 点击「加载已解压的扩展程序」，选择仓库目录。

打包发布到商店时，用 `lichess-zerotilt.zip`（见下方「发布」）。

## 开发

零依赖，只需 Node.js ≥ 22。

```bash
npm test     # 单元测试（node:test，28 个用例）
npm run check # 静态检查：JS 语法 + manifest/文件完整性
```

目录结构：

```
manifest.json      # MV3 清单（零依赖扩展）
background.js      # 后台：状态机落盘、DR 封锁规则、零点闹钟、消息串行化
content.js         # 内容脚本：身份识别、棋局轮询检测、即时踢出
blocked.html/js    # 封锁页：今日统计 + 零点倒计时
lib/state.js       # 纯逻辑：每日状态机（连败/清零/跨天重置/对局去重）
lib/game.js        # 纯逻辑：解析 lichess 内嵌对局 JSON
scripts/check.js   # CI 用的静态检查
test/              # node:test 单元测试
.github/workflows/ # CI + Release
```

## CI / CD

- **CI**（`.github/workflows/ci.yml`）：push / PR 触发，Node 22 与 24 双版本跑 `npm test` + `npm run check`。
- **CD**（`.github/workflows/release.yml`）：推送 `v*` 标签时，校验 tag 与 `manifest.json` 版本一致，打包 `dist/lichess-zerotilt.zip` 并附到 GitHub Release。

发布新版本：

```bash
git tag v0.1.0 && git push origin v0.1.0
```

## 局限与说明

- 本扩展是**自律工具**，本质可被绕过：禁用扩展、换浏览器、隐身模式、手机上照常玩等都能绕开——请把它当作自我约束的提醒，而不是不可破解的枷锁。
- 只统计扩展处于活动状态时观察到的对局（需在本浏览器内进行、且身份可识别、已登录）。
- 封锁以**本地日历日**为准，按本机时区计算零点。
- 若当天已锁定，`lichess.org` 全部页面都会被重定向到封锁页（含 `lichess.org/api/*`）。

## 项目状态

- v0.1.0 — MVP：两连败封锁 + 零点自动解锁，已通过代码审查与全量单测。