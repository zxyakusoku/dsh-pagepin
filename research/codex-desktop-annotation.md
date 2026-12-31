# Codex 桌面版「侧边浏览器 + 标注」实现调研（证据优先）

> 调研对象：本机 Windows Store 版 Codex 桌面端（OpenAI.Codex_26.1218.14179.0_x64__2p2nqsd0c76g0）  
> 调研日期：2026-12-31  
> 方法：解包 `app.asar` / `webview.asar` + 静态检索（byte offset 定位，minified 单行 bundle）；CUA 实机观察因 delegated task 的应用审批被阻断（`APP_APPROVAL_UNAVAILABLE`），仅有 lead 在 root 会话观察到的主窗口 UI 线索。  
> 证据分级：**[观测]** = 在解包产物中直接读到的代码/字符串；**[推断]** = 由代码结构推出、未运行验证；**[外部观察]** = lead 的 CUA 观察；**[未验证]** = 本机未实际触发。
>
> **归档说明（2026-12-31）**：为控制仓库体积，调研后已删除解包大树 `research/_artifacts/app-extracted/`、`webview-extracted/` 与 asar 副本（约 880 MB）；原始 asar 仍在 Codex 安装目录 `resources/` 下。关键摘录（`snip-*`、`region-*`、`codex-browser-page-preload.pretty.js`、工具栏裁剪图）与真实 DSH 截图保留在本地 `research/_artifacts/`，因包含 Codex 解包源码或私有工作区内容，不随公开仓库发布。下文引用解包路径时，如需复核请按 §1.2 重新解包。

## 0. 结论摘要（TL;DR）

1. **侧边浏览器不是 iframe / `<webview>` 标签，而是主进程管理的 Electron `WebContentsView`**：`early-bootstrap-601-fe8604ab69f322c8.js` 中 `browser-sidebar-manager`（class `evF`）创建 `new WebContentsView({ webPreferences: { session, preload: <__dirname>/browser-page-preload.js, contextIsolation: true, sandbox: true, nodeIntegration: false } })`，用 persistent session `persist:codex-browser-app-route:` 与每线程 tab 持久化 key `thread-browser-tabs-v1:`，页面通过 `about:blank#codex-browser-sidebar-attach-token=` 挂载。**[观测]**
2. **标注能力由三层组成**：① 页面内 preload（`browser-page-preload.js`，627 KB，含 React）在页面 DOM 上叠加 shadow-root 标注层（hover box、region box、markers、text highlight、选择光标）；② 主进程 `browser-sidebar-comment-controller` 管理 comment 快照/草稿/截图/提交，并维护一个覆盖在浏览器页面之上的 **overlay 编辑器会话**（`browser-sidebar-comment-overlay-session`，位置/尺寸/placement 由主进程下发）；③ 主窗口 Web UI（`webview.asar`）用 React 渲染工具栏、注释编辑器（`browser-sidebar-comment-popup-root`）、composer 中的标注附件卡片。**[观测]**
3. **交互不是单纯“点元素写评论”**，而是完整的 annotation mode：**点选元素（单击）、拖拽框选区域、选中文字** 三种 anchor；支持按住 `Alt/Shift/Meta/Control` 追加多选（`additionalAnchors`）；`Shift`+点击追加；悬停显示元素 metadata（tag/size/color/font）；**按住 `Space` 暂时让网页恢复可交互**（“Annotating is temporarily paused to allow interacting with the webpage”）；`Esc` 退出；`Ctrl/Cmd+Shift+.` 切换标注模式（`browser.toggleAnnotationMode` 默认快捷键）。**[观测]**
4. **两种 flow**：`BATCH`（`batch`，`persistent: true`，默认 `saved`）与 `QUICK`（`quick`，`persistent: false`，默认 `direct`）。BATCH 用于工具栏/右键 “Annotate”：注释先进入 pending 列表，工具栏显示「Annotating · N」「Send N pending annotations」「Discard annotations」「Exit annotation mode」，可「Add」进 composer 或「Send」提交；QUICK 用于右键 “Quick annotate”：编辑器默认「Send」直接提交。**[观测]**（`early-bootstrap.js` module 61361）
5. **标注数据如何进模型**：comment 先被序列化为 `type: "comment"` 的 **commentAttachment**（`tE.Pi` → `tV`），带 `position: { side: "right", path: "browser:<title|host/path>", line: N }`、`localBrowserContext`（页面/帧/目标/文本/区域/附近文本/额外选择等）、`localBrowserCommentMetadata`、`localBrowserScreenshot`（dataUrl）、`localBrowserDesignChange`；直接提交走 `browser-sidebar-direct-comment` 事件 → 渲染层把 `commentAttachments` 随 user message 提交；批量则作为 composer 里的 draft annotation 卡片，随消息提交。最终由 `app-server-host` 把 `commentAttachments` 渲染成 prompt 片段：**`# Browser comments:` + `## User Comment N` + `Browser` + `Page URL: ...` / `Frame: ...` / `Target: ...` / `Target role` / `Target selector` / `Target path` / `Area rectangle` / `Nearby text` / `Selected text` / `Node position` / `App theme at comment time` / `Saved marker screenshot: attached as a labeled image for Comment N`（元素）或 `Annotated screenshot: ...`（区域/文本） / `Comment: <正文>`**；截图本身作为 labeled image（`dataUrl`）随消息一起送给模型。**[观测]**
6. **还存在“实时改样式”的设计微调（design tweaks）**：注释编辑器里可开「Adjust」进入 design editor，直接在页面上预览 CSS 声明/文本修改/站点声明的 control 改动（`data-codex-browser-design-group` + `#codex-browser-design-draft-style` + `data-codex-browser-design-original-text`），提交为 `designChange`（`declarations`、`text`、`provenance`、`annotationControls`），prompt 里用 `## Requested annotation N` + `Requested changes:` 渲染。**[观测]**
7. **“询问 ChatGPT” pill 就是标注模式按钮**：工具栏按钮的 label 在 `artifact` 场景显示「Ask for changes」、普通 web 场景显示「Ask ChatGPT」、否则「Annotate」；`aria-label` 为「Annotate this page」，`pressed` 表示是否处于 comment mode；对非 WEB tab（如 PDF）或 `commentModeDisabledReason != null` 时 disabled。lead 观察到的是 PDF tab，**PDF 有独立的 PDF annotation 管线，不走 browser comment mode**，所以点图标未进入标注模式是符合代码预期的。**[观测 + 外部观察 + 推断]**
8. **可复刻最小集**：`WebContentsView` 承载网页 + preload 注入标注层 + 主窗口 React 工具栏/overlay 编辑器 + 三种 anchor（element/region/text）+ 截图裁剪 + commentAttachment → prompt 模板 + 直接提交/加入 composer 两种发送方式 + markers/删除/编辑。Design tweaks、站点声明式 API、MCP App runtime、artifact/PDF 标注、多选追加、多标签页/历史/扩展等为 P1/P2。详见 §7。

## 1. 调研对象、环境与方法

### 1.1 安装与版本 [观测]

| 项 | 值 | 证据 |
| --- | --- | --- |
| Store 包 | `OpenAI.Codex_26.1218.14179.0_x64__2p2nqsd0c76g0` | 进程路径 `C:\Program Files\WindowsApps\...\app\ChatGPT.exe` |
| 安装目录 | `C:\Program Files\WindowsApps\OpenAI.Codex_26.1218.14179.0_x64__2p2nqsd0c76g0\app` | 文件系统 |
| 进程 | 多个 `ChatGPT.exe`、`codex.exe`（`resources\codex.exe`）、`codex-computer-use-swift.exe`、`codex-windows-sandbox-service` 运行中 | `Get-Process` |
| app 包 | `package.json`: `name: openai-codex-electron`, `productName: Codex`, `version: 26.1218.102019`, `main: .vite/build/early-bootstrap.js`, `codexBuildNumber: 49173` | `app-extracted/package.json` |
| 可执行文件版本 | `ChatGPT.exe` FileVersion/ProductVersion `159.0.8154.113`（Chromium 159） | `(Get-Item).VersionInfo` |
| 关键资源 | `app.asar` 29,560,995 B；`webview.asar` 430,011,556 B；`codex.exe` 412,363,568 B；`resources/plugins/`、`resources/skills/`、`resources/cua_node/`、`resources/skydive/`、`resources/rg.exe` | 目录列表 |
| 用户数据 | `~/.codex/`（`config.toml`、`sessions/`、`sqlite/`、`plugins/cache/openai-bundled/browser/26.1218.102019/scripts/browser-service.mjs` 等） | `config.toml` 中 `[plugins."browser@openai-bundled"]`、`BROWSER_USE_AVAILABLE_BACKENDS="chrome,iab,mcpapps"` |

> 说明：`package.json` 版本 `26.1218.102019` 与 Store 包版本 `26.1218.14179.0` 不同（Store 打包版本号与 Electron app 内部版本号），`codex.exe` 与 `ChatGPT.exe` 的 FileVersion 也不同；分析以 `app.asar` 内 JS 为准。

### 1.2 解包产物与证据路径

解包脚本：`research/_artifacts/extract-asar.mjs`（纯 Node 解析 ASAR header，无第三方依赖）。产物：

- `research/_artifacts/app-extracted/`：722 个文件；`.vite/build/` 下为 Electron 主进程/worker/preload bundle；`package.json`。
- `research/_artifacts/webview-extracted/webview/`：15,045 个文件；`assets/` 为 ChatGPT/Codex Web UI 的异步 chunk（文件名 `*.js`、`async/*.js`）与静态资源。
- 副本 `research/_artifacts/app.asar`、`research/_artifacts/webview.asar`（约 460 MB；报告完成后可删除，不影响复现：原文件在安装目录 `resources/` 下）。
- 中间摘录：`research/_artifacts/snip-*.txt`、`region-*.txt`、`*.mjs`（定位/字符串提取辅助脚本）。

**定位方式**：bundle 为压缩后的长行（许多文件仅 1 行），因此下文用「文件 + 字节偏移 `@N`」定位，偏移为解包后 UTF-8 文本的字符/字节下标（Node `indexOf` 结果），不是源码行号；`webview` 部分文件有少量换行，但同样以 `@N` 为主。

### 1.3 局限与未验证项

- **未进行运行时 CUA 操作**：`cua.getApp('OpenAI.Codex_2p2nqsd0c76g0!App')` 返回 `APP_APPROVAL_UNAVAILABLE`（delegated task 无法批准应用）。lead 在 root 会话观察到：Codex 已打开右侧浏览器 PDF「AI TOOLS」，工具栏有「询问 ChatGPT」pill、右侧评论气泡图标、地址栏；点击评论气泡图标未进入标注模式。**本报告的交互结论以静态代码为主**，§3/§4 中标 [未验证] 的细节需要实机确认。
- 未读取 `~/.codex/auth.json` 等凭据文件；未修改 DSH 配置或其他人的文件；仅写入 `research/`。
- 部分能力受 feature flag/实验开关控制：`canUseAnnotationMultiSelect`、`canUseSiteAnnotationApi`、`canUseTweaks`、`canCaptureScreenshot`、`annotationModeEnabled`、`commentModeDisabledReason`（站点 blocklist/权限）等；本机是否全部启用未验证。
- `app.asar` 是打包后的压缩代码，内部变量名为 minified；函数名（`cH`、`tV`、`evF` 等）是 bundle 内符号，不是原始源码名，报告已尽量用字符串常量/组件名交叉印证。

## 2. 总体架构

### 2.1 包与进程分工 [观测]

