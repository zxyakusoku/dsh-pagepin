import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installPagePinRuntime } from '../src/runtime.js';
import { buildGuestCss } from '../src/guestCss.js';
import { MESSAGES } from '../src/messages.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const artifacts = path.join(root, 'tests', '.artifacts');
fs.mkdirSync(artifacts, { recursive: true });

const HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Northstar 演示页</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 1600px; font-family: "Segoe UI", "Microsoft YaHei", sans-serif; color: #101828; background: #f8fafc; }
  .nav { display: flex; justify-content: space-between; align-items: center; padding: 18px 56px; background: #fff; border-bottom: 1px solid #e5e7eb; }
  .nav strong { font-size: 18px; letter-spacing: -.02em; }
  .nav nav { display: flex; gap: 24px; color: #475467; font-size: 14px; }
  main { max-width: 1040px; margin: 0 auto; padding: 56px 32px 120px; }
  .hero { display: grid; grid-template-columns: 1.2fr .8fr; gap: 48px; align-items: center; }
  .eyebrow { display: inline-flex; padding: 5px 10px; border-radius: 999px; background: #e0ecff; color: #1d4ed8; font-size: 12px; font-weight: 700; }
  h1 { font-size: 48px; line-height: 1.08; letter-spacing: -.04em; margin: 18px 0 16px; }
  .lead { font-size: 17px; line-height: 1.7; color: #475467; margin: 0 0 26px; max-width: 560px; }
  .actions { display: flex; gap: 12px; }
  button { font: inherit; border-radius: 10px; padding: 12px 18px; border: 1px solid #d0d5dd; background: #fff; cursor: pointer; font-weight: 600; }
  button.primary { background: #2563eb; color: #fff; border-color: #2563eb; }
  button.primary:hover { background: #1d4ed8; }
  .visual { height: 260px; border-radius: 24px; background: radial-gradient(circle at 20% 20%, #bfdbfe, transparent 55%), linear-gradient(135deg, #1d4ed8, #0f172a); box-shadow: 0 24px 50px rgba(15, 23, 42, .18); position: relative; overflow: hidden; }
  .visual::after { content: ""; position: absolute; inset: 32px; border: 1px solid rgba(255,255,255,.25); border-radius: 16px; }
  .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-top: 48px; }
  .card { background: #fff; border: 1px solid #e5e7eb; border-radius: 16px; padding: 20px; }
  .card h2 { margin: 0 0 8px; font-size: 17px; }
  .card p { margin: 0; color: #667085; font-size: 14px; line-height: 1.65; }
  .note { margin-top: 28px; padding: 14px 16px; border-left: 3px solid #2563eb; background: #eff6ff; color: #1e3a8a; font-size: 14px; border-radius: 0 10px 10px 0; }
  #click-log { position: fixed; left: 16px; bottom: 16px; background: #111827; color: #fff; padding: 6px 10px; border-radius: 8px; font-size: 12px; }
</style>
</head>
<body>
  <header class="nav"><strong>Northstar</strong><nav><span>产品</span><span>价格</span><span>文档</span></nav></header>
  <main>
    <section class="hero">
      <div>
        <span class="eyebrow">团队知识库</span>
        <h1 id="headline">让团队的知识真正流动起来</h1>
        <p class="lead" id="lead">把文档、决策和项目上下文放在一个地方，让每个人都能快速找到答案，而不是在聊天记录里翻找。</p>
        <div class="actions">
          <button id="cta" class="primary">免费试用</button>
          <button id="secondary">预约演示</button>
        </div>
      </div>
      <div class="visual" id="visual" aria-label="产品界面预览"></div>
    </section>
    <section class="cards">
      <div class="card" id="card1"><h2>统一知识库</h2><p>文档、表格和项目资料集中管理，搜索一下就能找到。</p></div>
      <div class="card" id="card2"><h2>协作评审</h2><p>在内容上直接评论和确认，减少来回同步的成本。</p></div>
      <div class="card" id="card3"><h2>权限可控</h2><p>按空间和成员设置访问范围，敏感内容不外泄。</p></div>
    </section>
    <p class="note" id="note">提示：按住空格可以临时操作页面；松开后继续标注。</p>
  </main>
  <div id="click-log">点击次数 0</div>
  <script>
    let clicks = 0;
    document.getElementById('cta').addEventListener('click', () => {
      clicks += 1;
      document.getElementById('click-log').textContent = '点击次数 ' + clicks;
    });
  </script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(HTML);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const url = 'http://127.0.0.1:' + port + '/';

const browserCandidates = [
  process.env.PAGE_PIN_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
].filter(Boolean);
const executablePath = browserCandidates.find((candidate) => fs.existsSync(candidate));
if (!executablePath) {
  throw new Error('No Chromium-based browser found. Set PAGE_PIN_BROWSER to a Chrome/Edge executable.');
}
const browser = await chromium.launch({ executablePath, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
await page.goto(url);

const theme = { bg: '#ffffff', text: '#171717', muted: '#71717a', border: '#e4e4e7', accent: '#2563eb', accentInk: '#ffffff', danger: '#dc2626' };
await page.addScriptTag({ content: '(' + installPagePinRuntime.toString() + ')("test-owner","session-1",' + JSON.stringify(MESSAGES.zh) + ',' + JSON.stringify(buildGuestCss(theme)) + ',"#2563eb","zh");' });
assert.equal(await page.locator('.pp-launcher').count(), 0, 'no bottom-right launcher button');
assert.equal(await page.locator('.pp-toolbar').isVisible(), false);
await page.screenshot({ path: path.join(artifacts, 'guest-01-idle.png') });

const boxOf = async (selector) => {
  const box = await page.locator(selector).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
};
const poll = (sessionId, ack) => page.evaluate(([sid, id]) => window.__pagePinRuntimeV1.poll(sid, id, { hasComposer: true }), [sessionId, ack]);
const sendViaKeyboard = async (key, modifiers = []) => {
  for (const m of modifiers) await page.keyboard.down(m);
  await page.keyboard.press(key);
  for (const m of [...modifiers].reverse()) await page.keyboard.up(m);
};
const cta = await boxOf('#cta');
const startViaShortcut = async () => {
  await page.keyboard.down('Control');
  await page.keyboard.down('Shift');
  await page.keyboard.press('Period');
  await page.keyboard.up('Shift');
  await page.keyboard.up('Control');
  await page.locator('.pp-toolbar').waitFor({ state: 'visible' });
};

// 1. Enter annotation mode, hover an element, inspect metadata.
await startViaShortcut();
await page.mouse.move(cta.x, cta.y);
await page.locator('.pp-hover').waitFor({ state: 'visible' });
await page.waitForTimeout(120);
const metaText = await page.locator('.pp-meta').innerText();
assert.match(metaText, /button/);
assert.match(metaText, /颜色/);
assert.match(metaText, /字体/);
await page.screenshot({ path: path.join(artifacts, 'guest-02-hover.png') });

// 2. Click element -> editor -> Enter (Add) -> quote pending; ack keeps annotation mode active.
await page.mouse.click(cta.x, cta.y);
await page.locator('.pp-editor').waitFor({ state: 'visible' });
assert.equal(await page.locator('.pp-editor-tools').isVisible(), true);
assert.equal(await page.locator('.pp-editor-send').isVisible(), true);
assert.equal(await page.locator('.pp-editor textarea').getAttribute('placeholder'), '添加评论…');
await page.screenshot({ path: path.join(artifacts, 'guest-03-editor.png') });
await page.locator('.pp-editor-tools').click();
await page.locator('.pp-editor-menu').waitFor({ state: 'visible' });
const editorMenuText = await page.locator('.pp-editor-menu').innerText();
assert.match(editorMenuText, /添加/);
assert.match(editorMenuText, /发送/);
assert.match(editorMenuText, /Enter/);
assert.match(editorMenuText, /Ctrl\/⌘\+Enter/);
assert.match(editorMenuText, /选父级/);
await page.screenshot({ path: path.join(artifacts, 'guest-10-editor-menu.png') });
await page.keyboard.press('Escape');
await page.locator('.pp-editor-menu').waitFor({ state: 'hidden' });
assert.equal(await page.locator('.pp-editor').isVisible(), true);
await page.locator('.pp-editor textarea').fill('把主按钮改成品牌橙色，文案换成「立即体验」');
await page.keyboard.press('Enter');
await page.locator('.pp-editor').waitFor({ state: 'hidden' });
let result = await poll('session-1', null);
assert.ok(result.pending, 'Enter should immediately queue a quote for the chat box');
assert.equal(result.pending.items.length, 1, 'one annotation per send, no page-side batch');
const elementItem = result.pending.items[0];
assert.equal(elementItem.anchor.kind, 'element');
assert.equal(elementItem.anchor.tag, 'button');
assert.match(elementItem.anchor.selector, /#cta/);
assert.equal(elementItem.anchor.metadata.backgroundColor.includes('37, 99, 235'), true);
result = await poll('session-1', result.pending.id);
assert.equal(result.sent, true);
assert.equal(result.active, true, 'Add keeps annotation mode active');
assert.equal(await page.locator('.pp-toolbar').isVisible(), true);
assert.equal(await page.locator('.pp-marker').count(), 0, 'no page-side marker batch; the quote is the buffer');
// wheel scroll still works in annotation mode
await page.mouse.move(640, 420);
await page.mouse.wheel(0, 160);
await page.waitForTimeout(250);
assert.ok((await page.evaluate(() => window.scrollY)) > 80, 'wheel should scroll the page while annotating');
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(150);

// 3. Second annotation with Ctrl+Enter (Send) -> quote -> exits annotation mode.
const secondary = await boxOf('#secondary');
await page.mouse.click(secondary.x, secondary.y);
await page.locator('.pp-editor').waitFor({ state: 'visible' });
await page.locator('.pp-editor textarea').fill('按钮文案再明确一点');
await sendViaKeyboard('Enter', ['Control']);
await page.locator('.pp-editor').waitFor({ state: 'hidden' });
result = await poll('session-1', null);
assert.equal(result.pending.items.length, 1);
assert.equal(result.pending.items[0].body, '按钮文案再明确一点');
result = await poll('session-1', result.pending.id);
assert.equal(result.sent, true);
assert.equal(result.active, false, 'Send exits annotation mode after adding to the chat box');
await page.locator('.pp-toolbar').waitFor({ state: 'hidden' });

// 4. Region drag -> Send -> one quote.
await startViaShortcut();
const visual = await page.locator('#visual').boundingBox();
const vx = visual.x + 40, vy = visual.y + 60;
await page.mouse.move(vx, vy);
await page.mouse.down();
await page.mouse.move(vx + 160, vy + 110, { steps: 6 });
await page.locator('.pp-region').waitFor({ state: 'visible' });
await page.mouse.up();
await page.locator('.pp-editor').waitFor({ state: 'visible' });
await page.locator('.pp-editor textarea').fill('这块视觉太满了，留白多一点');
await sendViaKeyboard('Enter', ['Control']);
await page.locator('.pp-editor').waitFor({ state: 'hidden' });
result = await poll('session-1', null);
assert.equal(result.pending.items[0].anchor.kind, 'region');
assert.ok(result.pending.items[0].anchor.rect.width >= 140);
result = await poll('session-1', result.pending.id);
assert.equal(result.active, false);
await page.locator('.pp-toolbar').waitFor({ state: 'hidden' });

// 5. Text drag selection -> Add -> quote; Esc exits mode.
await startViaShortcut();
const lead = await page.locator('#lead').boundingBox();
const lx = lead.x + 4, ly = lead.y + lead.height / 2;
await page.mouse.move(lx, ly);
await page.mouse.down();
await page.mouse.move(lead.x + lead.width * 0.52, ly, { steps: 8 });
await page.locator('.pp-textsel').waitFor({ state: 'visible' });
await page.screenshot({ path: path.join(artifacts, 'guest-04-text-drag.png') });
await page.mouse.up();
await page.locator('.pp-editor').waitFor({ state: 'visible' });
await page.locator('.pp-editor textarea').fill('这句话太长了，改短一点');
await page.locator('.pp-editor-send').click();
await page.locator('.pp-editor').waitFor({ state: 'hidden' });
result = await poll('session-1', null);
assert.equal(result.pending.items[0].anchor.kind, 'text');
assert.match(result.pending.items[0].anchor.selectedText, /把文档|把文档、决策/);
result = await poll('session-1', result.pending.id);
assert.equal(result.active, false);
await page.locator('.pp-toolbar').waitFor({ state: 'hidden' });

// 6. Hold Space temporarily pauses annotation; page receives the click.
await startViaShortcut();
await page.keyboard.down('Space');
await page.waitForTimeout(80);
assert.equal(await page.evaluate(() => document.querySelector('#pagepin-host').shadowRoot.querySelector('.pp-root').dataset.suspended), 'true');
await page.mouse.click(cta.x, cta.y);
assert.equal(await page.locator('#click-log').innerText(), '点击次数 1');
await page.keyboard.up('Space');
await page.waitForTimeout(80);
assert.equal(await page.evaluate(() => document.querySelector('#pagepin-host').shadowRoot.querySelector('.pp-root').dataset.suspended), 'false');
await page.keyboard.press('Escape');
await page.locator('.pp-toolbar').waitFor({ state: 'hidden' });

// 7. Session mismatch blocks a queued quote; warning stays visible on narrow widths.
await startViaShortcut();
await page.mouse.click(cta.x, cta.y);
await page.locator('.pp-editor').waitFor({ state: 'visible' });
await page.locator('.pp-editor textarea').fill('切换会话测试');
await sendViaKeyboard('Enter', ['Control']);
await page.locator('.pp-editor').waitFor({ state: 'hidden' });
result = await poll('session-2', null);
assert.equal(result.blocked, true);
assert.equal(await page.locator('.pp-warn').isVisible(), true);
assert.match(await page.locator('.pp-warn').innerText(), /当前对话已切换/);
await page.setViewportSize({ width: 640, height: 800 });
await page.waitForTimeout(150);
assert.equal(await page.locator('.pp-warn').isVisible(), true, 'blocked warning must remain visible on narrow widths');
assert.match(await page.locator('.pp-warn').innerText(), /当前对话已切换/);
await page.screenshot({ path: path.join(artifacts, 'guest-07-narrow-warning.png') });
await page.setViewportSize({ width: 1280, height: 860 });
await page.waitForTimeout(150);
result = await poll('session-1', null);
assert.ok(result.pending);
result = await poll('session-1', result.pending.id);
assert.equal(result.active, false);
await page.locator('.pp-toolbar').waitFor({ state: 'hidden' });

// 8. Esc exits annotation mode; unsaved draft asks first; Cancel still only closes the editor.
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(120);
await startViaShortcut();
await page.mouse.click(cta.x, cta.y);
await page.locator('.pp-editor').waitFor({ state: 'visible' });
await page.locator('.pp-editor textarea').fill('这条先不保存');
await page.keyboard.press('Escape');
await page.locator('.pp-modal-layer').waitFor({ state: 'visible' });
assert.match(await page.locator('.pp-modal').innerText(), /丢弃批注/);
assert.match(await page.locator('.pp-modal').innerText(), /未保存/);
await page.locator('.pp-modal-layer .pp-btn').first().click();
await page.locator('.pp-modal-layer').waitFor({ state: 'hidden' });
assert.equal(await page.locator('.pp-editor').isVisible(), true);
assert.equal(await page.locator('.pp-editor textarea').inputValue(), '这条先不保存');
await page.locator('.pp-editor-tools').click();
await page.locator('.pp-editor-menu').waitFor({ state: 'visible' });
await page.locator('.pp-editor-menu .pp-menu-item').last().click();
await page.locator('.pp-modal-layer').waitFor({ state: 'visible' });
assert.match(await page.locator('.pp-modal').innerText(), /丢弃未保存的批注/);
await page.locator('.pp-modal-layer .pp-btn').first().click();
await page.locator('.pp-modal-layer').waitFor({ state: 'hidden' });
assert.equal(await page.locator('.pp-editor').isVisible(), true);
await page.keyboard.press('Escape');
await page.locator('.pp-modal-layer').waitFor({ state: 'visible' });
await page.locator('.pp-modal-layer .pp-btn-danger').click();
await page.locator('.pp-toolbar').waitFor({ state: 'hidden' });
assert.equal(await page.locator('.pp-toolbar').isVisible(), false);

// 9. Right-click menu enters annotation mode; Enter adds, Ctrl+Enter sends.
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(120);
await page.mouse.click(cta.x, cta.y, { button: 'right' });
await page.locator('.pp-menu').waitFor({ state: 'visible' });
assert.match(await page.locator('.pp-menu').innerText(), /询问 Agent/);
assert.match(await page.locator('.pp-menu').innerText(), /批注/);
await page.screenshot({ path: path.join(artifacts, 'guest-09-context-menu.png') });
await page.locator('.pp-menu-item').nth(1).click();
await page.locator('.pp-editor').waitFor({ state: 'visible' });
await page.locator('.pp-editor-tools').click();
await page.locator('.pp-editor-menu').waitFor({ state: 'visible' });
assert.match(await page.locator('.pp-editor-menu-title').innerText(), /button/);
await page.keyboard.press('Escape');
await page.locator('.pp-editor-menu').waitFor({ state: 'hidden' });
await page.locator('.pp-editor textarea').fill('右键菜单进入批注');
await page.keyboard.press('Enter');
await page.locator('.pp-editor').waitFor({ state: 'hidden' });
result = await poll('session-1', null);
assert.equal(result.pending.items[0].body, '右键菜单进入批注');
result = await poll('session-1', result.pending.id);
assert.equal(result.active, true);
assert.equal(await page.locator('.pp-toolbar').isVisible(), true);
await page.mouse.click(secondary.x, secondary.y);
await page.locator('.pp-editor').waitFor({ state: 'visible' });
await page.locator('.pp-editor textarea').fill('右键菜单进入批注并发送');
await sendViaKeyboard('Enter', ['Control']);
await page.locator('.pp-editor').waitFor({ state: 'hidden' });
result = await poll('session-1', null);
assert.equal(result.pending.items[0].body, '右键菜单进入批注并发送');
result = await poll('session-1', result.pending.id);
assert.equal(result.active, false);
await page.locator('.pp-toolbar').waitFor({ state: 'hidden' });

// 10. Cancel a queued send restores the editor; Esc then asks to discard.
await startViaShortcut();
await page.mouse.click(cta.x, cta.y);
await page.locator('.pp-editor').waitFor({ state: 'visible' });
await page.locator('.pp-editor textarea').fill('取消发送后恢复编辑');
await sendViaKeyboard('Enter', ['Control']);
await page.locator('.pp-editor').waitFor({ state: 'hidden' });
await page.locator('.pp-toolbar .pp-btn-ghost').click();
await page.locator('.pp-editor').waitFor({ state: 'visible' });
assert.equal(await page.locator('.pp-editor textarea').inputValue(), '取消发送后恢复编辑');
await page.keyboard.press('Escape');
await page.locator('.pp-modal-layer').waitFor({ state: 'visible' });
await page.locator('.pp-modal-layer .pp-btn-danger').click();
await page.locator('.pp-toolbar').waitFor({ state: 'hidden' });

// 11. Page shortcut Ctrl/Cmd+Shift+. toggles annotation mode; Esc exits.
await page.keyboard.down('Control');
await page.keyboard.down('Shift');
await page.keyboard.press('Period');
await page.keyboard.up('Shift');
await page.keyboard.up('Control');
await page.locator('.pp-toolbar').waitFor({ state: 'visible' });
const uiState = await page.evaluate(() => window.__pagePinRuntimeV1.getUi());
assert.equal(uiState.pointerInside, true, 'guest should report the pointer inside the page');
const handledEsc = await page.evaluate(() => window.__pagePinRuntimeV1.handleKey('Escape', 'Escape', false, false, false, false));
assert.equal(handledEsc, true, 'forwarded Esc should be consumed by the page runtime');
await page.locator('.pp-toolbar').waitFor({ state: 'hidden' });

// 12. Dispose removes the overlay cleanly.
await page.evaluate(() => window.__pagePinRuntimeV1.dispose());
assert.equal(await page.locator('#pagepin-host').count(), 0);

assert.deepEqual(errors, [], 'page errors: ' + errors.join(' | '));
await browser.close();
server.close();
console.log('guest e2e passed');