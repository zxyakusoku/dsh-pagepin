import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAnnotations, MAX_ITEMS } from '../src/format.js';

function basePayload(items) {
  return {
    id: 'batch-1',
    sessionId: 'session-1',
    language: 'zh',
    page: { url: 'https://example.com/pricing', title: 'Pricing', viewport: { width: 1440, height: 900 } },
    items,
  };
}

const element = {
  id: 'a1', body: '把主按钮改成品牌橙色，文案换成「立即体验」',
  anchor: {
    kind: 'element', selector: 'main > section.pricing > button.primary', xpath: '/html[1]/body[1]/main[1]/button[1]',
    tag: 'button', role: 'button', name: '开始使用', text: '开始使用', html: '<button class="primary">开始使用</button>',
    metadata: { color: 'rgb(255, 255, 255)', backgroundColor: 'rgb(0, 105, 251)', font: '16px 600 Inter', borderRadius: '8px' },
    rect: { x: 620, y: 300, width: 160, height: 44 }, pageRect: { x: 620, y: 540, width: 160, height: 44 }, isFixed: false,
  },
};

test('formats element annotation into a complete Chinese prompt', () => {
  const out = formatAnnotations(basePayload([element]));
  assert.match(out, /【网页标注】/);
  assert.match(out, /页面：Pricing/);
  assert.match(out, /URL：https:\/\/example\.com\/pricing/);
  assert.match(out, /视口：1440×900/);
  assert.match(out, /标注数：1/);
  assert.match(out, /### 标注 1 · 元素 · button「开始使用」/);
  assert.match(out, /选择器：\x60main > section\.pricing > button\.primary\x60/);
  assert.match(out, /元素 HTML：\x60<button class="primary">开始使用<\/button>\x60/);
  assert.match(out, /视口 x=620, y=300, 160×44/);
  assert.match(out, /页面坐标 x=620, y=540/);
  assert.match(out, /background-color: rgb\(0, 105, 251\)/);
  assert.match(out, /修改意见：\n  把主按钮改成品牌橙色/);
  assert.match(out, /如果页面结构与代码不一致/);
});

test('formats region and text anchors', () => {
  const payload = basePayload([
    { id: 'r1', body: '这个区域太挤了', anchor: { kind: 'region', selector: 'section.pricing', nearbyText: '专业版 ¥39', rect: { x: 100, y: 200, width: 320, height: 180 }, pageRect: { x: 100, y: 240, width: 320, height: 180 } } },
    { id: 't1', body: '这句话改短一点', anchor: { kind: 'text', selectedText: '通过邮件通知我', context: '订阅后，我们会通过邮件通知你。通过邮件通知我', selector: 'label.opt-in', rect: { x: 20, y: 30, width: 120, height: 20 }, pageRect: { x: 20, y: 50, width: 120, height: 20 } } },
  ]);
  const out = formatAnnotations(payload);
  assert.match(out, /### 标注 1 · 框选区域 · 320×180「专业版 ¥39」/);
  assert.match(out, /区域内文字：\x60专业版 ¥39\x60/);
  assert.match(out, /### 标注 2 · 文字 · 「通过邮件通知我」/);
  assert.match(out, /选中文字：\x60通过邮件通知我\x60/);
  assert.match(out, /所在元素：\x60label\.opt-in\x60/);
});

test('escapes markdown code fences when content contains backticks', () => {
  const item = { ...element, body: '文案里的 \x60code\x60 要保留', anchor: { ...element.anchor, selector: 'button[data-x="a\x60b"]' } };
  const out = formatAnnotations(basePayload([item]));
  assert.match(out, /选择器：\x60\x60button\[data-x="a\x60b"\]\x60\x60/);
  assert.match(out, /文案里的 \x60code\x60 要保留/);
});

test('supports English prompts', () => {
  const out = formatAnnotations({ ...basePayload([element]), language: 'en' });
  assert.match(out, /\[Webpage annotations\]/);
  assert.match(out, /### Annotation 1 · Element · button「开始使用」/);
  assert.match(out, /Selector: /);
  assert.match(out, /Comment: /);
});

test('rejects malformed or empty payloads', () => {
  assert.throws(() => formatAnnotations(null), /invalid payload/);
  assert.throws(() => formatAnnotations({ ...basePayload([]), items: [] }), /invalid annotation count/);
  assert.throws(() => formatAnnotations(basePayload([{ ...element, body: '   ' }])), /comment is empty/);
  assert.throws(() => formatAnnotations(basePayload([{ ...element, anchor: { ...element.anchor, kind: 'virtual' } }])), /unsupported annotation kind/);
  assert.throws(() => formatAnnotations({ ...basePayload([element]), id: '' }), /invalid payload id/);
  assert.throws(() => formatAnnotations(basePayload(Array.from({ length: MAX_ITEMS + 1 }, (_, i) => ({ ...element, id: 'a' + i })))), /invalid annotation count/);
});