| 层 | 位置 | 职责 |
| --- | --- | --- |
| 主进程（Electron main） | `app.asar/.vite/build/early-bootstrap-601-fe8604ab69f322c8.js`（5.4 MB，主逻辑）、`early-bootstrap.js`（入口 + 常量/设置/模块 26814/61361）、`early-bootstrap-53-...js` 等 | `browser-sidebar-manager`、`browser-sidebar-comment-controller`、`browser-sidebar-manager` 的 `WebContentsView` 生命周期、tab 持久化、命令分发、overlay 会话/位置、截图、发送 `browser-sidebar-direct-comment` |
| 页面 preload | `app.asar/.vite/build/browser-page-preload.js`（627 KB，203 行，含 React + zod） | 注入到侧边浏览器页面：标注 overlay（shadow root）、hover/region/marker/text 高亮、指针/键盘交互、元素/区域/文本 anchor 提取、design 预览、与主进程 `browser-sidebar-runtime-*` 消息 |
| MCP 标注 runtime | `app.asar/.vite/build/mcp-annotation-runtime.js`（544 KB） | 由主进程通过 CDP `Page.addScriptToEvaluateOnNewDocument`/`Runtime.evaluate` 注入到 MCP App / agent 浏览器页面；独立 React root + `browser-sidebar-runtime-*` 消息；`window.__codexMcpAnnotationRuntime`、`__codexMcpAnnotationDocumentId`、`__codexMcpAnnotationHost`；`codex:mcp-annotation-state` CustomEvent。见 `early-bootstrap-601 @3385329`（读 `mcp-annotation-runtime.js`、`Runtime.enable`/`Page.enable`） |
| App UI（渲染层） | `webview.asar/webview/assets/async/*.js` | 主窗口 React：侧边浏览器工具栏/地址栏/标签页、注释编辑器（overlay portal）、composer 标注附件卡片、发送/排队/错误提示、设置项、快捷键 |
| App server host | `app.asar/.vite/build/app-server-host.js`（2.0 MB）、`app-server-host-366-cde39246e1beeaad.js`（915 KB）等 | 把消息上下文（含 `commentAttachments`）转换为 app-server/模型输入；浏览器 comment 的 prompt 模板（`# Browser comments:` / `## User Comment N`）就在 `app-server-host-366 @487668–@505992` 与 `app-server-host.js` 同源代码 |
| 后端/CLI | `resources/codex.exe`（412 MB） | app-server / CLI 实际推理与工具执行；浏览器插件 `browser@openai-bundled`（`BROWSER_USE_AVAILABLE_BACKENDS=chrome,iab,mcpapps`） |

### 2.2 侧边浏览器承载：`WebContentsView` + preload + persistent session [观测]

`early-bootstrap-601` 中 `browser-sidebar-manager` 相关片段（`@2842979` 起）：

```js
let evO = (0, tx.join)(__dirname, "browser-page-preload.js");
class evF {
  windowManager; errorReporter; commentModeBlocklistLookup; browserSessionRegistry;
  logger = tF.v("browser-sidebar-manager"); comments; downloadStore; windows = new Map();
  ...
}
```

页面视图创建（`WebContentsView` 构造与 `browser-page-preload.js` 的 `webPreferences` 见 `early-bootstrap-601` 中 `browser-sidebar-manager` 附近；同文件另有 `@2070066`、`@2458935` 两处 `new WebContentsView` 用于其它页面，注意区分）：

```js
new WebContentsView({ webPreferences: {
  session: <persistent session>, preload: <browser-page-preload.js>,
  contextIsolation: true, sandbox: true, nodeIntegration: false
}})
```

（`early-bootstrap-53-129f35c7a3a10b4d.js @467096` 也有一处 `WebContentsView`，但 preload 是 `application-websocket-preload.js`，属于应用 WebSocket 页面，不是侧边浏览器；侧边浏览器使用 `browser-page-preload.js`，见 `early-bootstrap-601 @2842979`。）

- **Session/持久化**：`early-bootstrap.js @128503` 定义 `t3="persist:codex-browser-app-route:"`、`t6="thread-browser-tabs-v1:"`、`t4="data-browser-sidebar-page-restore"`、`t9="data-browser-sidebar-page-storage-id"`。tab 列表按线程持久化；页面状态有 `browser-sidebar-page-store` / `browser-sidebar-page-states.json`（`early-bootstrap-601` 字符串）。
- **挂载**：`about:blank#codex-browser-sidebar-attach-token=`（`early-bootstrap-601` 字符串）用于把预创建的 WebContentsView 与侧栏位置绑定。
- **布局**：`browser-sidebar-manager` 在每次 `updateLayout`/`setBounds` 时把 `bounds`、`viewportScale`、`visible`、`presented` 下发给 comment controller；overlay 位置用 `browserBounds` + `viewportScale` 计算（`ehG`/`ehV`/`ehz`，`early-bootstrap-601 @2400303–@2402500`）。
- **单页生命周期**：`browser-sidebar-page-loaded`、`browser-sidebar-tab-lifecycle`、`browser-sidebar-tab-render-process-gone`、`browser-sidebar-webview-attached`、`browser-sidebar-destroy-webview` 等消息（`early-bootstrap-601 @4488739` 的 `browser-sidebar-*` 消息映射表）。

### 2.3 三层 UI 与消息通道 [观测]

```text
┌────────────────────────── 主窗口渲染层 (webview.asar React) ──────────────────────────┐
│ 侧栏 chrome：地址栏/前进后退/刷新/查找/截图/书签/扩展… + 标注工具栏 + comment 编辑器 portal │
│  - 接收 browser-sidebar-state（每 tab snapshot：interactionMode/annotationFlow/comments/…）  │
│  - 接收 browser-sidebar-comment-overlay-session（编辑器 session/placement/bounds）           │
│  - 接收 browser-sidebar-direct-comment（直接提交的 commentAttachment）→ 提交或回退到 composer │
│  - 发 browser-sidebar-command / browser-sidebar-context-menu-action / toolbar source action  │
└───────────────▲──────────────────────────────────────────────────────────────┬───────────┘
                │ IPC/事件（主进程 windowManager.sendBrowserEvent / RPC）           │
┌───────────────┴──────────────── 主进程 (app.asar) ───────────────────────────▼───────────┐
│ browser-sidebar-manager：tab/WebContentsView/session/命令分发                              │
│ browser-sidebar-comment-controller：comment 快照、草稿、overlay 会话、截图、直接提交、批量   │
│ overlayManager：overlayWindowBounds / editorFrame / 隐藏/预览/light-dismiss                 │
│ app-server-host：commentAttachments → prompt 模板（# Browser comments: / ## User Comment N）  │
└───────────────▲──────────────────────────────────────────────────────────────┬───────────┘
                │ browser-sidebar-runtime-*（preload → main）                    │ runtime sync   │
┌───────────────┴──────────── 侧边页面 (WebContentsView) ──────────────────────▼───────────┐
│ browser-page-preload.js：shadow-root 标注层、hover/region/marker/text 高亮、指针/键盘捕获、    │
│ anchor 提取、design 预览、browser-sidebar-runtime-* 消息；页面本身 DOM 不被注入 React 编辑器 │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

**preload → main 的 runtime 消息**（`browser-page-preload.js @391500–@396000` 的 switch；主进程在 `early-bootstrap-601 @2406055` 等处理）：

- `browser-sidebar-runtime-open-editor`（`{target:{mode:"create"}, anchorState, annotationEditorDefault?, designEditorState?, enterAnnotationMode?, initialComment?, openTweaks?, siteInitiated?, wantsScreenshot?}`）
- `browser-sidebar-runtime-open-design-editor`、`browser-sidebar-runtime-open-design-editor-at-point`、`browser-sidebar-runtime-open-comment-preview`、`browser-sidebar-runtime-close-comment-preview`
- `browser-sidebar-runtime-update-anchor`（拖拽/编辑中实时更新 anchor；`isTextSelectionActive?`）
- `browser-sidebar-runtime-cancel-editor`、`browser-sidebar-runtime-close-editor`、`browser-sidebar-runtime-restore-editor`、`browser-sidebar-runtime-select-comment`、`browser-sidebar-runtime-focus-editor`
- `browser-sidebar-runtime-create-comment-at-point`、`-create-comment-from-selection`、`-capture-text-selection`、`-exit-comment-mode`
- `browser-sidebar-runtime-prepare-comment-screenshot`、`-clear-comment-screenshot`、`-comment-screenshot-ready`
- `browser-sidebar-runtime-annotation-suspension`（Space 暂停）、`-annotation-selection-modifier-state`、`-annotation-selection-hover-state`、`-remove-annotation-selection`、`-design-modifier-state`、`-design-scrub-changed`
- `browser-sidebar-runtime-image-drag-started` / `-image-drag-ended`、`-mouse-navigation`（页面内图片拖拽到聊天、鼠标侧键导航）

**main → preload**：`browser-sidebar-runtime-sync`（携带 `comments`、`interactionMode`、`annotationFlow`、`annotationEditorMode`、`isAgentControllingBrowser`、`canUseAnnotationMultiSelect`、`canUseSiteAnnotationApi`、`canUseTweaks`、`isDesignModifierPressed`、`isOriginalViewEnabled`、`areAnnotationMarkersVisible`、`isAnnotationSuspended`、`isTweaksEditorOpen`、`viewportScale`、`zoomPercent`、`intlConfig` 等）；`browser-sidebar-runtime-create-comment-at-point` 等命令；`browser-sidebar-runtime-annotation-selection-modifier-state` 等。

**页面内 DOM 约定**（preload 渲染在 `#codex-browser-sidebar-comments-root` 的 shadow root 中，`data-browser-comment-root`）：`data-browser-comment-marker`（saved/draft marker，label 为数字）、`data-browser-comment-draft-marker`、`data-browser-comment-annotation-selection-cursor`（comment/add/text 光标）、`data-browser-comment-annotation-selection-hover`、`data-browser-comment-interaction-layer`、`data-browser-comment-interaction-blocker`、`data-browser-comment-text-selection-mirror`、`data-browser-comment-flex-item-overlay`、`data-codex-browser-design-group`、`data-codex-browser-design-original-text`、`#codex-browser-design-draft-style` 等（`browser-page-preload.js @343000–@356000`）。

### 2.4 `mcp-annotation-runtime.js` 与站点声明式标注 API [观测]

- `mcp-annotation-runtime.js` 是 `browser-page-preload.js` 的同源裁剪版本（同样含 React、`browser-sidebar-runtime-*` 消息、`oai-annotatable`/`oai-annotation-container` 等），但由主进程通过 CDP 注入到 **MCP App / agent 控制的浏览器页面**；入口是 `window.__codexMcpAnnotationDocumentId` + `window.__codexMcpAnnotationHost`，渲染 root 并监听 `browser-sidebar-runtime-sync`，向 host 发 `browser-sidebar-runtime-open-editor` 等；`codex:mcp-annotation-state` 事件对外广播 `{active: interactionMode==="comment"}`。见 `mcp-annotation-runtime.js` 尾部与 `early-bootstrap-601 @3385329`（`Runtime.enable` / `Page.enable` 后 `readFile(mcp-annotation-runtime.js)` 注入）。
- 页面内 preload 还实现 **站点声明式标注 API**：页面元素可带 `oai-annotatable`、`oai-annotation-container`、`oai-annotation-container-text`、`oai-annotation-metadata` 属性；站点脚本通过 `codex:open-annotation`（`CustomEvent`，`detail: {mode, enterAnnotationMode, omitScreenshot, metadata, initialComment, range}`）、`codex:register-annotation-controls` / `codex:update-annotation-controls` / `codex:dispose-annotation-controls` 与 preload 交互；对应 anchor 的 `kind: "virtual"`（`surfaceId`/`targetId`/`role`/`name`/`point{xPercent,y}`/`rect`/`isFixed`/`scrollContainers`）。相关 UI 文案：`Annotation features ({count})`、`Annotation mode toggle`、`Let this site start annotation mode?`、`Let this site toggle annotation mode?`、`Annotation mode lets you leave comments for ChatGPT on the page. {domain} can suggest comments and add context but can't read or submit your prompts.`、`Custom annotation features are disabled. Standard annotation mode still works.`（`webview` `175306`、`475459` 等）。
- 该 API 还支持 `annotationControls`（color/select/range/toggle 控件）与 `annotationControlChanges`，由 design editor 渲染并随 `designChange` 提交。**复刻时属于 P2 可选**。

## 3. 侧边浏览器 UI 结构

### 3.1 工具栏/地址栏/标签页 [观测 + 外部观察]

