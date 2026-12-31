<div align="center">

<img src="icon.svg" width="72" alt="">

# dsh-pagepin

**在 DSH Desktop 的内置侧边浏览器里，像 Codex 一样标注网页**

[![npm](https://img.shields.io/npm/v/dsh-pagepin?label=npm&color=cb3837)](https://www.npmjs.com/package/dsh-pagepin) [![GitHub release](https://img.shields.io/github/v/release/zxyakusoku/dsh-pagepin?label=release&color=4d6bfe)](https://github.com/zxyakusoku/dsh-pagepin/releases) ![DSH 0.4.1-alpha.1+](https://img.shields.io/badge/DSH-0.4.1--alpha.1%2B-4d6bfe) ![status-alpha](https://img.shields.io/badge/status-alpha-orange) [![MIT](https://img.shields.io/badge/license-MIT-2ea44f)](LICENSE)

[English](README.md) · 中文

</div>

![PagePin 标注模式：紧凑输入条、水滴数字 pin 和悬停选框](research/screenshots/guest-03-editor.png)

<sub>Playwright 在自带演示页上的截图。不是 Chrome 扩展，也不需要额外服务：PagePin 运行在 DSH Desktop 自带的右侧浏览器里。</sub>

## 亮点

- **直接标，不用描述位置**：悬停显示蓝色选框与标签、尺寸、颜色、字体；单击元素、拖拽框选区域，或在文字上拖拽划选文字。
- **聊天框就是缓冲区**：每条批注立即成为聊天框里的一条独立引用。**Enter** 添加并继续标注，**Ctrl/⌘+Enter** 添加并退出标注模式，不在页面里攒批。
- **足够简单**：编辑器只有一行评论输入、左侧操作菜单和右侧圆形发送箭头；目标上只有一个数字 pin。编辑器没有标题栏、目标卡片、说明行或底部按钮排，页面底部只保留一条小工具栏。
- **给 Agent 完整上下文**：选择器、XPath、HTML、角色/名称、位置、计算样式和评论会包进结构化的 Markdown 引用块；输入框里只显示紧凑摘要。
- **快捷键跟着指针走**：指针在网页范围内时，即使键盘焦点还在 DSH 聊天框，**Esc**、**Ctrl/⌘+Shift+.** 以及编辑器里的 **Enter / Ctrl+Enter** 也生效；指针移出网页后不再拦截。
- **原生体验**：使用 DSH 的 `--dsw-alias-*` 主题令牌和 `inputActions.insertQuote()`，批注绑定开始标注的对话，界面与 Prompt 支持中英文。

## 截图

<table>
<tr>
<td width="50%"><img src="research/screenshots/guest-02-hover.png" alt="悬停元素显示选框和标签、尺寸、颜色、字体"><br><sub>悬停：选框 + 元素元数据</sub></td>
<td width="50%"><img src="research/screenshots/guest-10-editor-menu.png" alt="紧凑输入条上方的操作菜单"><br><sub>左侧菜单：添加、发送、选父级、取消</sub></td>
</tr>
<tr>
<td width="50%"><img src="research/screenshots/guest-09-context-menu.png" alt="右击菜单中的询问 Agent 与批注"><br><sub>右击：询问 Agent 或批注</sub></td>
<td width="50%"><img src="research/screenshots/guest-04-text-drag.png" alt="在段落上拖拽划选文字进行批注"><br><sub>在文字上拖拽，划选一段文字</sub></td>
</tr>
</table>

## 快速开始

**在 DSH Desktop 0.4.1-alpha.1 或更新版本中安装 PagePin。它在内置的右侧浏览器里工作，不是 Chrome 扩展。**

1. 打开 **插件**，在 **实验性插件** 下打开 **自定义插件索引**，进入 **发现**，点击 **添加索引源**。
2. 填入索引地址：

   ```text
   https://raw.githubusercontent.com/zxyakusoku/dsh-pagepin/main/market/index.json
   ```

3. 选择 **PagePin 网页标注**，点击 **安装**；确认来源是 GitHub 仓库 `zxyakusoku/dsh-pagepin`。
4. 打开右侧栏的浏览器（`Ctrl+T`），访问任意 HTTP(S) 网页，然后右击页面选择 **批注** 或 **询问 Agent**（也可以把指针放在网页上按 `Ctrl/⌘+Shift+.`）。

### 其他安装方式

- **npm**：在同一个插件安装入口填 `dsh-pagepin@0.1.1`。包已发布为 [`dsh-pagepin`](https://www.npmjs.com/package/dsh-pagepin)；如果 DSH 暂时解析不到不带版本号的包名，固定版本号即可。
- **GitHub 标签**：在 **插件 → 添加插件 → 安装第三方插件** 中填 `github:zxyakusoku/dsh-pagepin#v0.1.1`。
- **Release 附件**：从 [v0.1.1 Release](https://github.com/zxyakusoku/dsh-pagepin/releases/tag/v0.1.1) 下载 `dsh-pagepin-0.1.1.tgz`，作为本地 tarball 安装。
- **本地源码**：`git clone` 后执行 `npm install`、`npm run build`，再把仓库根目录添加为本地插件目录。

包内没有安装脚本，也没有运行时依赖；构建产物 `client.js` 已提交。

## 使用

### 进入标注模式

- **右击**网页，选择 **批注**（打开该元素的评论输入条）或 **询问 Agent**（打开该元素的问题输入条）。按住 **Shift** 再右击使用浏览器原生菜单。
- 指针在网页范围内时按 **Ctrl/⌘+Shift+.**。
- 页面右下角没有浮动入口按钮。

### 选择目标

- **元素**：单击。悬停显示选框和一张小元数据卡，包含标签、尺寸、颜色、字体。
- **区域**：从非文字区域拖拽。
- **文字**：在文字上拖拽划选。

标注模式下页面会拦截普通点击；按住 **Space** 可以临时滚动或操作页面，松开后继续标注。

### 写批注并添加

编辑器是一条紧凑输入条：左侧操作图标、中间单行评论输入框、右侧圆形发送箭头。

| 操作 | 行为 |
| --- | --- |
| **Enter** / **添加** | 把当前批注作为独立引用加入聊天框，留在标注模式继续标下一条。 |
| **Ctrl/⌘+Enter** / **发送** / 圆形箭头 | 把当前批注作为独立引用加入聊天框，并退出标注模式。 |
| **Shift+Enter** | 在评论框内换行。 |
| **Esc** | 菜单打开时先关闭菜单；否则退出标注模式。有未保存的评论文字时先确认。 |
| **选父级** | 把元素批注的目标切到父元素，保留已输入的文字。 |

左侧菜单还会显示当前目标（元素 / 框选区域 / 文字）。每条批注都是聊天框里独立的一条引用；要修改或删除，点引用左侧的 × 删掉后重新标注即可。它不会自动把消息发给 Agent：检查或编辑草稿后，按普通消息发送。

### 发给 Agent 的内容

输入框里只显示一条紧凑摘要，例如：

```text
❝ 网页标注 把主按钮改成品牌橙色，文案换成「立即体验」
```

完整的结构化 Prompt 保存在引用内部，发送消息时序列化为 Markdown 引用块。内容包括页面 URL 与标题、视口、选择器、XPath、元素 HTML、角色/名称、视口与页面坐标、计算样式，以及你的评论。区域和文字批注还包含区域矩形、附近文字、选中文字和所在元素的选择器。

- 页面 URL 中的凭据会被移除；`token`、`secret`、`password`、`auth`、`code`、`key`、`session` 等查询参数会脱敏。
- 页面文字和评论按纯文本插入，不会作为 HTML 执行。但网页内容本身仍可能包含提示注入：发送前请检查草稿。

## 工作方式

```text
DSH Desktop
  └ dsh-pagepin 组合包
      ├ Host + Client（src/client.js）
      │   ├ 找到可见的侧边栏 <webview>
      │   ├ 注入页面运行时（src/runtime.js + guestCss.js）
      │   ├ 轮询状态；指针在页面内时转发快捷键
      │   └ 用 inputActions.insertQuote(fullPrompt, summary) 写入引用
      └ 页面运行时（Shadow DOM）
          ├ 悬停选框、元数据卡、数字 pin
          ├ 单击元素 / 框选区域 / 划选文字
          └ 紧凑编辑器、操作菜单、工具栏和确认弹窗
```

- 页面运行时运行在网页主世界，但只操作自己的 Shadow DOM 浮层，不向页面暴露宿主 API。
- 宿主只通过 `webview.executeJavaScript` 与页面通信，只接受本插件的运行时 key 与 owner；安装新运行时前会释放旧实例。
- 批注绑定开始标注时的对话。中途切换对话会提示，并拒绝写入错误草稿；切回原对话后可继续。
- 输入框未就绪时，工具栏显示等待状态并自动重试；写入失败时显示错误，并可点 **取消** 把文字恢复回编辑器。
- 只支持单个可见的 `<webview>`；只处理 HTTP(S) 页面。`about:blank`、浏览器开始页、`chrome://` 和 DSH 的 PDF 预览不在范围内。

## 已测版本

| PagePin | DSH Desktop | 验证范围 |
| --- | --- | --- |
| **0.1.1** | **0.4.1-alpha.1** | 5 个格式化/校验单测；6 个宿主侧运行时测试（引用投递、会话隔离、写入失败重试、优先 `insertQuote`、指针快捷键转发）；13 组 Playwright 页面运行时 E2E；真实 Desktop 冒烟验证右击入口与编辑器；引用写入由宿主运行时测试与 DSH `InputActions.insertQuote` 源码核对（未截取真实 DSH 引用态截图） |

- 0.1.1 相对 0.1.0 只更新了 README 与 npm 元数据，插件代码和测试未变。
- 目前只在 DSH 0.4.1-alpha.1 上测试过。插件依赖侧边栏 `<webview>` 与 composer `inputActions` 内部接口，DSH 升级后需要回归。
- 真实 DSH 截图含作者本机工作区与对话列表，未随仓库发布；README 中的截图由 Playwright 测试套件生成。
- 深色主题已在独立页面用 DSH 深色令牌验证（`research/screenshots/guest-08-dark.png`）；真实 DSH 深色主题截图仍待补。

## 已知限制

- **没有截图与图片附件**：批注只携带结构化 DOM 上下文。DSH 的 `<webview>` 没有向插件暴露 `capturePage`。
- **没有实时改样式**：不修改页面 DOM 和样式，也没有 Adjust 式预览。
- **没有多选追加**：一条批注一个目标。**询问 Agent** 仍会打开输入条，不是无评论直发。
- **没有 DSH 全局快捷键或浏览器工具栏按钮**：入口是网页右击菜单和页面内 `Ctrl/⌘+Shift+.`。
- **不支持分栏多浏览器**：只标注单个可见的侧边栏浏览器。PDF 预览、Artifact、跨域 iframe 内容、页面自身 Shadow DOM 内的元素不在支持范围。
- **编辑器里的未保存文字不持久化**：导航或刷新会丢失尚未加入聊天框的文字；已进入聊天框的引用随聊天框草稿保留。
- **不拦截 `beforeunload`**：导航、刷新和地址栏跳转不会被拦截。
- **分发方式**：通过 GitHub Release、DSH 自定义插件索引与 npm（`dsh-pagepin`）分发。社区目录条目已准备好，但仓库创建未满 1 天，暂时不能提交。

## 仓库结构

| 路径 | 内容 |
| --- | --- |
| `package.json`、`cordis.patch.yml`、`index.js` | DSH 组合包清单、插入 `dsh-pagepin` 行的 patch、Host 空壳 |
| `client.js` | 构建后的客户端 bundle（esbuild IIFE），已提交，安装时无需构建 |
| `src/` | `client.js`（宿主侧）、`runtime.js`（页面运行时）、`guestCss.js`、`format.js`、`messages.js` |
| `locale/`、`icon.svg` | 插件中英文标题/描述与图标 |
| `market/` | DSH 自定义插件索引（`index.json`，format 1）、索引图标、社区目录条目草稿 |
| `tests/` | 单测、宿主侧运行时测试、Playwright E2E 与 fixture 页面 |
| `scripts/` | 构建、本地预览、fixture 抽取与市场索引校验 |
| `demo/` | 单文件演示落地页「页间 Yejian」及预览图 |
| `docs/` | [开发说明](docs/DEVELOPMENT.md) 与 [发布说明](docs/PUBLISHING.md)（中文） |
| `research/` | Codex 桌面版标注调研报告与公开测试截图 |
| `.github/workflows/ci.yml` | 构建产物一致性、测试、市场索引检查与包内容检查 |

## 开发

```bash
npm install
npm run build          # 重新生成 client.js
npm test               # 单测 + 宿主测试，然后 Playwright E2E
npm run preview        # 本地预览 demo：http://127.0.0.1:8791/index.html
npm run validate:market
```

E2E 会自动查找 Edge 或 Chrome；也可以用 `PAGE_PIN_BROWSER` 指定浏览器可执行文件。要在 DSH 里试用本地源码改动，重新构建后在插件页重新启用组合包（或调用 `plugin_manager set_plugin`，目标 `include:dsh-pagepin`）。

发布流程、索引校验、版本更新与社区目录提交步骤见 [docs/PUBLISHING.md](docs/PUBLISHING.md)。

## 文档

- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)：项目背景、仓库结构、验证记录与 Codex 调研摘要。
- [docs/PUBLISHING.md](docs/PUBLISHING.md)：发布与分发、自定义索引更新、npm 和社区目录步骤。
- [research/codex-desktop-annotation.md](research/codex-desktop-annotation.md)：Codex 桌面版侧边浏览器标注的证据优先调研报告。
- [demo/README.md](demo/README.md)：演示页与适合标注的测试目标。

## 许可证

MIT，见 [LICENSE](LICENSE)。