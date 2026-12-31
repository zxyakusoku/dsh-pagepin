import test from 'node:test';
import assert from 'node:assert/strict';
import { createPagePinRuntime, buildQuoteSummary } from '../src/client.js';

const payload = {
  id: 'batch-1',
  sessionId: 'session-1',
  language: 'zh',
  page: { url: 'https://example.com/pricing', title: 'Pricing', viewport: { width: 1440, height: 900 } },
  items: [{
    id: 'a1',
    body: '把主按钮改成品牌橙色',
    anchor: {
      kind: 'element', selector: '#cta', xpath: '/html[1]/body[1]/button[1]', tag: 'button', role: 'button', name: '开始使用', text: '开始使用',
      html: '<button id="cta">开始使用</button>', metadata: { color: 'rgb(255, 255, 255)', backgroundColor: 'rgb(37, 99, 235)', font: '16px 600 Inter' },
      rect: { x: 100, y: 100, width: 120, height: 44 }, pageRect: { x: 100, y: 100, width: 120, height: 44 }, isFixed: false,
    },
  }],
};

function fakeDoc() {
  const style = { color: '', getPropertyValue: () => '' };
  return {
    defaultView: { getComputedStyle: () => style },
    documentElement: {},
    body: { appendChild() {} },
    createElement: () => ({ style: { cssText: '', color: '' }, remove() {} }),
  };
}

function makeHarness({ sessionRef, pendingRef, insertRef, uiRef }) {
  let installed = false;
  let disposed = false;
  let polls = 0;
  const pollCodes = [];
  const keyCalls = [];
  const guest = {
    getURL: () => 'http://127.0.0.1:8791/index.html',
    async executeJavaScript(code) {
      if (code.startsWith('(function installPagePinRuntime')) {
        installed = true;
        return { installed: true };
      }
      if (code.includes('a.handleKey(')) {
        keyCalls.push(code);
        return true;
      }
      if (code.includes('a.poll(')) {
        pollCodes.push(code);
        if (!installed) return { install: true };
        polls += 1;
        const ui = uiRef ? uiRef.value : undefined;
        if (pendingRef.value && code.includes(JSON.stringify(pendingRef.value.id))) {
          pendingRef.value = null;
          return { sent: true, active: false, blocked: false, count: 0, ui };
        }
        if (pendingRef.value) {
          return { pending: pendingRef.value, blocked: false, hasComposer: true, ui };
        }
        return { blocked: false, active: false, count: 0, ui };
      }
      if (code.includes('a.dispose()')) {
        disposed = true;
        return undefined;
      }
      return { install: true };
    },
  };
  const captured = [];
  const inputActions = {
    captureInsertion: () => ({ start: 7, end: 7 }),
    insertText: (text, span) => {
      if (insertRef && insertRef.value === false) return false;
      captured.push({ text, span });
      return true;
    },
  };
  return { guest, inputActions, captured, pollCodes, keyCalls, get installed() { return installed; }, get disposed() { return disposed; }, get polls() { return polls; } };
}

async function waitFor(check, label, timeout = 1500) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('timed out waiting for ' + label);
}