- 主窗口侧栏由 `webview` 渲染：`browser-sidebar-state` 的 snapshot 字段包括 `annotationFlow`、`annotationModeEntrySource`、`tabType`、`isSuspended`、`title`、`url`、`faviconUrl`、`securityState`、`isAudible`、`isAudioMuted`、`isCapturingUserMedia`、`isLoading`、`isWaitingForResponse`、`canGoBack`、`canGoForward`、`zoomPercent`、`commentModeDisabledReason`、`interactionMode`（`browse`/`comment`）、`comments`、`siteToolsAvailability{webMcp,annotations}`、`webMcpToolsRevision`、`lastWebMcpToolCall` 等（`early-bootstrap-601 @2714940` 的 `ey0()` 默认值）。
- 工具栏/地址栏：`webview` `160823`、`853387` 等包含地址输入、后退/前进/刷新/查找/截图/书签/扩展/溢出菜单、`data-browser-sidebar-chrome-expanded`、`data-browser-sidebar-primary-focus-target` 等；lead 观察到的「地址栏 + 评论气泡图标 + 询问 ChatGPT pill」与这些组件一致。
- **评论气泡图标**：与标注模式按钮不是同一个控件；工具栏中 comment-mode 按钮（`BrowserAnnotationModeControls`）的可见 label 在 web 场景是「Ask ChatGPT」（中文「询问 ChatGPT」），artifact 场景是「Ask for changes」，无 flow 时是「Annotate」；`aria-label` 为「Annotate this page」；`pressed` 绑定 `interactionMode === "comment"`；disabled 条件 `tabType !== WEB || url 为空 || commentModeDisabledReason != null`（`webview` `658292 @20594+`、`853387 @42317+`）。**lead 点的是 PDF tab 上的图标**：PDF tab 的 `tabType` 不是 `WEB`，且 PDF 走独立的 `localPdfContext`/`localPdfCommentMetadata`/PDF annotation 管线（`app-server-host.js @672287`、`early-bootstrap-601 @505992` 的 `localPdfScreenshot` 分支），因此不会进入 browser comment mode。建议在**普通 http/https 网页 tab + 活跃线程**里点「询问 ChatGPT」pill（或按 `Ctrl+Shift+.`）验证。

### 3.2 标注模式入口 [观测]

| 入口 | 代码/文案 | 说明 |
| --- | --- | --- |
| 工具栏按钮 | `browser.toggleAnnotationMode`，默认 `CmdOrCtrl+Shift+.`（Windows `Ctrl+Shift+.`）；`codex.command.browser.toggleAnnotationMode` = "Toggle annotation mode"；`codex.commandDescription...` = "Enter or leave annotation mode in the browser" | `webview/async/182679...js @623144`、`early-bootstrap-601 @639131`；按钮 label 见上 |
| 右键菜单 | `Quick annotate`（`browserSidebar.contextMenu.quickAnnotate`，QUICK flow）与 `Annotate`（`thread.browser.commentModeLabel` / `browserSidebar.contextMenu.commentWithCodex`，BATCH flow）；artifact 场景用 `Ask for changes`、web 用 `Ask ChatGPT` | `early-bootstrap-601 @2723639` 的 `ebc` 表 + 右键菜单构建 `@2748536`；`ebG` 映射 `{BATCH:{action:"annotate",annotationModeEntrySource:"context-menu-annotate"}, QUICK:{action:"quick-annotate",...}}` |
| 站点 API | `codex:open-annotation` / `annotationMode.toggle`（`browser.toggleAnnotationMode({force})`） | 需 `canUseSiteAnnotationApi` 且用户激活（`navigator.userActivation?.isActive`），并走权限对话框 |
| 键盘 | `Ctrl/Cmd+Shift+.` 切换；`Esc` 退出 comment mode；`Space` 按住暂停；`Enter` / `Ctrl/Cmd+Enter` 编辑器提交 | `browser-page-preload.js @404949–@405067`（Esc/Space）；`webview 853387 @89474`（Escape）；`80172 @140125`（Enter/Ctrl+Enter） |

**入口来源枚举**（`annotationModeEntrySource`，用于埋点）：`CONTEXT_MENU_ANNOTATE`、`CONTEXT_MENU_QUICK_ANNOTATE`、`KEYBOARD_SHORTCUT`、`TOOLBAR_BUTTON`（`webview 853387 @...` 的 `CodexInAppBrowserAnnotationModeEntrySource` 映射）。

### 3.3 工具栏在标注模式下的状态 [观测]

`BrowserAnnotationBatchControls`（`webview/async/658292.5a12f7daeb.js @13822–@20401`）是 BATCH flow 的工具栏：

- 文案/动作：`onAddToComposer` → 命令 `add-annotations-to-composer`；`onDiscard` → 确认弹窗（`Discard annotations?` / `You have annotations that haven't been sent.` / `Keep annotations` / `Discard`）→ 命令 `discard-pending-annotations`；`onExit` → `M(...)`：若 flow 是 persistent（BATCH）发 `add-annotations-to-composer`，否则发 `set-interaction-mode: browse`；`onSubmit` → `requestToolbarSourceAction({type: isComposerListenerRegistered ? "submit-browser-tweaks" : "submit-browser-tweaks-after-focus"})`；`onToggleMarkers` → `set-annotation-markers-visible`；`screenshotButton`（`canCaptureScreenshot` 时显示）。
- 状态文案：`Browser annotations`（toolbar aria-label）、`Annotating` / `Annotating · {count}`、`Send {count, plural, one {# pending annotation} other {# pending annotations}}`、`Discard annotations`、`Exit annotation mode`、`Annotating is temporarily paused to allow interacting with the webpage`（按住 Space 时）、`Move toolbar` / `Drag or use arrow keys to move. Press Home to reset.`（工具栏可拖动/键盘移动）。
- 模式按钮文案：`thread.browser.commentMode` = "Annotate this page"、`thread.browser.commentModeLabel` = "Annotate"、`thread.browser.commentModeTooltip` = "Point at items to ask about or change"、coachmark `Try Annotation Mode` / `Leave visual comments for ChatGPT with a single click or drag to select an area`、`Click anywhere to annotate, or drag to select an area. Hold <key>Space</key> to temporarily use the webpage.`、`Annotating is disabled for this website`（`thread.browser.commentModeUnavailableForSite`）。
- 提交选项（`annotationMode.*`）：`Ask about or change`、`Ask for changes`（artifact）、`Ask ChatGPT`（web）、`Edit`（site preview）。`BrowserAnnotationModeControls` 里根据 `annotationFlow`/artifact 类型选择 label。

## 4. 标注交互

### 4.1 两种 flow 与提交模式 [观测]

`early-bootstrap.js` module `61361`（`@69254` 起，`tE.DL` 指向它）：

```js
let o = { BATCH: "batch", QUICK: "quick" };
let s = {
  [o.BATCH]: { defaultSubmitMode: "saved", persistent: true },
  [o.QUICK]: { defaultSubmitMode: "direct", persistent: false }
};
function l(e) { return s[e ?? o.BATCH]; }   // tE.DL(flow) → {defaultSubmitMode, persistent}
```

- `BATCH`（工具栏 / 右键 Annotate / 快捷键）：`persistent: true`、默认 `saved` → 编辑器主按钮是「Add / Comment」（加入 pending 注释），工具栏出现 pending 计数与「Send N pending annotations」；`add-annotations-to-composer` 或 `Exit annotation mode` 把 pending 注释交给 composer/提交。
- `QUICK`（右键 Quick annotate）：`persistent: false`、默认 `direct` → 编辑器主按钮是「Send」，直接提交当前 comment。
- 编辑器内部把 `allowDirectSubmit` / `allowSavedSubmit` / `defaultCreateSubmitMode` 组合为 `activeCreateSubmitMode` / `primarySubmitMode` / `modifiedSubmitMode`（`webview/async/80172 @115903–@117370`）；`Ctrl/Cmd+Enter` 对应 modified 模式（direct↔saved 切换），`Enter` 对应 primary 模式；`browserSidebarCommentOverlay.send.tooltip` = "Send"、`browserSidebarCommentOverlay.addTweaks` = "Add"、`browserSidebarCommentOverlay.comment` = "Comment"。
- 直接提交由主进程 `handleOverlaySubmit` 的 `submitDirectly === true` 分支处理（`early-bootstrap-601 @2429556–@2431100`）；保存模式把 comment 写入 `threadState.snapshot.comments`（`epy` upsert）并同步回页面 markers。
- 批量的「Send」：工具栏发 `submit-browser-tweaks` / `submit-browser-tweaks-after-focus`；渲染层用 `codex-browser-sidebar-tweaks-submit-request` CustomEvent（`V7fh` 模块）询问 composer 可用性并触发提交；`submissionKind` 有 `direct-comment` 与普通（pending）之分（`webview 134149` 等）。**[观测]**

### 4.2 进入/退出/暂停 [观测]

- **进入**：工具栏/快捷键/右键 → `runCommand({type:"set-interaction-mode", interactionMode:"comment", annotationModeEntrySource})`（或 `requestCommentMode`）；主进程设置 `snapshot.interactionMode="comment"`、`annotationFlow`、`annotationModeEntrySource`，把 `browser-sidebar-runtime-sync` 推给 preload，并 `comments.prepare(...)` 打开/预热 overlay 编辑器。若站点被 blocklist 命中，`commentModeDisabledReason` 置位，按钮 disabled 并显示 `Annotating is disabled for this website`。
- **退出**：`Esc`（preload 捕获，无 active editor 时发 `browser-sidebar-runtime-exit-comment-mode`；主进程 `handleRuntimeExitCommentMode` → `addAnnotationsToComposer`）；工具栏 Exit 按钮；提交/取消编辑器后 `dismiss`。`Escape` 在 webview 也有 accelerator 处理。
- **Space 暂停**：preload 的 keydown/keyup 捕获（`@394658–@394923`）：`e.code === "Space"` 且 `isTrusted`、非输入态（`contenteditable`/`input`/`textarea`/`select`/`role=textbox`/`data-codex-composer`/`data-codex-terminal` 保留输入）、无修饰键、非 IME 组合时，`preventDefault()` + `stopImmediatePropagation()`，并发送 `browser-sidebar-runtime-annotation-suspension {suspended:true}`；主进程更新 `isAnnotationSuspended` 并 sync 回页面；工具栏提示 `Annotating is temporarily paused to allow interacting with the webpage`；松开恢复。
- **Alt 设计修饰键**：preload 监听 `Alt` 键并发送 `browser-sidebar-runtime-design-modifier-state {pressed}`；主进程 `setDesignModifierPressed` → `isDesignModifierPressed`；webview 用于在 comment mode 中临时启用/提示 design tweak（`canUseTweaks`）。

### 4.3 选择交互：element / region / text / virtual [观测]

preload 在 document 上以 capture 监听 `pointerdown/pointermove/pointerup/mousedown/mousemove/mouseup/click/contextmenu/wheel/keydown/keyup`（`browser-page-preload.js @396000–@405500`；`S`/`T`/`C`/`R` 等 handler）。

**① 元素（element）**
- comment mode 下，指针移动：`pointermove`/`mousemove` 计算 `rA(e,t)`（考虑 iframe/缩放/滚动），命中元素 → `ta.T(point, ...)` 生成 anchor 预览；渲染 hover box（`hover-box` / `annotation-selection-target-hover`）与元素 metadata tooltip（`element-metadata-tooltip`：tag、`W×H`、color、font；`@348xxx`）。
- 单击：`click` handler（`@404xxx`）在 `0===button && 1===detail`、非拖动、非修饰键时，记录 `z.current = {element, point, timeStamp}` 并在 `mousedown`/`mouseup` 满足 5px 阈值内二次确认，调用 `ta.T` 提取 anchor 并 `sendMessageToHost({type:"browser-sidebar-runtime-open-editor", target:{mode:"create"}, anchorState, designEditorState, ...})`（`eZ`，`@372963`）。
- 提取的 anchor：`kind:"element"`，含 `pageUrl/frameUrl/framePath/title/elementPath/point{xPercent,y}/rect/isFixed/role/name/selector/nearbyText`，可选 `runtimeElementId`、`elementMetadata`（`Rc.M` 清洗后的对象）、`elementName`（`Rc.Q`）、`immediateText`、`documentContext`（Google Docs 等）、`scrollContainers`。schema 见 `early-bootstrap-601 @1571998–@1572735`（`Rb`/`Rv`/`RS`/`RC`/`Rk`）。
- 双击：`detail>=2` 时先走文本词选择（`ey.startWordDrag` / `eG`），不直接创建元素评论。

**② 区域（region）**
- 在 comment mode 下 `pointerdown` 记录 `{pointerId,start,current,rect,isDraggingRegion:false,framePath,frameUrl}`（`en.current`，`@396xxx`）；`pointermove` 计算 `tF(o, i)` 得到 rect（超过拖动阈值才成为 region）；`pointerup` 时 `m({currentDragSelection, suppressFollowUpClick:true})` 构造 anchor（`@397283–@398412`）：

```js
{ kind: "region", pageUrl, frameUrl, title: "Selected browser region",
  elementPath: "browser region", point: { xPercent, y: y + scrollY },
  rect: { x, y: y + scrollY, width, height }, isFixed: false,
  role: null, name: null, selector: null, framePath, nearbyText: null,
  documentContext, ...(scrollContainers 非空时) }
```

