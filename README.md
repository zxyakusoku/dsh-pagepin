# PagePin · DSH 侧边浏览器标注

在 DSH Desktop 内置的右侧浏览器里，复刻 Codex 桌面版的「标注模式」：进入标注模式后，悬停元素会出现蓝色选框与元素元数据；单击元素、拖拽框选区域或划选文字，写下批注；每条批注点「添加 / 发送」后立即成为聊天输入框里的一条**引用**——聊天框就是缓冲区，不在页面里攒批。确认后再把消息发给 Agent。

> 这是 DSH 的客户端插件（bundle），不是 Chrome 扩展。它复用 DSH 自带右侧浏览器的 Electron `<webview>`，不替换浏览器本身。

## 安装

需要 **DSH Desktop 0.4.1-alpha.1 或更新版本**（当前仅在 0.4.1-alpha.1 实测）。插件运行时零依赖，构建产物已提交，安装时不需要构建脚本。

### 方式一：DSH 自定义插件索引（推荐）

1. 打开 DSH 的「插件」页，在「实验性插件」下打开 **自定义插件索引**。
2. 进入「发现」，点击 **添加索引源**，填入：

   ```text
   https://raw.githubusercontent.com/zxyakusoku/dsh-pagepin/main/market/index.json
   ```

3. 在列表中找到 **PagePin 网页标注**，点击 **安装**；确认来源是 GitHub 仓库 `zxyakusoku/dsh-pagepin` 后完成安装。
4. 安装后按 DSH 提示重新加载/重启，打开右侧栏浏览器即可使用。

### 方式二：从 GitHub 安装

在 DSH 插件管理器的安装入口填入固定到 Release 的地址：

```text
github:zxyakusoku/dsh-pagepin#v0.1.0
```

