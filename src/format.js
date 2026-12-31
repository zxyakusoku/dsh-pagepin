/** Format validated PagePin annotation payloads into a chat-ready prompt. */

const MAX_ITEMS = 30;
const LIMITS = {
  body: 2000, title: 240, url: 2000, selector: 1600, xpath: 1600,
  text: 600, html: 800, name: 240, role: 80, nearby: 400, context: 600,
  color: 120, font: 240, style: 500,
};

const LABELS = {
  zh: {
    heading: '【网页标注】', colon: '：', semi: '；',
    intro: '请根据以下网页标注修改前端代码；如果某条标注是在提问，请先回答问题，再给出修改建议。完成后请说明改了哪些文件，以及如何验证。',
    page: '页面', url: 'URL', viewport: '视口', count: '标注数',
    annotation: '标注', kind: { element: '元素', region: '框选区域', text: '文字' },
    selector: '选择器', xpath: 'XPath', elementText: '元素文本', html: '元素 HTML',
    role: '角色', name: '名称', position: '位置', viewportPos: '视口', pagePos: '页面坐标',
    size: '尺寸', styles: '计算样式', note: '修改意见', regionText: '区域内文字',
    selected: '选中文字', context: '上下文', container: '所在元素', nearby: '附近文字',
    footer: '请优先依据选择器与元素文本定位源码；如果页面结构与代码不一致，请先说明你的判断。',
    empty: '（未填写）',
  },
  en: {
    heading: '[Webpage annotations]', colon: ': ', semi: '; ',
    intro: 'Use the webpage annotations below to change the frontend code. If an annotation is a question, answer it first and then suggest changes. When done, list the files you changed and how to verify.',
    page: 'Page', url: 'URL', viewport: 'Viewport', count: 'Annotations',
    annotation: 'Annotation', kind: { element: 'Element', region: 'Region', text: 'Text' },
    selector: 'Selector', xpath: 'XPath', elementText: 'Element text', html: 'Element HTML',
    role: 'Role', name: 'Name', position: 'Position', viewportPos: 'viewport', pagePos: 'page',
    size: 'Size', styles: 'Computed style', note: 'Comment', regionText: 'Text in region',
    selected: 'Selected text', context: 'Context', container: 'Container', nearby: 'Nearby text',
    footer: 'Prefer the selector and element text when locating the source. If the rendered page and the code disagree, explain your reasoning first.',
    empty: '(empty)',
  },
};

function str(value, max) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ').trim().slice(0, max);
}

function num(value) {
  return Number.isFinite(value) ? Math.round(value * 10) / 10 : null;
}

function rectOf(value) {
  if (!value || typeof value !== 'object') return null;
  const x = num(value.x), y = num(value.y), width = num(value.width), height = num(value.height);
  if (x === null || y === null || width === null || height === null) return null;
  if (width < 0 || height < 0) return null;
  return { x, y, width, height };
}