- 随即 `sendMessageToHost({type:"browser-sidebar-runtime-open-editor", target:{mode:"create"}, anchorState, wantsScreenshot:true})`，本地进入 region 编辑器状态；region 用虚线框 `.region-box`、提交后 `posted-region-highlight` 高亮。

**③ 文本（text）**
- 原生文本选择 + `mouseup` / `selectionchange` 捕获：`e6` 调 `tC.U()` 读取当前 selection（`capture-text-selection` 消息也走此路径）；`e4`（`create-comment-from-selection`）把 selection 交给 `eG`（`@374101`）；`eG` 生成 `kind:"text"` anchor：`selectedText`（≤ 20,000 字符）、`selectionRects`（≤ 1,000 个 rect）、`textLocator`（`dom` 或 `form-control`，含 `direction`、`rangeText`、`selector`、`shadowHosts`、`startOffset`、`endOffset`），并带 `annotationFeatures`（如 `text-containers`、`requests`）。
- 选中文字时页面用 `::highlight()` 高亮（`text-selection-highlight`、`data-browser-comment-text-selection-active`、`data-browser-comment-text-selection-mirror`）；`open-editor` 同样带 `wantsScreenshot:true`，`replaceAnchor` 支持用文本选择替换已有元素 anchor。
- 键盘快捷键进入时（`create-comment-from-selection` 带 `source:"keyboard-shortcut"`），preload 的 `e4` 会使用当前 selection，若 selection 是 text 则 `eG(..., {fromSelectionShortcut:true})`。

**④ 多选追加（multi-select）**
- 修饰键：`rd = ["Alt","Shift","Meta","Control"]`（`@355330`）；`canUseAnnotationMultiSelect` 为 true 时，按住 `Shift` 点击/拖动（或通过 overlay 编辑器的选择列表）把新目标追加到当前编辑的 `additionalAnchors` / `additionalSelections`；`additionalAnchors` 会渲染为 `Selected element N:` / `Selected area N:` 提示，并带 `selectionSourceIndexes` 与编号 marker。
- 编辑器底部有 `data-browser-comment-annotation-selections` 行（`browserSidebarCommentOverlay.selectedItems`、`selectedAreaLabel`、`Remove {label} from annotation`、`data-browser-comment-annotation-selection`），可移除某个附加选择。

**⑤ virtual（站点声明式 API）**
- 页面带 `oai-annotatable` 等属性且 `canUseSiteAnnotationApi` 时，点击/`codex:open-annotation` 走 `kind:"virtual"`：`surfaceId`、`targetId`、`pageUrl`、`frameUrl`、`framePath`、`selector`、`role`、`name`、`nearbyText`、`isFixed:true`、`point:{xPercent,y}`、`rect`、`scrollContainers`；可带 `annotationFeatures`（`selectable-containers`、`text-containers`、`requests`、`custom-controls`）与 `elementMetadata`/`elementName`；有 `annotationControls` 时渲染站点声明的控件。

**Markers 与高亮**
- 已保存 comment 在页面上显示数字 marker（`data-browser-comment-marker`，`aria-label="Browser comment {commentNumber}"`，`marker saved-marker`；`draft-marker` 为未保存草稿，`aria-label="Focus unsaved browser comment"`）；hover 放大 1.08、`data-selected` 选中态；点击 marker 发 `browser-sidebar-runtime-select-comment` / `open-comment-preview`；区域/文本在滚动/缩放时重算（`ResizeObserver`/`MutationObserver`/`visualViewport`）。
- 元素 metadata 的 `color`/`font` 等 label 来自 `browserSidebarCommentRuntime.elementMetadata.*`（`webview 853387`）；Google Docs 等有专用 `google-docs-annotation-box`/`google-docs-element-box` 样式与 `documentContext`。

### 4.4 overlay 注释编辑器：位置、结构、按钮、快捷键 [观测]

**位置/承载**
- 编辑器**不在页面 DOM 内**：主进程 `overlayManager`（class `eh_`，`early-bootstrap-601 @2377xxx–@2402xxx`）根据 `browserBounds` + `viewportScale` + anchor 计算 `overlayWindowBounds`、`editorFrame`、`metadataAnchor`、`placementStrategy`、`previewAlignment`、`maxSurfaceWidth/Height`、`reservedTrayHeight`；通过 `browser-sidebar-comment-overlay-session` 发给**主窗口渲染层**（`syncOwnerRenderer`，`@2395611–@2396152`）。
- 渲染层在 `browser-sidebar-comment-popup-root`（portal；`webview/async/305015 @26019`、`88952`）或独立 popup window（`popupWindow:eZ`）里渲染 `K(...)` 组件；容器 `data-browser-comment-editor-surface`，绝对定位到 `editorFrame`。**预览模式**（hover/点击已有 marker 的预览）用 `surfaceMode:"preview"`，编辑器模式用 `surfaceMode:"editor"`；`overlayWindowBounds` 在 preview 时扩 8px（`ehz` `@2401178`）。
- 卡片尺寸：`browserSidebarCommentOverlay` 基础宽 `294px`，wide 模式 `344px`（`80172 @122606`：`width: t ? "w-[344px]" : "w-[294px]"`）；高度随内容/输入行自适应，`ResizeObserver` 回传尺寸给主进程重新定位；卡片可拖拽（`onPointerDown/Move/Up` 实现 `rA.current`，4px 阈值，`@129539`）；`data-browser-comment-editor-tray-surface`、`data-browser-comment-editor-footer-actions`、`data-browser-comment-create-actions`、`data-browser-comment-metadata` 等 data 属性。
- 页面不可见/窗口最小化/owner 失焦时 `hiddenFocusOwners`/`showOverlayWindowIfOwnerFocused` 控制显示；`isLightDismissible`、点击外部/`Escape` 关闭预览或取消编辑器（`@28253`、`@39236`）。

**编辑器内容（自上而下）**
1. **metadata 头/预览区**：`data-browser-comment-metadata`；目标标签（如 `button: 开始使用`）、选择列表（多选时 `selectedItems`/`selectedAreaLabel` + 移除按钮）、design tweaks 计数（`previewTweaksCount`）、页面/元素 metadata（可折叠 `annotationCommentEditor.metadata.showMore/showLess`）。预览模式展示完整 comment 与 metadata（`reviewPromptAndMetadataBeforeSubmitting` / `reviewMetadataBeforeSubmitting` / `reviewPromptBeforeSubmitting` 提示；需要滚到底才能提交，否则主按钮变成 `Scroll to bottom`，`@102625`、`@115903`）。
2. **富文本输入**：ProseMirror 编辑器（`data-browser-comment-editor-input-shell`），placeholder 为 `Add a comment…`（`browserSidebarCommentOverlay.placeholder`）或当有 design controls 时 `Describe these changes...`（`tweaksPlaceholder`）；支持 `@` mention（`cwd`/roots 上下文）、附件（图片）、听写（`hasDictationShortcut`）；`browser-sidebar-comment-overlay-insert-text` 消息可在光标处插入文本（如点击 marker 引用）。
3. **底部动作行**：`data-browser-comment-editor-footer-actions` / `data-browser-comment-create-actions`；左侧 `Delete`（编辑已有 comment 时，`browserSidebarCommentOverlay.delete`，aria-label `Delete`）、附件/听写按钮；右侧主提交按钮 `data-browser-comment-submit`（`Send` / `Add` / `Comment` 图标或文字）；编辑模式有 `Save`（`browserSidebarCommentOverlay.save`）与 `Cancel`（`browserSidebarCommentOverlay.cancel`）。
4. **Adjust（design editor）入口**：`data-browser-sidebar-design-editor-toggle`，按钮 title `Adjust`（`browserSidebarCommentOverlay.tweak`），图标 `DesignEditorEntry`；打开后进入 `annotationEditorMode: "design"`，编辑器变为 design 面板（`browserSidebarDesignEditor.*`：targetTag、textProperty、spacing 折叠/展开、flex direction、alignment/distribution、color/select/range/toggle 控件、scrub 等；`80172 @...`、`browser-page-preload.js @350588–@356000`）。

**快捷键**
- `Enter` = 主提交模式（primary）；`Ctrl+Enter`（macOS `⌘+Enter`） = modified 提交模式（direct↔saved 切换）；提示浮层显示 `Enter` / `Ctrl+Enter`（`80172 @140125`）。
- `Escape` 关闭/取消（`allowWithinEditable`），`Shift+Enter` 换行（ProseMirror 默认）。
- `Ctrl/Cmd+Shift+.` 切换标注模式；`Space` 暂停标注；`Alt` 设计修饰键；`Shift` 多选追加。
- 工具栏可拖动/方向键移动，`Home` 重置位置（`Move toolbar` / `Drag or use arrow keys to move. Press Home to reset.`）。

**实时改样式（design tweaks）**
- 页面 preload 将当前 `designChange.declarations` 中 `value !== previousValue` 的声明拼成 CSS（`[data-codex-browser-design-group~="<draftAttribute>"] { property: value !important; }`，`@350588` 的 `S()`），注入 `<style id="codex-browser-design-draft-style">`；文本修改保存原值到 `data-codex-browser-design-original-text`，预览时替换 `textContent`；每个受影响元素在 `data-codex-browser-design-group` 记录 draft 属性；清理时 `n1()` 恢复原文本/移除属性/style。**因此是“实时预览、可撤销”的页面样式改动，不是永久改站点源码**；提交时只把 `designChange` 结构化数据发给模型，由模型去改源码/design tokens。
- `designChange` 结构（`browser-page-preload.js @351513` 的 `n5()`）：`{ id, anchor, annotationControls, annotationControlChanges, declarations, draftAttribute, markerViewportPoint, provenance, selector, targetLabel, elementTagName, text:{previousValue,value}, themeVariant?, viewportSize }`；`declarations[]` 由 `h.r(styles, overrides)` 计算，`provenance` 由 `h.T(styles)` 得到（`selectorText`/`sourceUrl`/`sourceLine`/`sourceColumn`）；`text` 为 `{previousValue, value}`。
- 页面 preload 在 `comment`/`design` 模式下监听 `browser-sidebar-runtime-design-scrub-changed`（`{property,isEditingControl}`）以显示 scrub overlay；`browser-sidebar-runtime-open-design-editor-at-point` 可对元素直接打开 design 编辑器。
- 设计编辑器的站点声明 controls：`annotationControls.controls` 支持 `color`/`select`/`range`/`toggle`（schema 见 preload `@...`）；提交后 prompt 里渲染 `Site-declared control changes: [...]`。

### 4.5 截图策略 [观测]

- 设置：`browser-annotation-screenshots-mode`，schema `always | necessary`，默认 **`always`**（`early-bootstrap.js @91073`、`@231338`；描述 "When browser annotation screenshots are included"）。另有 `browser-annotation-markers-visible`（默认 true）。
- 触发：`handleOverlaySubmit`（`early-bootstrap-601 @2429556+`）计算 `f = "virtual" !== anchor.kind && session.wantsScreenshot !== false && t.captureScreenshot !== false`；元素默认截图（`wantsScreenshot` 未显式 false 时也算 true）；region/text/virtual 的 `open-editor` 显式带 `wantsScreenshot: true`；站点 API 可传 `omitScreenshot: true`。
- 区域/文本/虚拟锚点：`b = edit 模式之外 && f && 单 anchor && 注释序号 >= tE.RQ(10)` 时 `shouldUseCompactScreenshot=true`；`v = cropScreenshotToRegion===true && kind!=="element" && 单 anchor`；`C = (b||v) ? ehs(viewportRect, viewportPoint) : null`，`ehs` 把 anchor rect 与 marker 点周围 `Rf.Q` 方框求并集（`early-bootstrap-601 @2372041`）。
- 截图来源：`captureCommentScreenshot` → `webContents.capturePage()` 得到 `nativeImage`；`epu` 处理裁剪/缩放（`@2454794+`）：有 `cropViewportRect` 时按 `cropViewportRect` + `cropPaddingPx`（16 或 32 CSS px）映射到图像像素并裁剪；否则 `eha(size, rect, viewportSize, padding)`；再 `eph(img, compact?768:1024)` 把最长边限制在 768（第 10 个及以后 comment 的 compact）或 1024（默认 `epc(n)` 1280/768? 见 `epc`/`eph` 定义：`epc(e){return e?768:1280}`，`epu` 里 `eph(..., n?768:1024)`）。最终 `epd` 生成 `{annotationViewportRect, cropPaddingPx?, cropViewportRect?, dataUrl: img.toDataURL(), isCompact?, markerViewportPoint?, width, height}`。
- 页面侧配合：`browser-sidebar-runtime-prepare-comment-screenshot {commentId}` 让 preload 隐藏/准备 UI 并在下一帧回 `browser-sidebar-runtime-comment-screenshot-ready {commentId, annotationViewportRect, markerViewportPoint, skipScreenshotCapture?}`；主进程 `runtimeCommentScreenshotWaiters` 等待，超时 1s（`browser-sidebar-comment-screenshot-ready-timeout`；错误 "Timed out waiting for browser annotation screenshot"）。
- 截图在 comment 中存为 `screenshot`（dataUrl + 元数据）；在 prompt 中作为 **labeled image** 附件发送：元素 anchor 用 `Saved marker screenshot: attached as a labeled image for Comment N`；region/text 用 `Annotated screenshot: attached as a labeled image for Comment N`；design tweak 用 `## Requested annotation`（见 §6）。
- 额外图片：`attachedImages`（编辑器附件）在 prompt 中为 `Attached images: N additional labeled images for Comment N` / `Attached image: 1 additional labeled image for Comment N`；发送限制见 §6.6。