也可以下载 [v0.1.0 Release](https://github.com/zxyakusoku/dsh-pagepin/releases/tag/v0.1.0) 里的 `dsh-pagepin-0.1.0.tgz`，在插件管理器中选择本地 tarball 安装。

### 方式三：本地目录开发安装

```powershell
git clone https://github.com/zxyakusoku/dsh-pagepin.git
cd dsh-pagepin
npm install
npm run build
```

然后在 DSH 插件管理器里添加本地目录（当前仓库根目录）。修改源码后重新执行 `npm run build` 并重新启用插件。

> 首次安装后如果右侧浏览器里没有出现右击菜单，请确认 DSH 已经重新加载插件，并刷新内置浏览器页面。

## 快速开始

1. 在 DSH Desktop 里打开右侧栏的「浏览器」（快捷键 `Ctrl+T`，或右侧栏「开始」里的「浏览器」卡片），打开一个 HTTP(S) 网页。
2. 在网页上**右击**，在弹出菜单里选「批注」或「询问 Agent」；或按页面内 `Ctrl/⌘+Shift+.`。PagePin 没有右下角浮动入口按钮，也不在浏览器工具栏放按钮。
3. 进入标注模式：
   - **单击元素**：添加元素批注；悬停时显示 `tag · 尺寸`、颜色、字体。
   - **拖拽**：从非文字区域拖拽框选区域；从文字上拖拽则划选文字。
   - **按住空格**：临时暂停标注，正常点击/输入页面；松开空格继续。
   - **Esc**：退出标注模式；编辑器里有未保存文字时先弹确认。已加入聊天框的引用不受影响。
   - **右击菜单**：「询问 Agent」进入标注模式并针对右击元素提问；「批注」进入标注模式并打开该元素的批注框；按住 Shift 再右击可使用浏览器原生菜单。
4. 在紧凑输入条里写批注（默认只有：左侧操作图标、中间「添加评论…」输入框、右侧圆形发送箭头）：
   - **Enter / 菜单「添加」**：把**这一条**批注作为引用加入聊天输入框，留在标注模式继续标下一条；
   - **Ctrl/⌘ + Enter / 菜单「发送」/ 圆形箭头**：把**这一条**批注作为引用加入聊天输入框，并退出标注模式；
   - **Shift + Enter**：在输入条内换行；
   - **左侧操作菜单**：查看当前目标（元素/区域/文字）、「添加 Enter」「发送 Ctrl/⌘+Enter」「选父级」「取消 Esc」；默认界面不显示标题、目标卡片、说明行或底部按钮排；
   - 每条批注都是独立的一条引用，不会在页面里攒成一批再发。
5. 输入框里会立即出现一条紧凑引用（如 `网页标注 把主按钮改成品牌橙色…`），悬停可看页面标题、批注数和摘要全文；需要时点引用左侧的 × 可单独删除。每条引用内部携带完整结构化 Prompt；发送消息时，这些引用会作为 Markdown 引用块交给模型，模型仍能拿到全部选择器/HTML/样式上下文。它不会自动把消息发给 Agent，你可以继续编辑或直接发送。
6. 点「发送」后回到普通浏览；点「添加」则继续留在标注模式。页面刷新/跳转只会影响编辑器里尚未加入聊天框的文字；已经进入聊天框的引用由聊天框保留。

## 交互细节

- 浮动工具栏可拖动左侧握把移动，避免挡住页面内容。
- 页面内快捷键：`Ctrl/⌘ + Shift + .` 进入/退出标注模式。**指针在网页范围内时快捷键就生效**：即使键盘焦点还在 DSH 聊天框/其他位置，宿主也会把 `Esc`、`Ctrl/⌘+Shift+.` 以及编辑器打开时的 `Enter` / `Ctrl/⌘+Enter` 转发给页面运行时（鼠标移出网页后不再拦截）。不是 DSH 全局快捷键。
- 右击菜单：`询问 Agent` / `批注`；`Shift + 右击` 使用浏览器原生菜单。
- 编辑器快捷键：`Enter` 添加并继续、`Ctrl/⌘+Enter` 发送并退出、`Shift+Enter` 换行；`Esc` 退出标注模式（有未保存草稿时先确认）；左侧操作菜单的「取消」只关闭编辑器（未保存时同样先确认）。
- **聊天框即缓冲区**：每次「添加 / 发送」只提交当前这一条批注，立即成为聊天框里的一条独立引用；多条批注就是多条引用，不在页面侧保留 pending 列表或数字 marker。要修改/删除某条批注，在聊天框里点引用左侧 × 删除后重新标注即可。
- 「选父级」：新建元素批注时，在左侧操作菜单里可把目标从当前元素切换到父元素，保留已输入的文字。
- 退出确认：编辑器里有未保存文字时，Esc / 退出会先确认；已经加入聊天框的引用不受影响。
- 写入失败：如果输入框暂时无法写入，工具栏会显示「无法写入当前草稿，请稍后重试或取消发送」，并自动重试；点「取消发送」会把这条批注恢复回编辑器，不丢内容。
- 标注模式下可直接滚轮滚动页面；页面内的弹窗/代码块等内部滚动区域，按住空格后即可正常滚动/交互。
- 会话隔离：批注归属于开始标注时的对话。如果中途切换对话，工具栏会提示「当前对话已切换」，等切回原对话后再完成写入；不会写进错误的会话。
- 输入框不可用时会显示「等待输入框可用…」，并自动重试；也可以点「取消发送」回到编辑状态。
- 主题：浮层使用 DSH 的 `--dsw-alias-*` 主题令牌（`bg-layer-1`、`label-primary`、`border-l2` 等），随 DSH 明暗主题变化；标注高亮使用 DSH 的蓝色强调色。

## 与 Codex 桌面版的对照

调研报告见 [research/codex-desktop-annotation.md](research/codex-desktop-annotation.md)（基于本机 Codex 26.1218.14179.0 的 `app.asar` / `webview.asar` 解包与 CUA 观察）。

| Codex 桌面版 | PagePin（本插件） | 状态 |
| --- | --- | --- |
| 浏览器工具栏「Annotate / Ask ChatGPT」按钮，`Ctrl/Cmd+Shift+.` | 右击菜单「询问 Agent / 批注」+ 页面内 `Ctrl/⌘+Shift+.`（无右下角浮动按钮） | 已实现（入口位置不同，未接浏览器工具栏与 DSH 全局快捷键） |
| 悬停蓝色选框 + tag/尺寸/颜色/字体 metadata | 蓝色 hover 框 + 元数据卡 | 已实现 |
| 浮动注释卡片：输入框 + 添加/发送菜单 | 紧凑输入条：左侧操作菜单（添加 Enter / 发送 Ctrl+Enter / 选父级 / 取消）、中间「添加评论…」、右侧圆形发送箭头 | 已实现（更简） |
| 单击元素 / 拖拽区域 / 划选文字 | 同三种 anchor；单击、拖拽自动区分 | 已实现 |
| 数字标记点、草稿标记、编辑、删除 | 不在页面保留 marker / pending 列表；每条批注立即成为聊天框里的一条独立引用，可在聊天框里点 × 删除；要改就删掉重标 | 不同实现（聊天框即缓冲区） |
| 浮动工具栏：标注计数、发送、隐藏标记、移动、退出 | 底部浮动工具栏保留状态、提示、取消发送、退出、拖动；不再有计数/批量发送/隐藏标记 | 部分实现（有意简化） |
| 按住 Space 暂停标注、恢复网页交互 | 同 | 已实现 |
| 退出时丢弃确认 | 编辑器有未保存文字时确认；已进入聊天框的引用不受影响 | 已实现 |
| 批注进入 composer 草稿；直接提交/批量 | 每条批注立即作为独立引用进入聊天框：添加=继续标注，发送=退出标注模式；不攒批；不自动发给模型 | 已实现（引用块，不是附件卡片） |
| 元素/区域/文本的截图，作为 labeled image 进模型 | 暂不截图 | **未实现** |
| Adjust / design editor：实时预览 CSS/文本改动 | 不修改页面 DOM/样式 | **未实现** |
| Alt/Shift 多选追加、右键 Quick annotate | 右击菜单已实现「询问 Agent / 批注」（均进入编辑框）；未实现多选追加与 quick direct 无评论直发 | 部分实现 |
| 站点声明式标注 API、PDF/Artifact 标注、扩展管理 | 不涉及 | **未实现** |

### 为什么没有截图

DSH 的 `<webview>` 没有向插件暴露 `webContents.capturePage`，内置浏览器也没有截图/标注 API 插槽；在页面内用第三方 DOM 截图库既不可靠，也会引入较大依赖。因此 v1 传递的是**结构化 DOM 上下文**：唯一选择器、XPath、元素 HTML、文本、角色/名称、视口与页面坐标、计算样式（color / background-color / font / border-radius 等），以及区域文字或选中文本。对“改样式/改文案/调布局”的 Agent 来说，这些通常比截图更直接；需要视觉证据时，可另行截图补充。若后续 DSH 暴露浏览器截图或标注扩展点，这里可以无缝补上。

## 发送给 Agent 的内容

每条批注点击「添加 / 发送」后，输入框里会立即出现一条带引号图标的引用，而不是一整段 Prompt；标多条就是多条独立引用。例如：

```text
❝ 网页标注 把主按钮改成品牌橙色，文案换成「立即体验」
```

悬停在这条引用上会显示：

```text
页间 Yejian · 让团队的每一次讨论，都落在同一页上
1 条批注 · 127.0.0.1:8791/index.html
把主按钮改成品牌橙色，文案换成「立即体验」
```

每条引用内部携带自己的完整 Prompt，随消息发送给模型时以 Markdown 引用块呈现（每行前加 `> `）。也就是说：**聊天框里是一条条引用，Agent 拿到的是完整结构化上下文**。下面的完整 Prompt 是单条引用的内容（不会自动发送，需你确认后发送）：

```markdown
【网页标注】
请根据以下网页标注修改前端代码；如果某条标注是在提问，请先回答问题，再给出修改建议。完成后请说明改了哪些文件，以及如何验证。

页面：页间 Yejian — 让团队的讨论，都落在同一页上
URL：http://127.0.0.1:8791/index.html
视口：872×760
标注数：1

### 标注 1 · 元素 · button「免费开始使用」
- 选择器：`#cta`
- XPath：`/html[1]/body[1]/main[1]/section[1]/div[1]/div[2]/button[1]`
- 元素文本：`免费开始使用`
- 角色=button；名称=免费开始使用
- 元素 HTML：`<button id="cta" class="primary">免费开始使用</button>`
- 位置：视口 x=390, y=...；页面坐标 x=..., y=...；尺寸 168×48
- 计算样式：color: rgb(255, 255, 255)；background-color: rgb(228, 87, 46)；font: 15px 600 ...
- 修改意见：
  把主按钮改成品牌橙色，文案换成「立即体验」
```

- 元素：选择器、XPath、标签、角色、名称、文本、HTML、位置、尺寸、计算样式。
- 区域：区域矩形、附近文字、中心元素选择器。
- 文字：选中文字、所在元素选择器、上下文。
- 页面 URL 会去掉凭据，并对 token/secret/password/auth/code/key/session 等查询参数做脱敏。
- 页面文本和批注内容都按纯文本插入，不会作为 HTML 执行；草稿由你确认后才会发给 Agent。注意网页内容本身可能包含提示注入，发送前请检查草稿。

## 开发

仓库根目录就是插件包。更完整的项目总览、调研背景与验证记录见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。

```powershell
npm install
npm run build        # 重新生成 client.js
npm run test:unit    # 格式化/校验单测
npm run test:host    # 宿主侧运行时单测
npm run test:guest   # Playwright + Chrome/Edge 页面运行时 E2E
npm test             # 全部测试
npm run preview      # 本地预览 demo，http://127.0.0.1:8791/index.html
```

- E2E 默认自动查找本机 Edge/Chrome；也可以设置 `PAGE_PIN_BROWSER` 指向浏览器可执行文件。
- 修改源码后需要让 DSH 重新组合该插件：在插件管理器里重新启用，或调用 `plugin_manager set_plugin { target: "include:dsh-pagepin", enabled: true }`。
- 目录：

```text
.
├── package.json          # dsh.bundle + dsh.client 声明，同时承载开发脚本
├── cordis.patch.yml      # 插入 dsh-pagepin 行
├── index.js              # Host 空壳；能力全在 Client
├── client.js             # 构建产物（esbuild IIFE，已提交）
├── src/
│   ├── client.js         # 宿主侧：注入 webview、轮询、写入草稿
│   ├── runtime.js        # 页面内运行时（自包含，executeJavaScript 注入）
│   ├── guestCss.js       # Shadow DOM 样式，使用 DSH 主题令牌
│   ├── format.js         # 校验 payload 并生成 Markdown prompt
│   └── messages.js       # 中英文浮层文案
├── locale/               # 插件标题/描述（zh、en）
├── icon.svg
├── market/index.json     # DSH 自定义插件索引（format 1）
├── docs/                 # 开发与调研说明
├── demo/                 # 演示落地页「页间 Yejian」
├── research/             # Codex 桌面版调研与截图
├── scripts/              # 构建与本地预览脚本
└── tests/                # 单测、宿主测试、Playwright E2E
```

- 依赖：运行时零依赖；构建需要 `esbuild`，测试需要 `playwright-core`（见 `package.json`）。

## 安全与边界

- 页面运行时运行在网页主世界，但只操作自己的 Shadow DOM 浮层；不向页面暴露宿主 API，不读取 DSH 的凭据或会话存储。
- 宿主侧只通过可见的 `webview.executeJavaScript` 与页面通信；只接受本插件的运行时 key 与 owner；安装新运行时前会释放旧实例。
- 只向**当前活动会话**的输入框草稿插入一条引用；优先使用 DSH 的 `inputActions.insertQuote(text, summary)`，旧版本回退到 `captureInsertion` + `insertText`。不会自动发送，不会写入其他会话。
- 仅支持 DSH Desktop 的 Electron `<webview>` 浏览器（Web 端的 iframe 无法跨域注入）；只对可见的唯一一个 webview 生效，分栏同时显示多个浏览器时不注入。
- 只在 HTTP(S) 页面注入；`about:blank`、浏览器开始页、`chrome://` 等不处理。PDF 预览走 DSH 的 Document Preview，不在本插件范围。
- 不修改页面 DOM/样式；不捕获页面截图；已加入聊天框的引用由聊天框草稿保留；页面内未加入聊天框的编辑中文字在刷新/跳转/关闭标签后丢失。
- 跨域 iframe 内的元素无法选取；页面自身 Shadow DOM 内元素的定位受选择器能力限制。
- 单条批注正文最多 2000 字；每次「添加 / 发送」只提交当前一条批注；payload 在宿主侧再次校验，异常时不会写入草稿。

## 验证

- `npm run test:unit`：5 个格式化/校验用例通过（中文元素、区域/文字、反引号转义、英文、异常输入）。
- `npm run test:host`：6 个宿主侧运行时用例通过（单条批注 pending → 引用写入 → ack；跨会话不误写、切回后可写；写入失败反馈与重试；`insertQuote` 优先路径与紧凑摘要；摘要生成；指针在页面内时由宿主转发 Esc / Ctrl+Shift+. / 编辑器 Enter）。
- `npm run test:guest`：Playwright + Edge 无头实测页面运行时：右击菜单进入、hover 元数据、元素批注、Enter 添加（留在标注模式）、Ctrl+Enter 发送（退出标注模式）、圆形箭头发送、区域拖拽、文字划选、Esc 退出、Space 暂停后页面可点击、滚轮滚动、会话切换阻断、640px 窄屏警告可见、未保存草稿确认、取消发送恢复编辑器、紧凑编辑器菜单、指针状态与转发按键 API、页面快捷键、销毁清理，共 13 组断言通过。
- 真实 DSH Desktop 0.4.1-alpha.1：插件安装为 `active`；旧的 `dsh-browser-annotation` 已停用（仍保留，可随时重新启用），避免重复浮层；内置浏览器加载演示页后可通过右击菜单/页面快捷键进入标注模式；点选「免费开始使用」打开编辑器；发送后结构化 Prompt 以引用形式进入当前对话草稿（真实 DSH 截图含本机工作区/会话内容，仅保留在本地，未随仓库发布；公开截图见 `research/screenshots/guest-*.png`）。CUA 的 `typeText` 在中文输入法下只写入了 `11`，因此真实环境截图中的批注正文是测试占位；中文正文、区域、文字、编辑、确认等路径在 Playwright 用例中覆盖。
- 引用形式：DSH 的 `InputActions` 暴露 `insertQuote(text, summary)`，`QuoteNode`/`QuotePreview` 负责输入框与已发送消息的紧凑引用展示，`serializeDraftPrompt` 在发送时把完整 `text` 序列化成 Markdown 引用块；host 单测验证了优先调用 `insertQuote` 及摘要字段。本轮因桌面处于使用中，未额外截取真实 DSH 的引用态截图。
- 主题：首次实测发现 DSH 的 `--dsw-alias-bg-overlay` 是遮罩色而非浮层底色，已改用 `bg-layer-1` 并重新在真实 DSH 中确认编辑器为白底蓝主色；标注蓝取 DSH 的蓝色别名。深色主题在独立页面用 DSH 深色令牌验证了渲染（`research/screenshots/guest-08-dark.png`）；真实 DSH 深色主题未实机截图。
- 未验证：真实 DSH 深色主题实机截图、多显示器/缩放、页面导航后重新注入的边界、旧插件同时启用时的长期共存。
- 发布验证：GitHub 仓库直装与自定义插件索引安装路径见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)；npm 发布尚未完成（当前环境没有 npm 登录凭据）。