function mdCode(value) {
  const text = String(value ?? '').replace(/\r?\n/g, ' ');
  if (!text) return '';
  const runs = text.match(/`+/g) || [];
  const fence = '`'.repeat(Math.max(1, ...runs.map((run) => run.length + 1)));
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  return fence + pad + text + pad + fence;
}

function mdBlock(value) {
  const text = String(value ?? '').replace(/\r\n/g, '\n');
  if (!text) return '';
  const runs = text.match(/`{3,}/g) || [];
  const fence = '`'.repeat(Math.max(3, ...runs.map((run) => run.length + 1)));
  return fence + '\n' + text + '\n' + fence;
}

function kindLabel(kind, t) {
  return t.kind[kind] || t.kind.element;
}

function annotationTitle(item, index, t) {
  const anchor = item.anchor;
  const kind = anchor.kind;
  const tag = str(anchor.tag, 40).toLowerCase();
  const name = str(anchor.name, 60);
  const text = str(anchor.text, 60);
  const clean = (value) => String(value || '').replace(/\s+/g, ' ').slice(0, 48);
  let label;
  if (kind === 'element') {
    label = tag || 'element';
    const excerpt = clean(name || text);
    if (excerpt) label += '「' + excerpt + '」';
  } else if (kind === 'text') {
    label = '「' + clean(anchor.selectedText) + '」';
  } else {
    const rect = rectOf(anchor.rect);
    label = rect && rect.width && rect.height ? rect.width + '×' + rect.height : kindLabel(kind, t);
    const excerpt = clean(anchor.nearbyText || anchor.name || anchor.text);
    if (excerpt) label += '「' + excerpt + '」';
  }
  return t.annotation + ' ' + (index + 1) + ' · ' + kindLabel(kind, t) + ' · ' + label;
}

function formatElement(anchor, t, lines) {
  if (anchor.selector) lines.push('- ' + t.selector + t.colon + mdCode(anchor.selector));
  if (anchor.xpath) lines.push('- ' + t.xpath + t.colon + mdCode(anchor.xpath));
  const text = str(anchor.text, LIMITS.text);
  if (text) lines.push('- ' + t.elementText + t.colon + mdCode(text));
  if (anchor.role || anchor.name) {
    const bits = [];
    if (anchor.role) bits.push(t.role + '=' + str(anchor.role, LIMITS.role));
    if (anchor.name) bits.push(t.name + '=' + str(anchor.name, LIMITS.name));
    lines.push('- ' + bits.join(t.semi));
  }
  if (anchor.html) lines.push('- ' + t.html + t.colon + mdCode(str(anchor.html, LIMITS.html)));
}

function formatPosition(anchor, t, lines) {
  const rect = rectOf(anchor.rect);
  const pageRect = rectOf(anchor.pageRect);
  const bits = [];
  if (rect) bits.push(t.viewportPos + ' x=' + rect.x + ', y=' + rect.y + (rect.width || rect.height ? ', ' + rect.width + '×' + rect.height : ''));
  if (pageRect) bits.push(t.pagePos + ' x=' + pageRect.x + ', y=' + pageRect.y);
  if (anchor.isFixed) bits.push('position: fixed/sticky');
  if (bits.length) lines.push('- ' + t.position + t.colon + bits.join(t.semi));
}

function formatMetadata(anchor, t, lines) {
  const meta = anchor.metadata && typeof anchor.metadata === 'object' ? anchor.metadata : null;
  if (!meta) return;
  const bits = [];
  if (meta.color) bits.push('color: ' + str(meta.color, LIMITS.color));
  if (meta.backgroundColor) bits.push('background-color: ' + str(meta.backgroundColor, LIMITS.color));
  if (meta.font) bits.push('font: ' + str(meta.font, LIMITS.font));
  else if (meta.fontSize || meta.fontFamily) {
    bits.push('font: ' + [str(meta.fontSize, 40), str(meta.fontFamily, 160)].filter(Boolean).join(' '));
  }
  if (meta.borderRadius) bits.push('border-radius: ' + str(meta.borderRadius, 40));
  if (meta.display) bits.push('display: ' + str(meta.display, 40));
  if (bits.length) lines.push('- ' + t.styles + t.colon + bits.join(t.semi));
}

function formatItem(item, index, t) {
  if (!item || typeof item !== 'object') throw new Error('invalid annotation item');
  const anchor = item.anchor;
  if (!anchor || typeof anchor !== 'object') throw new Error('missing annotation anchor');
  if (!['element', 'region', 'text'].includes(anchor.kind)) throw new Error('unsupported annotation kind');
  const body = str(item.body, LIMITS.body);
  if (!body) throw new Error('annotation comment is empty');
  const lines = ['### ' + annotationTitle(item, index, t)];
  if (anchor.kind === 'element') formatElement(anchor, t, lines);
  if (anchor.kind === 'text') {
    const selected = str(anchor.selectedText, LIMITS.text);
    if (selected) lines.push('- ' + t.selected + t.colon + mdCode(selected));
    if (anchor.selector) lines.push('- ' + t.container + t.colon + mdCode(anchor.selector));
    const context = str(anchor.context, LIMITS.context);
    if (context) lines.push('- ' + t.context + t.colon + mdCode(context));
  }
  if (anchor.kind === 'region') {
    const nearby = str(anchor.nearbyText, LIMITS.nearby);
    if (nearby) lines.push('- ' + t.regionText + t.colon + mdCode(nearby));
    if (anchor.selector) lines.push('- ' + t.selector + t.colon + mdCode(anchor.selector));
  }
  formatPosition(anchor, t, lines);
  if (anchor.kind === 'element') formatMetadata(anchor, t, lines);
  const note = body.split('\n').map((line, i) => (i === 0 ? line : '  ' + line)).join('\n');
  lines.push('- ' + t.note + t.colon + '\n  ' + note);
  return lines.join('\n');
}

/**
 * Validate a PagePin submission payload and render the prompt that is inserted into
 * the chat composer. Throws on malformed payloads so a page cannot inject arbitrary
 * structure into the draft.
 */
export function formatAnnotations(payload) {
  if (!payload || typeof payload !== 'object') throw new Error('invalid payload');
  if (typeof payload.id !== 'string' || !payload.id || payload.id.length > 100) throw new Error('invalid payload id');
  if (typeof payload.sessionId !== 'string' || !payload.sessionId || payload.sessionId.length > 300) throw new Error('invalid session id');
  if (!Array.isArray(payload.items) || payload.items.length === 0 || payload.items.length > MAX_ITEMS) throw new Error('invalid annotation count');
  const language = payload.language === 'en' ? 'en' : 'zh';
  const t = LABELS[language];
  const page = payload.page && typeof payload.page === 'object' ? payload.page : {};
  const url = str(page.url, LIMITS.url);
  const title = str(page.title, LIMITS.title);
  const viewport = page.viewport && typeof page.viewport === 'object' ? page.viewport : null;
  const vw = num(viewport?.width), vh = num(viewport?.height);
  const header = [t.heading, t.intro, ''];
  if (title) header.push(t.page + t.colon + title);
  if (url) header.push(t.url + t.colon + url);
  if (vw !== null && vh !== null) header.push(t.viewport + t.colon + vw + '×' + vh);
  header.push(t.count + t.colon + payload.items.length, '');
  const blocks = payload.items.map((item, index) => formatItem(item, index, t));
  return header.concat(blocks, ['', '---', t.footer]).join('\n');
}

export function pageInfoFromPayload(payload) {
  const page = payload && typeof payload.page === 'object' ? payload.page : {};
  return { url: str(page.url, LIMITS.url), title: str(page.title, LIMITS.title) };
}

export { MAX_ITEMS };