## 5. 数据模型

### 5.1 Comment（页面内/主进程 snapshot 模型）[观测]

`epp()`（`early-bootstrap-601 @2456456`）与 `epw()`（`@2457364`）构造 comment：

```jsonc
{
  "id": "<uuid>",
  "createdAt": "2026-12-31T02:00:00.000Z",
  "anchor": { /* 见 5.2 */ },
  "additionalAnchors": [ /* 可选，多选追加 */ ],
  "color": "blue",
  "markerViewportPoint": { "x": 620, "y": 300 },   // element/virtual 才有
  "attachedImages": [ /* {dataUrl, filename?, localPath?} */ ],
  "body": "用户输入的评论正文",
  "pageInitialComment": "站点预填评论",
  "wantsScreenshot": true,
  "designChange": { /* 见 5.3，可选 */ },
  "screenshot": {
    "dataUrl": "data:image/png;base64,...",
    "width": 1024, "height": 640,
    "annotationViewportRect": { "x": 0, "y": 0, "width": 1440, "height": 900 },
    "cropPaddingPx": 32, "cropViewportRect": { /* 可选 */ },
    "isCompact": false,
    "markerViewportPoint": { "x": 620, "y": 300 }
  },
  "themeVariant": "dark",          // 当时 app 主题
  "viewportSize": { "width": 1440, "height": 900 },
  "status": "queued",              // 提交后（epw）
  "comment": "提交时的正文快照",     // 提交后（epw）
  "updatedAt": "2026-12-31T02:00:01.000Z"
}
```

- 草稿/已保存区别：编辑器创建时用 `epp`（无 `status`/`comment`）；提交保存/直接提交时 `epw` 附加 `status:"queued"`、`comment`、`updatedAt`；`edit` 模式只更新 `body`/`attachedImages`/`designChange`。
- 渲染时 comment 编号（`commentNumber`）由 snapshot 顺序/`tE.ym(comments)` 计算；`additionalAnchors` 各自分配 selection 编号。

### 5.2 Anchor schema（`early-bootstrap-601 @1571998–@1572735`）[观测]

公共基类 `Rb`：

```jsonc
{
  "documentId": "<可选>",
  "annotationRequestIncludesPrompt": true,          // 可选
  "annotationFeatures": ["selectable-containers", "text-containers", "requests", "custom-controls"],
  "pageUrl": "https://example.com/pricing",
  "frameUrl": null,
  "title": "Pricing",
  "elementPath": "html[1]/body[1]/main[1]/section[2]/button[1]",
  "point": { "xPercent": 55.5, "y": 540 },        // 文档坐标 y（含 scrollY）
  "rect": { "x": 620, "y": 540, "width": 160, "height": 44 }, // 文档坐标 rect
  "isFixed": false,
  "framePath": [],
  "immediateText": null,                            // 可选
  "documentContext": null,                          // Google Docs 等
  "scrollContainers": [{ "selector": "...", "scrollLeft": 0, "scrollTop": 0 }]
}
```

| kind | 额外字段 | 说明 |
| --- | --- | --- |
| `element` | `runtimeElementId?`、`elementMetadata?`（清洗后的对象，≤ 6 键/≤ 2048 字节）、`elementName?`、`role`、`name`、`selector`、`nearbyText` | 单击元素；`selector` 可为 null（无稳定选择器）；`runtimeElementId` 用于同一 DOM 实例的精确匹配 |
| `region` | `role:null`、`name:null`、`selector:null`、`nearbyText:null`；`title:"Selected browser region"`、`elementPath:"browser region"` | 拖拽框选；`rect` 为文档坐标 |
| `text` | `selectedText`（≤ 20,000）、`selectionRects`（≤ 1,000）、`textLocator`：`{kind:"dom", direction:"backward"\|"forward", rangeText, selector, shadowHosts, startOffset, endOffset}` 或 `{kind:"form-control", ...}`；`role/name/selector/nearbyText` | 文本选择；`textLocator` 用于重定位文本范围 |
| `virtual` | `surfaceId`、`targetId`、`role`、`name`、`nearbyText`、`isFixed:true`、`point{xPercent,y}`、`rect`、`scrollContainers?` | 站点声明式 API（`oai-annotatable`） |

`elementMetadata` 来自 preload 的 `h.G(e)`/`h.T(styles)`（计算样式白名单：颜色/字体/间距/flex 等），`elementName` 来自 `h.lh` 等；prompt 中的 `Element metadata: {...}` 由 `cf()`（`app-server-host-366 @476163`）序列化。

### 5.3 DesignChange [观测]

```jsonc
{
  "id": "design-<uuid>",
  "anchor": { /* 被编辑元素的 element anchor */ },
  "annotationControls": { "controls": [ /* 站点声明控件 */ ] },
  "annotationControlChanges": [ { "callback": "...", "previousValue": "...", "value": "..." } ],
  "declarations": [ { "property": "color", "previousValue": "rgb(0, 0, 0)", "value": "#ff6a00" } ],
  "draftAttribute": "<draft id>",
  "markerViewportPoint": { "x": 620, "y": 300 },
  "provenance": [ { "property": "color", "selectorText": ".btn-primary", "sourceUrl": "...", "sourceLine": 42, "sourceColumn": 5 } ],
  "selector": ".btn-primary",
  "targetLabel": "button: 开始使用",
  "elementTagName": "button",
  "text": { "previousValue": "开始使用", "value": "立即体验" },
  "themeVariant": "dark",
  "viewportSize": { "width": 1440, "height": 900 }
}
```

### 5.4 commentAttachment 序列化（`tE.Pi` → `tV`，`early-bootstrap.js @121283`）[观测]

主进程把 comment 交给渲染层时（`browser-sidebar-direct-comment`）用 `tE.Pi(ehI(comment, pageUrl), lineNumber, browserTabId)`；`tV` 生成：

```jsonc
{
  "type": "comment",
  "content": [ { "content_type": "text", "text": "<正文>\n<design tweak 变更摘要>" } ],
  "position": { "side": "right", "path": "browser:<title 或 host/path>", "line": N },
  "localBrowserContext": {
    "pageUrl": "...", "framePath": [], "frameUrl": null,
    "additionalSelections": [ /* 非 virtual 的 additionalAnchors 摘要 */ ],
    "selectedText": "...",            // text 类型
    // 非 text 类型：
    "targetDescription": "Selected browser region" / title,
    "targetImmediateText": "...", "targetRole": "...", "targetName": "...",
    "targetSelector": "...", "targetPath": "...",
    "targetRect": { "x": 620, "y": 540, "width": 160, "height": 44 }, // 非 element
    "nearbyText": "...",
    "elementName": { ... }, "elementMetadata": { ... },   // 非 region
    "virtualTarget": { "surfaceId": "...", "targetId": "..." }, // virtual
    "documentContext": null
  },
  "localBrowserCommentMetadata": {
    "browserTabId": "...", "commentId": "<uuid>",
    "hasAnnotationFeatures": true,
    "kind": "element|region|text|virtual",
    "markerViewportPoint": { "x": 620, "y": 300 },
    "themeVariant": "dark",
    "viewportSize": { "width": 1440, "height": 900 }
  },
  "localBrowserScreenshot": { "dataUrl": "data:image/png;base64,...", "width": ..., "height": ..., "commentId": "..." },
  "localBrowserDesignChange": { "group": { /* designChange */ } },
  "localBrowserAttachedImages": [ /* 可选 */ ]
}
```

`designChange` 存在时正文会追加变更摘要（`text: old -> new`、`property: old -> new`），`position.path` 优先用 `anchor.title`（为空则用 URL host+pathname）；`localBrowserCommentMetadata` 中的 `browserTabId` 在渲染层提交前会被剥离（`647747 @446170`）。

### 5.5 数量/长度限制 [观测]

- 单条 comment 正文：`max(240)`（`early-bootstrap.js module 61361` 的 `r = a.Pe().max(240)`；preload 的 `initialCommentMaxLength: 240`、`textSelectionMaxLength: 20,000`）。
- 截图 compact 阈值：`tE.RQ = 10`（第 10 个及以后 comment 用 compact 截图）。
- 发送时：最多 9 个附件（`m(_,o)+C.length>9` → `orbit.browserAnnotations.tooManyAttachments`: "This message has too many attachments. Remove an attachment or annotation and try again"）；额外图片不支持（`extraImagesUnsupported`: "Additional images aren't supported in browser annotations. Remove the extra images and try again"）；还有 `tooLarge`（"These annotations are too large to send together. Send fewer annotations or attachments"）、`contextTooLarge`、`summaryTooLarge`、`pendingSendLimit`（"Finish retrying pending annotation messages before sending another"）等错误（`webview 134149`、`786120`、`842199`）。
- 站点 annotation controls：最多 12 个控件、每个 select 最多 12 个选项；`annotationControls` payload ≤ 16,384 字节（preload 常量 `H.controlLimits`）。

## 6. 标注如何进入对话 / 模型

### 6.1 路径 A：直接提交（QUICK / 编辑器 Send / direct-comment）[观测]

1. 渲染层调用 `browserHost.submitComment({browserTabId, conversationId, sessionId, body, attachedImages, designChange?, cropScreenshotToRegion?, submitDirectly?})`（`webview 305015 @39236`）。
2. 主进程 `handleOverlaySubmit`（`early-bootstrap-601 @2429556–@2431200`）：`w = "create"===target.mode && t.submitDirectly===true`；构造 `epp({anchorState, body, session, commentId: randomUUID(), attachedImages, designChange})`；若 `f` 则 `await captureCommentScreenshot({target:{mode:"direct"}, comment, ...})`；然后向 owner 渲染层 `sendBrowserEvent(d, {type:"browser-sidebar-direct-comment", browserTabId, conversationId, sessionId, body, comment: tE.Pi(ehI({...comment, screenshot}, pageUrl), 1, browserTabId)})`（`@2431054–@2431200`）。
3. 渲染层收到 `browser-sidebar-direct-comment`：`647747 @446170` / `134149 @729682` / `444252 @512513`：若 composer 忙/有 pending/不可用，则把 `comment` 追加到 draft annotations（`E` 函数：`L.x(S,A,e=>[...e,n])`，即回退为 composer 附件）；否则直接提交 user message：`commentAttachments: [comment]`（`submittedCommentAttachments`），并带 `inAppBrowserContext`（`D.I(...)` / `browserCommentContext`），`submitDirectly` 的语义是跳过 composer 直接发消息。
4. 提交成功后调用 `closeCommentOverlay` 关闭编辑器/清理；失败时显示 `Couldn't send these annotations. Your comments are still available`（`orbit.browserAnnotations.sendFailed`）并保留 draft。

### 6.2 路径 B：保存/批量（BATCH / saved / Add + Send）[观测]

