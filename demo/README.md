# 页间 Yejian · PagePin 演示落地页

> 单文件、零外部依赖的中文 SaaS 落地页，用于试用与端到端测试网页标注。
> 品牌「页间 Yejian」、客户名、评价、数据、认证与 ICP 备案号均为演示虚构内容。

## 交付文件

| 文件 | 说明 |
| --- | --- |
| `demo/index.html` | 页面本体（2226 行，约 144 KB）：内联 CSS + 内联 JS + 内联 SVG sprite + data-URI favicon |
| `demo/README.md` | 本说明（页面结构、交互、故意保留的标注点、验证记录） |
| `demo/preview-desktop.png` | 桌面端整页预览（1440 × 7338，非页面运行依赖，可删） |
| `demo/preview-mobile.png` | 移动端整页预览（390 × 10058，非页面运行依赖，可删） |

## 如何打开预览

- 直接双击 `demo/index.html`，或访问 `file:///D:/dsh-workplace/page-pin/demo/index.html`。
- 也可在项目根目录启动任意静态服务器，例如 `npx serve demo` 或 `python -m http.server -d demo 8080`。
- 页面不请求任何外部字体、图片、脚本或接口，断网也能完整运行；所有图形均为内联 SVG、CSS 渐变或纯 CSS 绘制。
- 建议在 Edge / Chrome 桌面端 1440 × 900 浏览；移动端 390 × 844 与 360 宽已验证。

## 页面结构（自上而下）

1. **顶部导航** `header#site-header`：固定定位、滚动后毛玻璃；当前区块高亮；移动端折叠菜单 `#nav-panel`。
2. **Hero** `section#top`：公告条、主标题、副标题、主 CTA / 次 CTA、信任说明、产品工作台 mock（HTML/CSS 绘制，含侧边栏、检查清单、AI 摘要、协作侧栏、协作光标）、两个浮动状态卡。
3. **Logo 墙 + 数据条** `.logos`：6 个虚构客户 wordmark；4 个统计数字（进入视口时滚动计数）。
4. **特性卡片** `section#features`：知识库 / 项目协作 / AI 问答 三张卡片，每张含独立 CSS 插画。
5. **工作方式（深色区）** `section#workflow`：知识沉淀 / 项目推进 / AI 问答 / 团队协作四个标签页，各带文案、要点清单与独立 mock。
6. **价格** `section#pricing`：月付 / 年付切换；个人版 / 团队版（深色推荐卡）/ 企业版。
7. **客户评价** `section#customers`：一张深色主评价 + 两张带数据指标的评价卡。
8. **FAQ** `section#faq`：6 项单开手风琴，默认展开第 1 项。
9. **结尾 CTA** `.cta`：深色圆角面板 + 主/次按钮。
10. **页脚** `footer.footer`：品牌、三列链接、认证徽标、版权与备案信息；页面底部为全局 Toast `#toast`。

## 交互一览

| 交互 | 位置 | 行为 |
| --- | --- | --- |
| 标签页切换 | `#workflow` 的 `[role=tab]` | 点击或键盘 `←` `→` `Home` `End`；同步 `aria-selected`、`tabindex` 与面板 `hidden` |
| FAQ 折叠 | `#faq` 的 `.faq-q` | 单开手风琴；同步 `aria-expanded`、`aria-hidden`、`inert`；支持再次点击收起 |
| 月付 / 年付 | `#pricing` 的 `.billing__opt` | 团队版 `¥49` ↔ `¥39`，提示文案同步，金额有轻微 bump 动画 |
| 模拟按钮 Toast | 所有 `[data-toast]`（29 个，其中 24 个默认可见） | 底部弹出提示，2.8 秒后自动隐藏；`href="#"` 链接会阻止默认跳转 |
| 移动端菜单 | `≤940px` 的 `.menu-toggle` | 打开/关闭；`Esc`、点击外部或点击链接后关闭；`Esc` 后焦点回到按钮 |
| 数字滚动 | `.stats [data-count]` | 首次进入视口从 0 滚动到目标值；reduced-motion 下直接显示终值 |
| 滚动显现 | `.reveal` | IntersectionObserver 触发；无 JS / 无 IO / reduced-motion 时全部直接可见 |
| 导航滚动高亮 | `.nav__links a` | 按视口中线所在区块高亮；回到顶部或进入 CTA/页脚时清空 |
| 指针光晕 | `.hero__stage` | 仅精确指针设备；reduced-motion 下关闭 |

