# PagePin 开发与项目说明

> 用户安装与使用说明见 [README.zh.md](../README.zh.md)（[English](../README.md)）。本文件记录项目背景、仓库结构、开发测试、验证证据、与 Codex 桌面版的差异，以及发布方式。

## 这是什么

- **DSH 插件**：仓库根目录就是可安装的 `dsh-pagepin` bundle（Host 空壳 + Client 注入 + 页面内 Shadow DOM 浮层）。
- **Codex 调研报告**：[research/codex-desktop-annotation.md](../research/codex-desktop-annotation.md)（本机 Codex 26.1218.14179.0 的 `app.asar` / `webview.asar` 解包证据、交互、数据模型、prompt 模板与复刻建议）。
- **演示页**：[demo/index.html](../demo/index.html)（虚构 SaaS「页间 Yejian」，零外部依赖，可直接被内置浏览器加载）。
- **证据截图**：[research/screenshots/](../research/screenshots/)（独立页面测试；真实 DSH 截图含私有工作区内容，未随仓库发布）。
- **自动化测试**：[tests/](../tests/)（格式化单测 + 宿主侧运行时测试 + Playwright 页面运行时端到端）。

## 为什么不是 Chrome 扩展

用户要的是 **DSH 自己的侧边浏览器标注**，类似 Codex 桌面版内置浏览器的标注能力，而不是在 Chrome 里装一个扩展。DSH Desktop 的右侧栏已经自带浏览器（Electron `<webview>`），插件只需要在现有浏览器之上补一层页面内标注运行时，并把结果写进当前会话的 composer 草稿。调研确认 Codex 的实现也是「侧边浏览器 + 页面内标注层 + 主窗口编辑器/工具栏 + comment 进入对话」，与 DSH 的可用扩展点高度对应。

## 当前交互

- **入口**：网页右击菜单「询问 Agent / 批注」（`Shift+右击` 使用浏览器原生菜单）+ 页面内 `Ctrl/⌘+Shift+.`；没有右下角浮动入口按钮。
- **选择**：悬停显示蓝色选框和 `tag · 尺寸 / 颜色 / 字体` 元数据卡；单击元素、拖拽框选区域、在文字上拖拽划选文字。目标只保留 Codex 式水滴数字 pin，指针为十字/文本光标。
- **编辑器**：Codex 式紧凑输入条，默认只有左侧操作图标、单行「添加评论…」输入框、右侧圆形发送箭头。目标信息、添加/发送/选父级/取消和快捷键收在左侧菜单。
- **缓冲区**：聊天框即缓冲区。`Enter`（添加）把当前批注作为独立引用插入聊天框并留在标注模式；`Ctrl/⌘+Enter`（发送）插入引用并退出标注模式；每条批注立即成为一条独立引用，不在页面里攒批。
- **引用**：使用 DSH 原生 `inputActions.insertQuote(text, summary)`；输入框只显示紧凑摘要，发送时完整结构化 Prompt 作为 Markdown 引用块进入消息。
- **快捷键转发**：指针在网页范围内时，即使焦点还在 DSH 聊天框，宿主也会把 `Esc`、`Ctrl/⌘+Shift+.` 以及编辑器打开时的 `Enter` / `Ctrl/⌘+Enter` 转发给页面运行时；鼠标移出网页后不拦截。
- **其他**：按住 Space 临时恢复网页交互；未保存草稿确认；写入失败重试与取消发送恢复；会话隔离；明暗主题令牌；中英文文案与 Prompt。

## 尚未实现（相对 Codex）

- 标注截图（`capturePage` 裁剪）与图片附件；v1 传结构化 DOM 上下文。
- Adjust/design editor 实时预览 CSS/文本修改。
- Alt/Shift 多选追加；右键「询问 Agent」仍会打开编辑框（Codex 的 quick direct 无评论直发尚未实现）。
- 浏览器工具栏按钮 / DSH 全局快捷键。
- PDF/Artifact 标注、站点声明式 API、分栏多浏览器同时标注。
- 页面内未加入聊天框的编辑中文字不持久化（导航/刷新会丢失）；已进入聊天框的引用由聊天框草稿保留。

## 仓库结构

```text
.
├── README.md / README.zh.md  # 英文 / 中文用户说明
├── package.json              # 插件清单（dsh.bundle + dsh.client）与开发脚本
├── package-lock.json
├── cordis.patch.yml          # 插入 dsh-pagepin 行
├── index.js                  # Host 空壳；能力全在 Client
├── client.js                 # 构建产物（esbuild IIFE，已提交）
├── src/
│   ├── client.js             # 宿主侧：注入 webview、轮询、写入草稿
│   ├── runtime.js            # 页面内运行时（自包含，executeJavaScript 注入）
│   ├── guestCss.js           # Shadow DOM 样式，使用 DSH 主题令牌
│   ├── format.js             # 校验 payload 并生成 Markdown prompt
│   └── messages.js           # 中英文浮层文案
├── locale/                   # 插件标题/描述（zh、en）
├── icon.svg
├── market/index.json         # DSH 自定义插件索引（format 1）
├── docs/DEVELOPMENT.md       # 本文件
├── demo/                     # 演示落地页（单文件，零外部依赖）
├── research/
│   ├── codex-desktop-annotation.md
│   ├── screenshots/
│   └── _artifacts/           # 本地调研摘录/脚本（含 Codex 解包片段与真实 DSH 截图，已 gitignore）
├── scripts/
│   ├── build-plugin.mjs      # esbuild 构建 client.js
│   ├── serve-fixture.mjs     # 本地静态预览
│   └── extract-fixture.mjs   # 从测试中抽取演示 fixture
├── tests/
│   ├── unit.test.mjs         # 格式化/校验单测
│   ├── host.test.mjs         # 宿主侧投递/会话隔离/快捷键转发测试
│   ├── guest.e2e.mjs         # Playwright 页面运行时 E2E
│   └── fixtures/northstar.html
└── .github/workflows/ci.yml  # 构建一致性 + 测试 + 打包检查
```