1. 编辑器选择 `saved`（主按钮 `Add` / `Comment`，或 `Ctrl/Cmd+Enter` 切换）：主进程 `handleOverlaySubmit` 走 `create` 分支：`epp(...)` → `i.snapshot.comments = epy(i.snapshot.comments, s)`（upsert）；`dismiss` 编辑器；`syncCommentSnapshot` 同步给渲染层；`captureCommentScreenshot({target:{mode:"saved", owner}, ...})` 截图并回填到 comment；页面 preload 通过 `browser-sidebar-runtime-sync` 收到 comments 并渲染 marker。
2. 工具栏 `Annotating · N`、`Send N pending annotations`；`add-annotations-to-composer` 命令（`early-bootstrap-601 @2896203`）→ `addAnnotationsToComposer`：把 `interactionMode` 切回 `browse`、`dismiss`、`prepare` 并同步状态；渲染层把 pending 注释作为 composer draft annotations 呈现（`composer.draftAnnotations.*`、`data-draft-annotation-preview`、`data-annotation-attachment`；见 §6.5）。
3. 用户发送消息（或工具栏 `Send` 通过 `submit-browser-tweaks` / `codex-browser-sidebar-tweaks-submit-request` 触发）时，composer 把 draft annotations 作为 `commentAttachments` 随 user message 一起提交；`pg()` 埋点区分 `browser_comment_send_mode`: `direct` / `saved_single` / `saved_batch` / `none`（`webview 647747 @360606`）。
4. 退出标注模式时若有未发送注释：`Discard annotations?` 确认框（`You have annotations that haven't been sent.` / `Keep annotations` / `Discard`）；确认则 `discard-pending-annotations` → 主进程 `clearAnnotations(..., false)` 清除 pending；`Keep annotations` 保留。

### 6.3 prompt 渲染（app-server-host）[观测]

**常量**（`app-server-host.js` module `5904`，`@679940–@682863`；`app-server-host-366 @476xxx` 同源）：

```js
"# Browser comments:"                    // it.O
"## User Comment"                        // it.s（后接编号 N）
"## Requested annotation"                // it.j（design tweak 用，后接编号 N）
"## Comment"                             // it.F
"Browser"                                // it.Q
"Browser annotation: text"               // it.G
"Browser annotation: graphics snapshot"  // it.E
"Saved marker screenshot: attached as a labeled image for Comment ${e}"   // it.t
"Annotated screenshot: attached as a labeled image for Comment ${e}"      // it.k
"Annotated PDF screenshot: attached as a labeled image for Comment ${e}"  // it.U
"Attached images: ${t} additional labeled images for Comment ${e}"       // it.$（t=1 时为 "Attached image: 1 additional labeled image for Comment N"）
"# Diff comments:"                        // it.b
"# Selected text:"                        // it.x
```

**单条 comment 的渲染**（`cH(e,t,r)`，`app-server-host-366 @493266–@505992`；`e` 为 commentAttachment，`t` 为编号 N，`r` 为 diff hunk map）：

```text
## User Comment N                    （有 localBrowserDesignChange 时为 ## Requested annotation N）
Browser
Page URL: <localBrowserContext.pageUrl>
Frame: <framePath.join(" > ") 或 top document>
Frame URL: <frameUrl>                 （若有）
Element metadata: {"name":...,"metadata":{...},"virtualTarget":...}   （cf()，元素/虚拟且非 iframe 时）
Storybook story: <id>                 （若 frameUrl 是 iframe.html 且带 id）
Google Docs context: ...              （若有 documentContext）
Target: <targetDescription>           （非 text 时）
Target role: <targetRole>
Target selector: <targetSelector>
Target path: <targetPath>
Area rectangle: x=.., y=.., width=.., height=..   （region/virtual 且 targetRect）
Nearby text: <nearbyText>             （非 text 时）
Selected text: <selectedText>         （text 类型）
Selected element 2: ... / Selected area 2: ...  （additionalSelections，逐个渲染）
Node position: (x, y) in WxH viewport   （element/virtual，marker 点）
App theme at comment time: <dark|light> mode
Browser annotation: text              （text 类型）
Browser annotation: graphics snapshot （virtual 类型）
Saved marker screenshot: attached as a labeled image for Comment N   （element 有 localBrowserScreenshot）
Annotated screenshot: attached as a labeled image for Comment N      （region/text/virtual 有 localBrowserScreenshot）
Attached images: N additional labeled images for Comment N           （若有 localBrowserAttachedImages）
Comment:
<comment 正文>
Additional user guidance: <...>       （可选）
```

**顶层组装**（`app-server-host-366 @487668–@491543`）：遍历 `commentAttachments`，浏览器 comment 走 `cH(a,i+1)` 累积到 `n`；其他类型（diff/artifact 等）走各自分支；若 `n` 非空，最终在消息上下文追加：

```js
b += ` ${it.O} ${n}`    // " # Browser comments: " + 所有 cH 块
```

同时 `commentAttachments` 里的截图/附加图片会转成多模态输入块：`localBrowserScreenshot` → `{type:"text", text:"Saved marker screenshot..."}` + `{type:"image", url: dataUrl}`（`app-server-host.js @685802` 附近的 `commentAttachments` 循环：`uQ.u(e,r)` / `uQ.E(e,r)` / `uQ.r(r)` + `uZ(dataUrl)`）。也就是说：**文本上下文（# Browser comments: 块）+ 图片（labeled image，dataUrl 内联）一起进入模型输入**。

### 6.4 合成示例（根据 §6.3 代码拼出的 prompt 片段，非实机抓包）

> 说明：下面是为复刻方准备的“预期输出形状”，字段来自 `cH`/`tV` 的代码逻辑，**不是从真实对话里抓到的原文**；实际空白/换行由模板拼接决定。

```text
## My request:
<用户在 composer 里写的请求>

# Browser comments: 
## User Comment 1
Browser
Page URL: https://example.com/pricing
Frame: top document
Element metadata: {"name":"button: 开始使用","metadata":{"color":"#2563eb","font":"14px / 20px Inter"}}
Target: button: 开始使用
Target role: button
Target selector: main > section.pricing > button.primary
Target path: /html[1]/body[1]/main[1]/section[2]/button[1]
Node position: (700, 322) in 1440x900 viewport
App theme at comment time: dark mode
Saved marker screenshot: attached as a labeled image for Comment 1
Comment:
把主按钮改成品牌橙色，文案换成「立即体验」

## User Comment 2
Browser
Page URL: https://example.com/pricing
Frame: top document
Area rectangle: x=120, y=640, width=480, height=180
Nearby text: 价格方案
Annotated screenshot: attached as a labeled image for Comment 2
Comment:
这个区域对齐有点歪，卡片间距再大一点
```

### 6.5 UI 上 comment 卡片/附件的呈现 [观测]

- **页面内**：marker 数字气泡（`Browser comment N`，hover 放大，选中态）；hover 已有 marker 显示预览（`browser-sidebar-comment-overlay-session` 的 `surfaceMode:"preview"`，编辑器卡片只读展示，点击可进入编辑）；草稿 marker 带未保存样式（`draft-marker`），`Focus unsaved browser comment`。
- **工具栏**：`Browser annotations` 工具栏（可拖动）；pending 计数；`Send N pending annotations`；`Discard annotations`；`Exit annotation mode`；markers 显示开关（眼睛图标）；截图按钮（`canCaptureScreenshot`）；`Adjust`/design 入口在编辑器内。
- **composer 中的附件卡片**：
  - 每个标注渲染为 `data-annotation-attachment` 的 chip/card（`webview 509236 @6921104–@6922033`）：图标（普通 annotation 或 design tweak 图标）、label（`label` 或默认 `Annotation {number}`）、可选引用文本（`“{selection}”`，`stacked` 布局）、删除按钮（`aria-label="Remove annotation {number}"`）、点击进入编辑。
  - pending 注释行（`webview 448720 @19991–@21663`）：`data-draft-annotation-preview` 卡片行（`number: t+1`），带自适应可见数量；溢出按钮显示 `{count} more annotations` 或 `View all annotations`，弹出 popover（`aria-label="Annotations"`，列表 + 底部 `Remove all`）；`composer.draftAnnotations.list` = "Annotations"。
  - 编辑：`ComposerAnnotationEditor`（lazy chunk `303781`，标题 `Edit annotation`，输入区 label `Annotation comment`），复用注释编辑器组件（`80172` 等），`browser-sidebar-comment-overlay-insert-text` 也可在 composer 编辑器插入文本。
  - 发送后：user message 带 `commentAttachments`；回复 UI 里目标标签默认 `Browser annotation`（`orbit.browserAnnotations.replyTarget`，`446128 @1861`），design tweak 变更以 `property: old → new` / toggle `On/Off` 摘要展示（`orbit.browserAnnotations.replyTweakValue` 等）。
  - 失败/恢复：`Couldn't send these annotations. Your comments are still available`、`Couldn't restore all queued annotations. Reopen this chat to try again`、`Your message and annotations are too long...` 等；draft/上传队列有持久化（`orbit-annotation-uploads-v1:`）。

### 6.6 其他相关入口 [观测]

- **截图按钮**：工具栏 `captureScreenshot`（`canCaptureScreenshot`）；截图可复制/附加到聊天（`browser-sidebar-screenshot-copied`、`browser-sidebar-image-attachment`）。
- **图片拖拽**：页面内拖拽图片到聊天 → `browser-sidebar-runtime-image-drag-started/ended` → `browser-sidebar-image-drag-state`、`browser-sidebar-image-attachment`（`early-bootstrap-601 @2326850` 等）。
- **MCP App / agent 浏览器**：`mcp-annotation-runtime.js` 让 agent 打开的 MCP App 页面也能用同一套标注；`isAgentControllingBrowser` 时禁用用户标注/站点请求（`getAnnotationButtonPage` 条件、`canUseSiteAnnotationApi` 要求 `!isAgentControllingBrowser`）。
- **PDF / artifact 标注**：PDF 有自己的 `localPdfContext` / `localPdfCommentMetadata` / `localPdfScreenshot` / `PDF annotation {commentNumber}`；artifact（dashboard/slides/sheets）用 `localArtifactAnnotationContext` / `localArtifactCommentContext` 等；**不要与 browser comment 混为一谈**。

## 7. 对我们可复刻的最小功能集建议

> 目标：把「侧边浏览器里点选/框选/选文字 → 写评论/截图 → 一键进入对话/模型」复刻进 DSH。以下按投入/价值排序，不照搬 Codex 的全部复杂度。

### 7.1 P0（MVP，建议首版必做）

1. **侧边浏览器视图**：主进程/宿主侧用一个独立 web view 承载网页（Electron 下 `WebContentsView`；若 DSH 是 Web 页面而非 Electron，则 iframe 无法读取跨域 DOM，必须改为浏览器扩展/content script 或 CDP 方案，见 §7.4）。注册 preload（contextIsolation + sandbox），实现「进入/退出标注模式」和页面生命周期。
2. **标注模式入口**：侧栏工具栏按钮（label 用「Ask ChatGPT / Annotate」语义）+ 快捷键（`Ctrl/Cmd+Shift+.`）+ 可选右键菜单；按钮 `pressed` 态；非网页 tab 禁用；`Esc` 退出。
3. **三种选择**：
   - 元素：hover 高亮 + metadata 小卡；单击生成 `element` anchor（selector/xpath/elementPath、tag、role、name、text、rect、pageRect、elementMetadata）。
   - 区域：拖拽（> 阈值）生成 `region` anchor（rect、pageRect、nearbyText）；显示虚线框。
   - 文本：原生选择 + mouseup/selectionchange 捕获 `text` anchor（selectedText、selectionRects、textLocator 简化版：selector + offsets + rangeText + direction）；显示高亮。
4. **页内标注层**：shadow DOM 承载 markers（数字气泡）、hover/region/text 高亮、选择光标；`pointer-events` 分层；`Space` 按住暂停标注恢复网页交互（保留输入框输入）；`Esc` 退出。
5. **注释编辑器**：宿主 UI 渲染悬浮卡片（或子弹窗/portal）覆盖在页面上方，锚定选区/点击点；输入评论（富文本可选，MVP 用 textarea/contenteditable 即可）；按钮：`Add`（加入待发送）/`Send`（直接发送，按 flow）/`Delete`（编辑已有）/`Cancel`；`Enter` / `Ctrl+Enter` 快捷键；编辑时高亮对应目标。
6. **截图**：`webContents.capturePage()`（或等价 API）抓取视口；元素/区域默认带截图；region/text 按 rect 裁剪（padding 16–32px，限制最大边 1024/768）；截图随 comment 保存 `dataUrl`；提交时作为 labeled image 附件。
7. **数据与 prompt**：定义 comment/anchor 结构（见 §5.2/§5.4）；把 comment 渲染成与 Codex 同构的 prompt 片段（`# Browser comments:` + `## User Comment N` + `Page URL`/`Target...`/`Selected text`/`Area rectangle`/`Nearby text`/`Saved marker screenshot...`/`Comment:`），截图作为图像块（或按你的模型接口以 image part 传入）；同时把结构化 anchor/comment 保存在消息 metadata 中供后续 UI 还原。
8. **发送路径**：至少一条能跑通：直接提交（把 comment 作为附件随用户消息发出）或加入 composer（draft annotation 卡片，用户再发送）。建议两条都做：编辑器主按钮 Add、次级/快捷键 Send，工具栏「Send N pending annotations」。
9. **待发送管理**：pending 计数、`Discard annotations?` 确认、`Exit annotation mode`、删除/编辑已保存 comment、markers 显示/隐藏。
10. **错误与边界**：发送失败保留 draft 并提示；单条正文长度限制（Codex 240，可放宽到 2000）；图片/上下文大小限制；页面刷新/导航后清理 marker（anchor 按 pageUrl/framePath 重新定位）。