## 故意留下的可标注点（不是 bug，供标注 / 改进练习）

1. **Hero 次按钮文案偏弱**：`了解更多`（`a.btn--ghost`），可改为更具体的「观看 2 分钟演示」等。
2. **价格卡 CTA 文案与对齐**：个人版按钮写「点击这里」（文案弱），且比团队版 / 企业版按钮低 12px（`.plan--free .plan-cta{margin-top:30px}`，其余为 18px）；三张卡片高度一致、仅按钮错位。
3. **低对比度文本**：Hero 信任说明 `.hero__note`、价格备注 `.pricing__note`、页脚底部 `.footer__bottom` 使用 `--faint:#A0978A`，在 `--paper:#F6F2EA` 上对比度约 2.6:1，低于 WCAG AA。
4. **空泛文案**：特性卡 02「通过赋能团队高效协同，打造一站式项目闭环，助力业务价值最大化。」可替换为具体场景描述。
5. **冗长 FAQ**：第 5 条「可以开发票吗？」答案是一句很长的流水句，可拆成步骤 / 要点。
6. **评价文案可精简**：第 2 条客户评价较口语且重复（「以前…用了页间之后…」），可收紧。

其余细节（圆角、动效、配色、阴影、文案节奏、空状态等）均为有意打磨，不属于待修复项。

## 验证记录

使用本机 Edge（Chromium，headless）+ Playwright 打开 `file:///D:/dsh-workplace/page-pin/demo/index.html` 实测：

- **零外部请求**：仅 1 个 `file://` 文档请求；页面内 `http(s)://` 仅出现在 SVG 命名空间声明中，无网络请求。
- **零错误**：无 console error、无 pageerror；`<style>` 1 个、`<script>` 1 个且无 `src`。
- **结构**：1 个 `<h1>`、1 个 `<main>`、8 个 `main > section`、无重复 `id`、无缺失的 `aria-controls` / `aria-labelledby` 目标、无无名称按钮 / 链接。
- **响应式**：1280 / 1024 / 900 / 768 / 640 / 480 / 390 / 360 宽度下均无横向溢出；4 个标签页卡片在 360–1440 下均无文字被裁切。
- **交互**：4 个标签页（含键盘）、6 项 FAQ、月/年计费、24 个默认可见的 `[data-toast]`、移动端菜单（打开 / 链接关闭 / Esc / 外部点击）、滚动高亮、Toast 自动隐藏全部通过。
- **对齐实测**：桌面端三张价格卡 CTA 顶部纵坐标 `[4424, 4412, 4412]`（个人版故意低 12px），卡片高度均为 554px。
- **Reduced motion**：所有 `.reveal` 立即显示、统计值直接为终值、浮动卡动画为 `none`、`scroll-behavior:auto`。
- **视觉**：桌面 1440、平板 768、移动 390 / 360 已逐屏截图检查；见 `preview-desktop.png` / `preview-mobile.png`。

## 已知限制与说明

- 所有 CTA、登录、注册、试用、演示预约、页脚链接均为演示行为（Toast 提示），不会真的提交、跳转或发送邮件；`hello@yejian.app` 等为虚构占位。
- 未接入登录、支付、真实数据与表单；页面内所有品牌、客户、数据、评价、认证与备案信息均为虚构演示内容。
- 主视觉工作台与四个标签页 mock 均为 HTML/CSS 展示性界面，内部小按钮仅用于视觉与标注测试，不具备真实编辑功能。
- 无外部字体；中文使用系统字体（macOS PingFang SC / Windows Microsoft YaHei 等），不同系统下字形与换行略有差异属正常。
- 标注时若想测试「低对比度」类问题，可优先标注 `.hero__note`、`.pricing__note`、`.footer__bottom`；测试「对齐」类问题可标注价格卡 CTA。
- 页面没有引用 `preview-*.png`，删除它们不影响运行。