## 已知限制

- 入口是右击菜单 + 页面内 `Ctrl/⌘+Shift+.`，不是浏览器工具栏按钮，也没有右下角浮动按钮；不支持 DSH 全局快捷键。
- 无截图、无实时改样式（Adjust）、无多选追加；右击菜单已有「询问 Agent / 批注」，但「询问 Agent」仍会打开编辑框（不是 Codex 的 quick direct 无评论直发）。
- 聊天框里的引用随草稿保存；页面内尚未加入聊天框的编辑中文字不持久化，导航/刷新会丢失。
- 只支持单可见 webview；不支持分栏多浏览器同时标注。
- 浏览器后退/刷新/地址栏跳转仍会丢失页面内未加入聊天框的编辑中文字；已进入聊天框的引用由聊天框保留。没有 beforeunload 拦截（Electron 内嵌 webview 的原生弹窗行为不一致，v1 选择不拦截）。
- 语言取自 DSH 当前 locale（回退 `navigator.language`）；如 DSH 语言切换未生效，重开页面即可。
- 依赖 DSH 内部 webview 的 DOM 属性 `data-sidebar-browser-frame="webview"` 与 composer 的 `inputActions`；DSH 大版本升级后需要回归（当前验证版本 0.4.1-alpha.1）。
- 当前通过 GitHub Release 与自定义插件索引分发，尚未发布到 npm；发布信息见 [market/index.json](market/index.json)。