### 7.2 P1（第二版，价值高但成本可控）

- **多选追加**：`Alt/Shift/Meta/Control` 或 Shift+点击把额外元素/区域加入同一 comment（`additionalAnchors`；prompt 里 `Selected element 2:` / `Selected area 2:`）。
- **编辑已保存 comment**：点击 marker → 预览/编辑/删除（`select-comment`、`edit` target、`deleteSavedComment`）；marker 跟随滚动/缩放重算。
- **截图策略**：`always` / `necessary`（非元素单 anchor 时裁剪到区域）开关；`omitScreenshot`（站点/调用方指定）。
- **设计微调（design tweaks）**：可选。实现成本中等偏高：需要元素计算样式提取、CSS 声明 diff、live preview style 注入、文本修改、`provenance`（selector/sourceURL/line，若拿不到源码可留空）；但 prompt 的 `## Requested annotation N` + `Requested changes:` 对“改样式”场景非常有用。若首版不做，可只保留 comment 里“请把 X 改成 Y”的自然语言。
- **文本选择体验**：`::highlight()` 高亮、跨 iframe/shadow DOM 的 selection 提取、`textLocator` 重定位。
- **站点声明式 API（virtual anchors）**：给页面提供 `window` API 或 `data-*` 属性，让站点自带按钮/控件触发标注（`oai-annotatable` 语义）；P2 再做完整 controls。
- **composer 标注卡片**：pending annotations 行（可横向滚动、溢出「View all annotations」popover、Remove all）、逐条删除/编辑、带引用文本的 stacked 布局。
- **工具栏/入口细节**：coachmark（首次引导）、可拖动工具栏、markers 开关、截图按钮、右键菜单 Quick annotate / Annotate 两 flow。

### 7.3 P2 / 不建议首版做

- 站点自定义 `annotationControls`（color/select/range/toggle）与 controls 权限弹窗；
- `mcp-annotation-runtime.js`（CDP 注入到 MCP App/agent 页面）；
- PDF/Artifact（dashboard/slides/sheets）标注管线、artifact comment thread；
- Chrome 扩展 side panel、多标签页/历史/书签/扩展/密码管理器/下载等完整浏览器功能；
- agent 控制浏览器时的标注协作（`isAgentControllingBrowser`、`canUseAnnotationMultiSelect` 等 flag 组合）；
- 多窗口/分离窗口（detached browser tab）下的 overlay 协调。

### 7.4 DSH 中的架构落地建议

- **若 DSH 桌面端是 Electron（最接近 Codex 的路径）**：直接复用 Codex 的分层：主进程管理 `WebContentsView` + `browser-page-preload.js`（可大幅精简：去掉站点 API/design tweaks/Google Docs，只保留选择、高亮、markers、截图就绪）；侧栏/编辑器由 DSH 现有渲染层用 React 画（overlay 通过 portal 或独立透明子窗口定位到页面区域）；主进程负责 `capturePage`、comment 快照、prompt 组装/发送。
- **若 DSH 是纯 Web 应用（无 Electron 主进程）**：`<iframe>` 无法访问跨域页面 DOM，不能完整复刻；可行替代是：① 浏览器扩展（content script 注入页面，background 与 DSH 本地服务通信，参考本任务最初 PagePin 的 Bridge 思路）；② 通过 CDP/Playwright 驱动一个受控浏览器并注入脚本（类似 Codex 的 `mcp-annotation-runtime`）；③ 只对同源/嵌入页面用 iframe。需要明确告知用户能力边界。
- **Prompt 格式建议直接对齐 Codex**（模型对 `# Browser comments:` / `## User Comment N` / `Saved marker screenshot: attached as a labeled image for Comment N` 这种结构已有训练/使用先验），并保留结构化 `commentAttachments`（至少 `position.line`、`localBrowserCommentMetadata.commentId`、`localBrowserContext`）以便在对话 UI 中还原 comment 卡片/编辑/重发。
- **截图传输**：Codex 用 `dataUrl` 内联（`localBrowserScreenshot.dataUrl`），发送时转成 image 输入块（`uZ(dataUrl)`）；复刻时若走本地/远端 API，可改为上传后传 `fileId`，但 prompt 里保留 `Saved marker screenshot: attached as a labeled image for Comment N` 文本。
- **安全/稳定**：preload 仅注入受控 web view（不要注入 DSH 自身 UI）；`sandbox: true`、`contextIsolation: true`；所有 `isTrusted` 检查、输入框保护、iframe/shadow DOM 遍历上限、监听器清理；design preview 必须在退出/刷新时恢复原 DOM；页面导航后清理/重定位 marker。

### 7.5 可直接复用的最小数据契约（建议）

```ts
type Anchor =
  | { kind: 'element'; pageUrl: string; frameUrl: string | null; framePath: string[]; title: string;
      elementPath: string; selector: string | null; role: string | null; name: string | null;
      immediateText?: string | null; nearbyText?: string | null; elementName?: string;
      elementMetadata?: Record<string, string | number | boolean>;
      point: { xPercent: number; y: number }; rect: Rect; isFixed: boolean }
  | { kind: 'region'; pageUrl: string; frameUrl: string | null; framePath: string[]; title: string;
      elementPath: string; rect: Rect; point: { xPercent: number; y: number }; nearbyText: string | null; isFixed: boolean }
  | { kind: 'text'; pageUrl: string; frameUrl: string | null; framePath: string[]; title: string;
      selectedText: string; selectionRects: Rect[];
      textLocator: { kind: 'dom'; direction: 'backward' | 'forward'; rangeText: string; selector: string | null;
                     shadowHosts: string[]; startOffset: number; endOffset: number }
    | { kind: 'form-control'; direction: 'backward' | 'forward'; selector: string; shadowHosts: string[];
        startOffset: number; endOffset: number } }

interface Comment {
  id: string; createdAt: string; anchor: Anchor; additionalAnchors?: Anchor[];
  body: string; color?: 'blue'; markerViewportPoint?: { x: number; y: number };
  attachedImages?: { dataUrl: string; filename?: string }[];
  screenshot?: { dataUrl: string; width: number; height: number; annotationViewportRect: Rect;
                 cropPaddingPx?: number; cropViewportRect?: Rect; isCompact?: boolean; markerViewportPoint?: { x: number; y: number } };
  designChange?: DesignChange; themeVariant?: 'dark' | 'light';
  viewportSize?: { width: number; height: number };
  status?: 'queued'; comment?: string; updatedAt?: string;
}
```

发送给模型的附件形状（与 Codex `tV` 同构）：`{ type: 'comment', content: [{content_type:'text', text}], position: {side:'right', path:'browser:...', line:N}, localBrowserContext, localBrowserCommentMetadata, localBrowserScreenshot?, localBrowserDesignChange?, localBrowserAttachedImages? }`。

### 7.6 验收清单（MVP）

- [ ] 普通 https 网页 tab 中，点工具栏「Ask ChatGPT」/按 `Ctrl+Shift+.` 进入标注模式；按钮 pressed；非网页 tab 禁用。
- [ ] 单击元素 → hover 高亮 + metadata 小卡；编辑器出现在目标附近；输入评论 + Add → 页面上出现编号 marker；工具栏出现 pending 计数。
- [ ] 拖拽区域 → 虚线框 + 编辑器；输入评论 + Send → 直接发送消息；模型收到 `## User Comment N` + `Area rectangle` + `Annotated screenshot...` + 图片。
- [ ] 选中文字 → 高亮 + 编辑器；输入评论 + Add；发送后 prompt 含 `Browser annotation: text` + `Selected text:`。
- [ ] 按住 Space 可点击/滚动网页，松开恢复；输入框内按 Space 正常输入空格。
- [ ] Esc 退出标注模式；有 pending 时弹 `Discard annotations?`；Discard 清空，Keep 保留。
- [ ] 截图：元素/区域/文本各生成正确截图（裁剪区域正确、带 padding、尺寸限制）；`omitScreenshot` 时不生成。
- [ ] 发送失败时 draft 保留并可重试；超长/附件过多有明确错误。
- [ ] 页面滚动/缩放后 marker/高亮位置正确；刷新/导航后旧 marker 清理或重定位。
- [ ] 多选追加（P1）：Shift/Alt+点击追加第二个目标，prompt 出现 `Selected element 2:`。
- [ ] design tweak（P1）：Adjust 改颜色/文本 → 页面实时预览 → 提交后 prompt 含 `## Requested annotation N` + `Requested changes:` + `Style provenance:`；退出后页面恢复原样。

## 8. 证据索引（关键文件 → 关键位置）

> 路径根：`research/_artifacts/app-extracted/.vite/build/`（下称 `app/`）与 `research/_artifacts/webview-extracted/webview/assets/`（下称 `webview/`）。`@N` 为解包文本中的字符偏移（Node `indexOf`），用于在压缩单行 bundle 中定位。