## 开发与测试

```powershell
npm install
npm run build        # 重新生成 client.js
npm run test:unit    # 格式化/校验单测
npm run test:host    # 宿主侧运行时单测
npm run test:guest   # Playwright + Chrome/Edge 页面运行时 E2E
npm test             # 全部测试
npm run preview      # http://127.0.0.1:8791/index.html
```

- E2E 默认自动查找本机 Edge/Chrome；也可以通过 `PAGE_PIN_BROWSER` 指定浏览器可执行文件。
- 修改插件源码后需要让 DSH 重新组合该插件（HMR）：在插件管理器里重新启用，或调用 `plugin_manager set_plugin { target: "include:dsh-pagepin", enabled: true }`。
- 修改 `package.json` 的 `dsh` 字段或 `cordis.patch.yml` 后，需要重新安装或重启 DSH 让 bundle 重新组合。

## 验证摘要

- 格式化/校验单测 5/5、宿主侧运行时单测 6/6 通过；Playwright 页面运行时 E2E 通过（13 组流程断言）。
- 真实 DSH Desktop 0.4.1-alpha.1：插件 active；内置浏览器加载演示页后可通过右击菜单/页面快捷键进入标注模式；点选元素打开主题适配后的编辑器；每条批注发送后立即以引用形式进入当前对话草稿（引用插入路径由 host 单测与 DSH `InputActions.insertQuote` 源码确认）。
- 真实 DSH 截图（`dsh-*.jpg`）包含本机工作区、会话标题和聊天内容，已移至 `research/_artifacts/real-dsh-screenshots/` 并排除出版本库；公开仓库只保留 Playwright 生成的 `guest-*.png` 与演示页。
- 真实 DSH 中的早期验证曾受 CUA 中文输入限制（`typeText` 只写入 `11`），中文正文、区域/文字/编辑/丢弃确认由 Playwright 用例覆盖。
- 引用形式：DSH 的 `InputActions` 暴露 `insertQuote(text, summary)`，`QuoteNode`/`QuotePreview` 负责输入框与已发送消息的紧凑引用展示，`serializeDraftPrompt` 在发送时把完整 `text` 序列化成 Markdown 引用块；host 单测验证了优先调用 `insertQuote` 及摘要字段。
- 主题：首次实测发现 DSH 的 `--dsw-alias-bg-overlay` 是遮罩色而非浮层底色，已改用 `bg-layer-1` 并重新在真实 DSH 中确认编辑器为白底蓝主色；标注蓝取 DSH 的蓝色别名。深色主题在独立页面用 DSH 深色令牌验证了渲染（[guest-08-dark.png](../research/screenshots/guest-08-dark.png)）；真实 DSH 深色主题未实机截图。
- 未验证：真实 DSH 深色主题实机截图、多显示器/缩放、页面导航后重新注入的边界、旧插件同时启用时的长期共存。

## 调研要点（Codex 桌面版）

- 侧边浏览器是主进程 `WebContentsView` + preload `browser-page-preload.js`，页面内注入 shadow-root 标注层；编辑器由主窗口渲染为 overlay。
- 交互是完整标注模式：hover metadata、单击元素/拖拽区域/划选文字、数字 markers、浮动工具栏、Space 暂停、Esc 退出、`Ctrl/Cmd+Shift+.` 切换、退出丢弃确认。
- 批注进入模型：commentAttachment（含 anchor、截图 dataUrl、designChange）→ app-server prompt `# Browser comments:` + `## User Comment N` + Page URL/Target/Selector/Area/Selected text/Screenshot label/Comment。
- Codex 默认带截图（`capturePage` + 裁剪 + 最大边 1024）并支持 Adjust 实时改样式；这两项是 PagePin v1 的主要差距，已在 README 中如实标注。

## 发布方式

- **GitHub**：[zxyakusoku/dsh-pagepin](https://github.com/zxyakusoku/dsh-pagepin)。推送 `main` 与 `v0.1.1` tag，Release 附带 `dsh-pagepin-0.1.1.tgz`（由 `npm pack --ignore-scripts` 生成）。
- **DSH 自定义插件索引**：`market/index.json`（format 1）通过 GitHub raw 托管，固定到 Release 对应的完整 commit SHA；用户可在 DSH 的「发现」里添加：

  ```text
  https://raw.githubusercontent.com/zxyakusoku/dsh-pagepin/main/market/index.json
  ```

- **npm**：已发布 [`dsh-pagepin@0.1.1`](https://www.npmjs.com/package/dsh-pagepin)（registry 为 `https://registry.npmjs.org`）。首次发布经 npm 后台处理约 6 分钟后生效；账号未开启 2FA，发布使用了短期 bypass-2FA granular token。后续版本建议开启 2FA 或配置 Trusted Publishing。
- **社区目录**（[awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)）：规则要求仓库创建满 1 天；创建满 1 天后可提交 `data/plugins/zxyakusoku__dsh-pagepin.yml`（草稿见 [market/awesome-dsh-plugin-entry.yml](../market/awesome-dsh-plugin-entry.yml)）。
- 发布流程与校验命令见 [docs/PUBLISHING.md](PUBLISHING.md)。