test('delivers one pending batch into the bound composer and acknowledges it', async () => {
  const pendingRef = { value: payload };
  const sessionRef = { value: 'session-1' };
  const h = makeHarness({ sessionRef, pendingRef });
  const statuses = [];
  const runtime = createPagePinRuntime({
    current: () => h.guest,
    session: () => sessionRef.value,
    owner: 'test-owner',
    timers: { setTimeout: (fn) => setTimeout(fn, 5), clearTimeout: (id) => clearTimeout(id) },
    report: (value) => statuses.push(value),
    getDocument: fakeDoc,
    getNavigator: () => ({ language: 'zh-CN' }),
  });
  runtime.bind('session-1', h.inputActions);
  await waitFor(() => h.captured.length === 1, 'composer insertion');
  const { text, span } = h.captured[0];
  assert.equal(span.start, 7);
  assert.equal(span.end, 7);
  assert.match(text, /【网页标注】/);
  assert.match(text, /选择器：\x60#cta\x60/);
  assert.match(text, /把主按钮改成品牌橙色/);
  assert.match(text, /background-color: rgb\(37, 99, 235\)/);
  await waitFor(() => pendingRef.value === null && h.polls >= 3, 'ack and sent state');
  await waitFor(() => statuses.includes('sent'), 'sent report');
  await runtime.dispose();
  assert.equal(h.disposed, true);
  assert.equal(h.captured.length, 1, 'must not insert twice');
});

test('does not insert a batch belonging to another session', async () => {
  const pendingRef = { value: payload };
  const sessionRef = { value: 'session-2' };
  const h = makeHarness({ sessionRef, pendingRef });
  const runtime = createPagePinRuntime({
    current: () => h.guest,
    session: () => sessionRef.value,
    owner: 'test-owner',
    timers: { setTimeout: (fn) => setTimeout(fn, 5), clearTimeout: (id) => clearTimeout(id) },
    getDocument: fakeDoc,
    getNavigator: () => ({ language: 'zh-CN' }),
  });
  runtime.bind('session-2', h.inputActions);
  await waitFor(() => h.installed, 'runtime install');
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(h.captured.length, 0, 'pending batch from session-1 must not enter session-2');
  assert.ok(pendingRef.value, 'batch should stay queued');

  // Return to the original session: the same batch can now be delivered.
  sessionRef.value = 'session-1';
  runtime.bind('session-1', h.inputActions);
  await waitFor(() => h.captured.length === 1, 'delivery after returning to original session');
  assert.match(h.captured[0].text, /【网页标注】/);
  await waitFor(() => pendingRef.value === null, 'ack after delivery');
  await runtime.dispose();
});

test('reports a draft write failure back to the guest until a retry succeeds', async () => {
  const pendingRef = { value: payload };
  const insertRef = { value: false };
  const sessionRef = { value: 'session-1' };
  const h = makeHarness({ sessionRef, pendingRef, insertRef });
  const runtime = createPagePinRuntime({
    current: () => h.guest,
    session: () => sessionRef.value,
    owner: 'test-owner',
    timers: { setTimeout: (fn) => setTimeout(fn, 5), clearTimeout: (id) => clearTimeout(id) },
    getDocument: fakeDoc,
    getNavigator: () => ({ language: 'zh-CN' }),
  });
  runtime.bind('session-1', h.inputActions);
  await waitFor(() => h.pollCodes.some((code) => code.includes('"writeFailed":true')), 'write failure feedback');
  assert.equal(h.captured.length, 0);
  assert.ok(pendingRef.value, 'batch should stay queued after a failed write');
  insertRef.value = true;
  await waitFor(() => h.captured.length === 1, 'retry insertion');
  await waitFor(() => pendingRef.value === null, 'ack after retry');
  await runtime.dispose();
});

test('inserts the batch as one composer quote with a compact summary', async () => {
  const pendingRef = { value: payload };
  const sessionRef = { value: 'session-1' };
  const h = makeHarness({ sessionRef, pendingRef });
  const quoteCalls = [];
  const quoteActions = {
    insertQuote: (text, summary) => {
      quoteCalls.push({ text, summary });
      return true;
    },
  };
  const runtime = createPagePinRuntime({
    current: () => h.guest,
    session: () => sessionRef.value,
    owner: 'test-owner',
    timers: { setTimeout: (fn) => setTimeout(fn, 5), clearTimeout: (id) => clearTimeout(id) },
    getDocument: fakeDoc,
    getNavigator: () => ({ language: 'zh-CN' }),
  });
  runtime.bind('session-1', quoteActions);
  await waitFor(() => quoteCalls.length === 1, 'quote insertion');
  const { text, summary } = quoteCalls[0];
  assert.match(text, /【网页标注】/);
  assert.match(text, /选择器：`#cta`/);
  assert.equal(summary.label, '网页标注');
  assert.equal(summary.title, 'Pricing');
  assert.match(summary.detail, /1 条批注/);
  assert.equal(summary.body, '把主按钮改成品牌橙色');
  await waitFor(() => pendingRef.value === null, 'ack after quote insertion');
  await runtime.dispose();
});

test('builds a compact multi-annotation summary', () => {
  const summary = buildQuoteSummary({
    ...payload,
    items: [payload.items[0], { ...payload.items[0], id: 'a2', body: '第二个修改意见' }],
  });
  assert.equal(summary.label, '网页标注');
  assert.match(summary.detail, /2 条批注/);
  assert.equal(summary.body, '1. 把主按钮改成品牌橙色  2. 第二个修改意见');
  const english = buildQuoteSummary({ ...payload, language: 'en', items: [payload.items[0]] });
  assert.equal(english.label, 'Web annotation');
  assert.match(english.detail, /1 annotation\(s\)/);
});

test('forwards Esc / Ctrl+Shift+. / editor Enter from the host when the pointer is over the page', async () => {
  const win = new EventTarget();
  const previousWindow = globalThis.window;
  globalThis.window = win;
  try {
    const pendingRef = { value: null };
    const sessionRef = { value: 'session-1' };
    const uiRef = { value: { active: true, menuOpen: false, editorMenuOpen: false, modalOpen: false, editorOpen: false, pending: false, pointerInside: true } };
    const h = makeHarness({ sessionRef, pendingRef, uiRef });
    const runtime = createPagePinRuntime({
      current: () => h.guest,
      session: () => sessionRef.value,
      owner: 'test-owner',
      timers: { setTimeout: (fn) => setTimeout(fn, 5), clearTimeout: (id) => clearTimeout(id) },
      getDocument: fakeDoc,
      getNavigator: () => ({ language: 'zh-CN' }),
    });
    await waitFor(() => h.polls > 0, 'first poll with pointer state');

    const dispatchKey = (init) => {
      const event = new Event('keydown', { cancelable: true });
      for (const [key, value] of Object.entries(init)) Object.defineProperty(event, key, { value });
      win.dispatchEvent(event);
      return event;
    };

    // Esc while the pointer is over the page but focus is elsewhere.
    const esc = dispatchKey({ key: 'Escape', code: 'Escape', ctrlKey: false, shiftKey: false, metaKey: false, altKey: false });
    assert.equal(esc.defaultPrevented, true);
    await waitFor(() => h.keyCalls.some((code) => code.includes('"Escape"')), 'Escape forwarded');
    assert.match(h.keyCalls[0], /"Escape","Escape",false,false,false,false/);

    // Pointer outside the page: Esc is not intercepted.
    const pollBeforeLeave = h.polls;
    uiRef.value = { ...uiRef.value, pointerInside: false };
    await waitFor(() => h.polls > pollBeforeLeave, 'poll after pointer leaves');
    const before = h.keyCalls.length;
    const outsideEsc = dispatchKey({ key: 'Escape', code: 'Escape', ctrlKey: false, shiftKey: false, metaKey: false, altKey: false });
    assert.equal(outsideEsc.defaultPrevented, false);
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(h.keyCalls.length, before);

    // Ctrl+Shift+. toggles even when inactive, as long as the pointer is inside.
    const pollBeforeReturn = h.polls;
    uiRef.value = { ...uiRef.value, active: false, pointerInside: true };
    await waitFor(() => h.polls > pollBeforeReturn, 'poll after pointer returns');
    const toggle = dispatchKey({ key: '>', code: 'Period', ctrlKey: true, shiftKey: true, metaKey: false, altKey: false });
    assert.equal(toggle.defaultPrevented, true);
    await waitFor(() => h.keyCalls.some((code) => code.includes('"Period"')), 'toggle forwarded');

    // Enter while the editor is open is forwarded as Add.
    const pollBeforeEditor = h.polls;
    uiRef.value = { ...uiRef.value, active: true, editorOpen: true, pointerInside: true };
    await waitFor(() => h.polls > pollBeforeEditor, 'poll with editor open');
    const enter = dispatchKey({ key: 'Enter', code: 'Enter', ctrlKey: false, shiftKey: false, metaKey: false, altKey: false });
    assert.equal(enter.defaultPrevented, true);
    await waitFor(() => h.keyCalls.some((code) => code.includes('"Enter"')), 'Enter forwarded');

    await runtime.dispose();
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});