## 独立 UI/UX 评审与修复

已按 DSH 插件验证要求，由独立 UI/UX 评审员基于源码、运行截图与 Codex 调研报告做只读评审。已落地修复：

- 未保存草稿确认、窄面板警告不消失、写入失败重试与「取消发送」恢复编辑器、移除右下角浮动入口（改为右击菜单 + 页面内 `Ctrl/⌘+Shift+.`）、滚轮滚动、焦点/主题/locale 等已改进。
- 按用户反馈改为「聊天框即缓冲区」：每条批注立即作为独立引用进入聊天框，不再在页面内攒批；加入右击菜单与 `Enter` 添加 / `Ctrl/⌘+Enter` 发送 / `Esc` 退出；移除了页面 marker / pending 列表。
- 聊天框引用使用 DSH 原生 `insertQuote`：输入框只显示紧凑摘要，悬停可看页面/批注数/摘要；发送时完整结构化 Prompt 作为 Markdown 引用块进入消息。
- 编辑器简化为 Codex 式紧凑输入条（默认只保留操作图标 + 单行输入 + 圆形发送箭头），快捷键/选父级/取消收进左侧菜单；目标只保留 Codex 式水滴数字 pin，去掉跟随鼠标的评论气泡指针，指针改为十字/文本光标；新增指针在页面范围内时的宿主快捷键转发，修复鼠标移出再移回、未点击时 Esc 失效的问题。
- 页面内未加入聊天框的编辑中文字在导航/刷新时仍会丢失（v1 不拦截 beforeunload）。

## 调研来源

- [Codex 桌面版侧边浏览器标注实现调研](research/codex-desktop-annotation.md)（569 行，含代码字节偏移、prompt 模板、数据契约与验收清单）
- 调研截图：[research/screenshots](research/screenshots)
- 演示页：[demo/index.html](demo/index.html)（虚构 SaaS「页间 Yejian」，含若干适合标注的文案/布局/对比度问题）

## License

MIT