| 主题 | 文件 | 位置/片段 |
| --- | --- | --- |
| app 版本/入口 | `app-extracted/package.json` | `name: openai-codex-electron`, `version: 26.1218.102019`, `main: .vite/build/early-bootstrap.js` |
| 标注 flow 常量 | `app/early-bootstrap.js` | `@69254` module `61361`: `BATCH:"batch"`, `QUICK:"quick"`, BATCH `{defaultSubmitMode:"saved",persistent:true}`, QUICK `{defaultSubmitMode:"direct",persistent:false}`；`tE` module `26814` `@92990` 导出 `DL:()=>tW.R`、`RQ:()=>10`、`Pi:()=>tV` |
| commentAttachment 序列化 | `app/early-bootstrap.js` | `@121283` `function tV(e,t,n)`（`type:"comment"`、`position`、`localBrowserContext`、`localBrowserCommentMetadata`、`localBrowserScreenshot`、`localBrowserDesignChange`）；`@124xxx` `tB` additionalSelections 摘要 |
| 截图设置默认值 | `app/early-bootstrap.js` | `@91073` `[a.BROWSER_ANNOTATION_SCREENSHOTS_MODE]:"always"`；`@231338` 设置 schema `annotationScreenshotsMode: {default:"always", schema: enum(["always","necessary"])}`；`@128503` `persist:codex-browser-app-route:`、`thread-browser-tabs-v1:` |
| 浏览器承载/manager | `app/early-bootstrap-601-fe8604ab69f322c8.js` | `@2842979` `browser-page-preload.js` + `class evF`（logger `browser-sidebar-manager`）；`@4488739` `browser-sidebar-*` 消息映射表；`@1571998–@1572735` anchor schema（`Rb`/`Rv`/`RS`/`RC`/`Rk`） |
| WebContentsView 参考 | `app/early-bootstrap-53-129f35c7a3a10b4d.js` | `@467096` `new WebContentsView({webPreferences:{session, preload: application-websocket-preload.js, ...}})`（非侧栏页面，用于对照）；侧栏用 `browser-page-preload.js`（见上） |
| overlay 会话/位置 | `app/early-bootstrap-601...js` | `@2395119` `createSession`；`@2395611–@2396152` `positionOverlayWindow` / `syncOwnerRenderer`（发 `browser-sidebar-comment-overlay-session`）；`@2400303–@2402500` `ehU`/`ehH`/`ehV`/`ehz`（`overlayWindowBounds`、`editorFrame`、`placementStrategy`） |
| 注释控制器/提交 | `app/early-bootstrap-601...js` | `@2403281` `browser-sidebar-comment-controller`；`@2406055` `prepare()`；`@2428277–@2429556` `handleOverlaySubmit` 前半（screenshot 策略）；`@2429556–@2431200` direct/saved 分支 + `browser-sidebar-direct-comment`；`@2431054` 发送事件；`@2438349` `handleOverlayClose`；`@2454794–@2457571` `epu`/`epd`/`epp`/`epw`/`epf`/`epy`/`epb`；`@2372041` `ehs`（rect+marker 并集）；`@2376866` `ehk`；`@2377371` `ehI` |
| 命令/模式切换 | `app/early-bootstrap-601...js` | `@2893095` `setInteractionMode`；`@2895470` `requestCommentMode`；`@2896203` `addAnnotationsToComposer`；`@2903459` `handleRuntimeExitCommentMode`；`@1565417` 命令分发（`add-annotations-to-composer` 等）；`@1609118` toolbar action 映射（`submit-browser-tweaks`/`submit-browser-tweaks-after-focus`）；`@639131` `browser.toggleAnnotationMode` 默认 `CmdOrCtrl+Shift+.`；`@2723639` 右键菜单文案 `ebc`；`@2748536` 右键菜单构建；`@2714940` `ey0()` snapshot 默认值 |
| 页面 preload | `app/browser-page-preload.js` | `@355330` `rd=["Alt","Shift","Meta","Control"]`；`@394658–@394923` Space 暂停；`@391500–@396000` runtime 消息处理；`@372963` `eZ` 元素 open-editor；`@374101` `eG` 文本 open-editor；`@397283–@398412` region 构造；`@404613–@405711` pointer 事件；`@423318` `comment-screenshot-ready`；`@348147`/`@348622` markers；`@350588–@356000` design 预览/`n5` designChange；`@343528`/`@425921` selection modifier；`@246633`/`@349198` element metadata tooltip |
| MCP runtime | `app/mcp-annotation-runtime.js` | 尾部 `window.__codexMcpAnnotationDocumentId` / `__codexMcpAnnotationHost`、`browser-sidebar-runtime-*`、`codex:mcp-annotation-state`；`app/early-bootstrap-601 @3385329` CDP 注入 `mcp-annotation-runtime.js` |
| 工具栏/编辑器 UI | `webview/async/658292.5a12f7daeb.js` | `@13822–@20401` `BrowserAnnotationBatchControls`（AddToComposer/Discard/Exit/Submit/markers/screenshot）；`@20594+` `BrowserAnnotationModeControls`（Annotate/Ask ChatGPT/Ask for changes）；coachmark 文案 |
| 标注模式按钮/快捷键 | `webview/async/853387.958d54e856.js` | `@42317` 模式按钮 label 逻辑（`askForChanges`/`askChatGpt`/`Annotate this page`）；`@89474` `browser.toggleAnnotationMode` 注册 + `Escape`；`@133543` clear-comments；`@100677` 侧栏状态 |
| 快捷键默认值 | `webview/async/182679.3d3ec8027c.js` | `@623144` `browser.toggleAnnotationMode` `defaultKeybindings:[{key:"CmdOrCtrl+Shift+."}]`；`340807`/`51766` 命令描述文案 |
| 注释编辑器 UI | `webview/async/80172.ff3c7b00fe.js` | `@102625` scroll-review 提示；`@115903` placeholder/`Save`/`Delete`/`Adjust`/提交模式；`@122606` 宽度 `294/344`、`data-browser-comment-submit`、`data-browser-comment-editor-footer-actions`；`@129539` 拖拽卡片/`data-browser-sidebar-design-editor-toggle`；`@136223–@137289` 删除/保存/发送按钮；`@140125` Enter/Ctrl+Enter 提示 |
| composer 内编辑器 | `webview/async/303781.15cdcdc313.js` | `Edit annotation`、`Annotation comment`、`ComposerAnnotationEditor`（lazy chunk） |
| overlay 提交/截图策略 | `webview/async/305015.98f0d4b5ea.js` | `@39236` `submitComment({... cropScreenshotToRegion: h, submitDirectly: i})`，`h` 由 `annotationScreenshotsMode === "necessary"` 且非 element 单 anchor 决定；`@26019` overlay 组件；`@28253` `browser-sidebar-comment-overlay-session` 处理 |
| composer 附件/卡片 | `webview/async/509236.1786ba97b3.js` | `@6921104–@6922033` `data-annotation-attachment` chip（`Annotation {number}`、`“{selection}”`、`Remove annotation {number}`）；`@2364826+` 同源 prompt 常量/函数；`@2396914+` 同源 `Y` 渲染函数 |
| draft 注释行 | `webview/async/448720.6b68ecfec0.js` | `@19991–@21663` `composer.draftAnnotations.*`（`View all annotations`、`{count} more annotations`、`Annotations`、`Remove all`）、`data-draft-annotation-preview`、`ComposerAnnotationEditor` 懒加载 |
| 附件准备/限制/错误 | `webview/async/134149.3898c81940.js` | `@703178` 发送/队列清理；`@706837` `orbit.browserAnnotations.*` 限制（9 附件、extraImages、tooLarge/contextTooLarge/summaryTooLarge）；`@729682` `eZ` composer 添加注释组件；`@729xxx` `codex-browser-sidebar-tweaks-submit-request` listener（`V7fh` 模块） |
| 直接提交处理/回退 | `webview/async/647747.79f6dafb28.js` | `@446170` `browser-sidebar-direct-comment` 处理（忙/pending 时回退为 draft；`commentAttachments: [comment]`）；`@360606` `pg()` 埋点 `browser_comment_send_mode`；`@446343+` 提交/关闭 overlay |
| prompt 常量 | `app/app-server-host.js` | `@679940–@682863` module `5904`（`# Browser comments:`、`## User Comment`、`## Requested annotation`、`Saved marker screenshot...`、`Annotated screenshot...` 等） |
| prompt 渲染 `cH` | `app/app-server-host-366-cde39246e1beeaad.js` | `@476134` `cd()`；`@476163` `cf()`（Element metadata）；`@487668–@491543` 顶层组装（`# Browser comments:` 追加）；`@493266–@505992` `cH()` 全量；`@505992` screenshot/attached images/`Comment:` 收尾；`@476163–@476262` `cF`/`cB` |
| 截图 label 辅助 | `app/app-server-host.js` | `@672287` `uQ`（`Saved marker screenshot`/`Annotated screenshot`/`Annotated PDF screenshot`/`Attached image...`/`Attached images...`） |
| 回复卡片标签 | `webview/async/446128.b40c82d832.js` | `@1861` `orbit.browserAnnotations.replyTarget` = `Browser annotation`、`replyTweakValue`/`replyToggleValue`/`replyToggleChange` 等 |
| 站点 API/权限文案 | `webview/async/175306.92d5634262.js`、`475459.d3956adbf5.js` | `Annotation mode toggle`、`Let this site start annotation mode?`、`Annotation mode lets you leave comments for ChatGPT on the page...`、`Custom annotation features are disabled...` |
| PDF 独立管线 | `app/app-server-host.js` | `@672287` `localPdfCommentMetadata`/`localPdfScreenshot`/`Annotated PDF screenshot`；`app/early-bootstrap-601 @505992` `localPdfScreenshot` 分支；PDF 标注 `PDF annotation {commentNumber}`（`webview/async/230576...js`） |

## 9. 未决问题 / 协议性歧义 / 风险

1. **实机交互未完整验证**：CUA 受审批限制，仅由 lead 在 PDF tab 上观察了工具栏；「点击元素/拖拽/选文字/overlay 外观/实际发送后 prompt」均为静态代码推断。建议在 root 会话用**普通网页 tab + 活跃线程**验证：点「询问 ChatGPT」pill（不是 PDF 的评论气泡图标）或按 `Ctrl+Shift+.`；再核对实际发送的 prompt 是否与 §6.4 示例一致。
2. **PDF tab ≠ web annotation**：`BrowserAnnotationModeControls` 的 disabled 条件包含 `tabType !== WEB`；PDF 走 `localPdfContext` 独立管线（`Annotated PDF screenshot`、`PDF annotation {commentNumber}`）。lead 在「PDF AI TOOLS」里点图标未进入标注模式是预期行为；需切换到普通 http/https 网页 tab。
3. **`## User Comment` 的精确空白/换行**：模板由 minified 模板字符串拼接，报告中的 prompt 示例是按字段顺序重排的可读版本；实际字节级空白（如 `## User Comment 1` 后是否多一个换行、`Comment:` 后是否空行）未逐字符核对，复刻时建议以「语义同构」为目标，不必追求字节一致。
4. **截图最大尺寸**：`epc(e){return e?768:1280}` 与 `epu` 里 `eph(..., n?768:1024)` 两条路径并存（`epc` 可能用于其它调用/历史路径）；实际 capture 走 `epu`，默认最大边 1024、compact 768；若需精确复刻建议实机比对截图尺寸。
5. **feature gate/实验开关**：`canUseAnnotationMultiSelect`、`canUseSiteAnnotationApi`、`canUseTweaks`、`canCaptureScreenshot`、`annotationModeEnabled`、`commentModeDisabledReason`、`siteToolsAvailability.annotations` 等由主进程/远端下发；本机是否全部开启未验证。若你的账号/版本未开启多选或 design tweaks，UI 会隐藏对应入口。
6. **版本漂移**：分析基于 `app.asar` 26.1218.102019（Store 包 26.1218.14179.0）。Codex 桌面端更新频繁，内部符号/消息名可能变化；复刻应以本报告的数据契约/交互语义为准，不要硬编码 minified 符号。
7. **`annotationFlow` 命名与默认值**：`BATCH/QUICK`、`saved/direct`、`persistent` 由 module 61361 明确；但 `annotationFlow` 字段在快照里还出现 `"comment"`（`ecF` 里 `annotationFlow:"comment"===t?e.annotationFlow??tE.c.BATCH:tE.c.BATCH`）——这是 `interactionMode` 兼容逻辑，不是第三种 flow；已按 BATCH/QUICK 解读。
8. **`# Browser comments:` 在 Codex 本地线程 vs ChatGPT 后端的路径**：`app-server-host.js`（Codex app-server 路径）与 `webview 509236`（ChatGPT web 前端同构代码）都有同一套模板；本地 Codex 桌面端实际走 app-server-host 路径的概率高（`app-server-host` 负责构造 input/commentAttachments），但未抓包验证。
9. **设计微调是否实时改页面**：代码明确有 live preview（`data-codex-browser-design-group` + `#codex-browser-design-draft-style` + `data-codex-browser-design-original-text`）并在退出/清理时恢复；但「是否在用户未提交前就改真实站点源码」——不会，只改页面 DOM 预览，提交的是 `designChange` 结构，由模型改源码/design tokens（prompt 里明确「Apply each annotation to the source code or design tokens...」）。
10. **隐私/安全**：注释正文、截图（可能含页面敏感内容）、element metadata、`elementPath`/`selector` 会随消息发送给模型；截图是 dataUrl 内联；若复刻到 DSH 需在 UI 明示并沿用发送确认/权限；站点声明式 API 需用户授权（Codex 有 `Let this site...` 弹窗与 `siteAnnotationPermissionAnsweredHostnames`）。
11. **研究产物**：`research/_artifacts/` 含解包副本（约 460 MB 原始 asar + 解包目录），不属于交付代码；如需节省空间可删除 `webview-extracted/` 与两个 `.asar` 副本，仅保留本报告与 `snip-*.txt` 摘录。

## 10. 复现步骤（解包/检索）

```powershell
# 1) 定位安装（本机）
$app = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1218.14179.0_x64__2p2nqsd0c76g0\app'
Get-ChildItem "$app\resources" | Select Name,Length
# 2) 复制 asar（可选）
Copy-Item "$app\resources\app.asar" research/_artifacts/app.asar
Copy-Item "$app\resources\webview.asar" research/_artifacts/webview.asar
# 3) 解包（纯 Node，无依赖；脚本见 research/_artifacts/extract-asar.mjs）
node research/_artifacts/extract-asar.mjs research/_artifacts/app.asar research/_artifacts/app-extracted
node research/_artifacts/extract-asar.mjs research/_artifacts/webview.asar research/_artifacts/webview-extracted
# 4) 关键词检索（示例；bundle 为单行压缩，建议用字节偏移/字符串提取）
#    app: annotation / browser-sidebar / comment / browser-page-preload / mcp-annotation-runtime
#    webview: BrowserAnnotationBatchControls / browserSidebarCommentOverlay / orbit.browserAnnotations / composer.draftAnnotations
```

辅助脚本：`research/_artifacts/snips.mjs`（按正则打印上下文片段）、`grepdir.mjs`（目录递归检索）、`strings.mjs`（提取字符串字面量）、`locate.mjs`（定位字节偏移）。

---

*报告完成：静态证据来自本机安装的 Codex 桌面版 app.asar / webview.asar；未修改 DSH 配置、未修改安装目录、未读取凭据；所有新增文件位于 `research/`。*
