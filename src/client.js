/** Host-side DSH client plugin: inject the annotation runtime into the built-in
 * sidebar browser, poll for pending batches, and insert them into the current
 * chat composer draft. */
import { installPagePinRuntime } from './runtime.js';
import { buildGuestCss } from './guestCss.js';
import { formatAnnotations } from './format.js';
import { MESSAGES } from './messages.js';

const RUNTIME_SOURCE = installPagePinRuntime.toString();
const RUNTIME_KEY = '__pagePinRuntimeV1';
const POLL_MS = 250;

/** The two inspected Electron webview surfaces. Web iframes cannot be injected. */
function visibleGuest(doc) {
  const guests = [...doc.querySelectorAll('webview[data-sidebar-browser-frame="webview"], webview[data-bt-browser]')]
    .filter((element) => {
      if (!element.isConnected || typeof element.executeJavaScript !== 'function') return false;
      const box = element.getBoundingClientRect();
      const style = doc.defaultView.getComputedStyle(element);
      return box.width > 0 && box.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
    });
  return guests.length === 1 ? guests[0] : null;
}

function activeSession(source) {
  const rows = Object.values(source?.getSnapshot()?.byId ?? {})
    .filter((row) => (row?.retainedBy?.mainView ?? 0) > 0);
  return rows.length === 1 ? rows[0].id : null;
}

function detectLanguage(nav) {
  const lang = String(nav?.language || (nav?.languages && nav.languages[0]) || 'zh').toLowerCase();
  return lang.startsWith('zh') ? 'zh' : 'en';
}

function parseColor(value) {
  if (!value || typeof value !== 'string') return null;
  const text = value.trim();
  let match = /^#([0-9a-f]{3,8})$/i.exec(text);
  if (match) {
    let hex = match[1];
    if (hex.length === 3 || hex.length === 4) hex = hex.split('').map((ch) => ch + ch).join('');
    if (hex.length === 6 || hex.length === 8) {
      return { r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16) };
    }
    return null;
  }
  match = /^rgba?\(([^)]+)\)$/i.exec(text);
  if (match) {
    const parts = match[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
      return { r: parts[0], g: parts[1], b: parts[2] };
    }
  }
  return null;
}

function luminance(value) {
  const rgb = parseColor(value);
  if (!rgb) return 1;
  const channel = (n) => {
    const v = Math.max(0, Math.min(255, n)) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

function toHex(value) {
  const rgb = parseColor(value);
  if (!rgb) return '';
  const part = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return '#' + part(rgb.r) + part(rgb.g) + part(rgb.b);
}

function readTheme(doc) {
  const win = doc.defaultView || globalThis;
  const readRaw = (name) => {
    for (const el of [doc.documentElement, doc.body]) {
      if (!el) continue;
      try {
        const value = win.getComputedStyle(el).getPropertyValue(name).trim();
        if (value) return value;
      } catch { /* ignore */ }
    }
    return '';
  };
  const readColor = (name, fallback) => {
    const raw = readRaw(name);
    if (!raw) return fallback;
    try {
      const probe = doc.createElement('span');
      probe.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden;pointer-events:none;';
      probe.style.color = 'var(' + name + ')';
      (doc.body || doc.documentElement).appendChild(probe);
      const resolved = win.getComputedStyle(probe).color;
      probe.remove();
      return resolved && resolved !== 'rgba(0, 0, 0, 0)' ? resolved : fallback;
    } catch {
      return fallback;
    }
  };
  // DSH's bg-overlay is a muted overlay tint, not a popover surface; layer-1 is the
  // raised surface used by menus/popovers. Annotation blue comes from DSH's blue
  // alias (brand-primary is the neutral black/white primary button color).
  const bg = readColor('--dsw-alias-bg-layer-1', readColor('--dsw-alias-bg-base', '#ffffff'));
  const dark = luminance(bg) < 0.45;
  const accent = readColor('--dsw-alias-brand-primary-new-colorprimary-new-color', readColor('--dsw-alias-brand-primary', dark ? '#7aaaff' : '#0069fb'));
  const theme = {
    bg,
    text: readColor('--dsw-alias-label-primary', dark ? '#f4f4f5' : '#171717'),
    muted: readColor('--dsw-alias-label-secondary', dark ? '#a1a1aa' : '#71717a'),
    border: readColor('--dsw-alias-border-l2', readColor('--dsw-alias-border-l1', dark ? '#3f3f46' : '#e4e4e7')),
    accent,
    accentInk: luminance(accent) > 0.62 ? '#111827' : '#ffffff',
    danger: readColor('--dsw-alias-state-error-primary', dark ? '#f87171' : '#dc2626'),
  };
  theme.accentHex = toHex(accent) || '#0069fb';
  return theme;
}

function clip(value, max) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
}

/**
 * Compact composer display for one annotation batch. The full structured prompt
 * travels as the quote's text; only this summary is shown inline in the chat box.
 */
export function buildQuoteSummary(payload) {
  const page = payload && typeof payload.page === 'object' ? payload.page : {};
  const items = Array.isArray(payload?.items) ? payload.items : [];
  const english = payload?.language === 'en';
  const comments = items.map((item) => clip(item?.body, 400)).filter(Boolean);
  let body;
  if (comments.length === 1) body = comments[0];
  else body = comments.map((comment, index) => (index + 1) + '. ' + comment).join('  ');
  if (body.length > 280) body = body.slice(0, 279) + '…';
  let host = String(page.url || '').trim();
  try {
    const url = new URL(host);
    host = url.host + url.pathname;
  } catch { /* keep the raw address */ }
  const title = clip(page.title || host || (english ? 'Webpage' : '网页'), 160);
  const detail = clip((english ? items.length + ' annotation(s) · ' : items.length + ' 条批注 · ') + host, 220);
  return {
    label: english ? 'Web annotation' : '网页标注',
    title,
    detail,
    body: body || (english ? 'No comment' : '未填写批注'),
  };
}

function insertAnnotationDraft(inputActions, payload) {
  let text;
  let summary;
  try {
    text = formatAnnotations(payload);
    summary = buildQuoteSummary(payload);
  } catch {
    return false;
  }
  // Preferred: an atomic composer quote. The chat box shows only the compact summary;
  // the sent message carries the full structured prompt as a Markdown blockquote.
  if (typeof inputActions.insertQuote === 'function') {
    try {
      if (inputActions.insertQuote(text, summary) === true) return true;
    } catch { /* fall through to the plain-text path */ }
  }
  if (typeof inputActions.captureInsertion !== 'function' || typeof inputActions.insertText !== 'function') return false;
  const span = inputActions.captureInsertion();
  if (!Number.isInteger(span?.end) || span.end < 0) return false;
  // Legacy fallback for DSH versions without insertQuote: append after the selection.
  try {
    return inputActions.insertText('\n\n' + text + '\n', { ...span, start: span.end }) === true;
  } catch {
    return false;
  }
}

/**
 * Bridge one visible Electron webview to the active session's composer.
 * The guest runtime owns all annotations; this host only injects, polls, and
 * delivers one pending batch exactly once per page/session pair.
 */
export function createPagePinRuntime({
  current,
  session,
  owner,
  timers = globalThis,
  report = () => {},
  getDocument = () => globalThis.document,
  getNavigator = () => globalThis.navigator,
}) {
  const bindings = new Map();
  const touched = new Set();
  const receipts = new WeakMap();
  let stopped = false;
  let timer = 0;
  let busy = null;
  let status;
  let writeFailed = false;
  let lastUi = { active: false, menuOpen: false, editorMenuOpen: false, modalOpen: false, editorOpen: false, pending: false, pointerInside: false };
  const rememberUi = (result) => {
    if (result && result.ui && typeof result.ui === 'object') lastUi = result.ui;
  };

  const emit = (value) => {
    if (value !== status) {
      status = value;
      report(value);
    }
  };

  const disposeGuest = async (guest) => {
    try {
      await guest.executeJavaScript(
        '(function(){var a=globalThis[' + JSON.stringify(RUNTIME_KEY) + '];if(a&&a.owner===' + JSON.stringify(owner) + '&&typeof a.dispose==="function")a.dispose();})()'
      );
    } catch { /* closed or navigated */ }
  };

  const clearGuests = async () => {
    const guests = [...touched];
    touched.clear();
    await Promise.all(guests.map(disposeGuest));
  };

  const stillCurrent = (guest, url) => !stopped && current() === guest && guest.getURL() === url;

  function installCode(id) {
    const doc = getDocument();
    const nav = getNavigator();
    const language = detectLanguage(nav);
    const theme = readTheme(doc);
    const css = buildGuestCss(theme);
    const args = [owner, id, MESSAGES[language], css, theme.accentHex, language].map((value) => JSON.stringify(value)).join(',');
    return '(' + RUNTIME_SOURCE + ')(' + args + ')';
  }

  function checkCode(id, ack, hasComposer, failedWrite) {
    const sessionJson = JSON.stringify(id || null);
    const ackJson = JSON.stringify(ack || null);
    const infoJson = JSON.stringify({ hasComposer: !!hasComposer, writeFailed: !!failedWrite });
    return '(function(){var a=globalThis[' + JSON.stringify(RUNTIME_KEY) + '];'
      + 'if(a&&a.version===1&&a.owner===' + JSON.stringify(owner) + '){return a.poll(' + sessionJson + ',' + ackJson + ',' + infoJson + ');}'
      + 'if(a&&typeof a.dispose==="function"){try{a.dispose();}catch(e){}}'
      + 'return {install:true};})()';
  }

  async function step() {
    if (stopped) return;
    const guest = current();
    if (!guest) { emit('no-browser'); return; }
    let url;
    try { url = guest.getURL(); } catch { emit('no-browser'); return; }
    if (!/^https?:\/\//i.test(url || '')) { emit('no-browser'); return; }
    const id = session();
    const binding = id ? bindings.get(id) : undefined;
    const receipt = receipts.get(guest);
    if (receipt && receipt.url !== url) receipts.delete(guest);
    const ack = receipt && receipt.url === url && receipt.sessionId === id ? receipt.id : null;
    const result = await guest.executeJavaScript(checkCode(id, ack, !!binding, writeFailed));
    rememberUi(result);
    if (!stillCurrent(guest, url)) return;
    if (result && result.install) {
      if (!id) { emit('no-session'); return; }
      writeFailed = false;
      touched.add(guest);
      const installed = await guest.executeJavaScript(installCode(id));
      if (stopped) { await disposeGuest(guest); return; }
      if (!stillCurrent(guest, url)) return;
      if (installed && installed.conflict) { emit('conflict'); return; }
      emit('ready');
      return;
    }
    if (!result) return;
    if (result.dead) { emit('error'); return; }
    if (result.sent) { receipts.delete(guest); writeFailed = false; emit('sent'); return; }
    if (result.blocked) { emit('other-session'); return; }
    if (result.pending) {
      if (!id || !binding || result.pending.sessionId !== id) { writeFailed = false; emit('busy'); return; }
      if (insertAnnotationDraft(binding.inputActions, result.pending)) {
        writeFailed = false;
        receipts.set(guest, { id: result.pending.id, url, sessionId: id });
        emit('inserted');
      } else {
        writeFailed = true;
        emit('busy');
      }
      return;
    }
    writeFailed = false;
    emit('ready');
  }

  const hostWindow = typeof globalThis.window !== 'undefined' && typeof globalThis.window.addEventListener === 'function'
    ? globalThis.window : null;

  /**
   * If the pointer is over the browser page but keyboard focus is still in the DSH
   * composer (or elsewhere), forward mode-level shortcuts to the page runtime. This
   * is what makes Esc / Ctrl+Shift+. / editor Enter work after the mouse leaves and
   * re-enters the page without clicking.
   */
  function onHostKeyDown(event) {
    if (stopped || !hostWindow || !lastUi || !lastUi.pointerInside) return;
    const guest = current();
    if (!guest) return;
    const isEscape = event.key === 'Escape';
    const isEnter = event.key === 'Enter';
    const isToggle = (event.ctrlKey || event.metaKey) && event.shiftKey && (event.code === 'Period' || event.key === '>');
    if (!isEscape && !isEnter && !isToggle) return;
    if (isEscape && !(lastUi.active || lastUi.menuOpen || lastUi.editorMenuOpen || lastUi.modalOpen)) return;
    if (isEnter && !(lastUi.editorOpen && !lastUi.modalOpen && !lastUi.menuOpen && !lastUi.editorMenuOpen)) return;
    event.preventDefault();
    event.stopPropagation();
    const args = [event.key, event.code, !!event.ctrlKey, !!event.shiftKey, !!event.metaKey, !!event.altKey];
    const script = '(function(){var a=globalThis[' + JSON.stringify(RUNTIME_KEY) + '];'
      + 'if(a&&typeof a.handleKey==="function")return a.handleKey(' + args.map((value) => JSON.stringify(value)).join(',') + ');'
      + 'return false;})()';
    guest.executeJavaScript(script).catch(() => {});
  }

  if (hostWindow) hostWindow.addEventListener('keydown', onHostKeyDown, true);

  async function tick() {
    if (stopped || busy) return;
    busy = step().catch(() => emit('error'));
    try {
      await busy;
    } finally {
      busy = null;
      if (!stopped) timer = timers.setTimeout(tick, POLL_MS);
    }
  }

  timer = timers.setTimeout(tick, 0);

  return {
    bind(id, inputActions) {
      const canQuote = typeof inputActions?.insertQuote === 'function';
      const canText = typeof inputActions?.captureInsertion === 'function' && typeof inputActions?.insertText === 'function';
      if (!id || (!canQuote && !canText)) return () => {};
      const binding = { inputActions };
      bindings.set(id, binding);
      return () => {
        if (bindings.get(id) === binding) bindings.delete(id);
      };
    },
    async dispose() {
      stopped = true;
      if (hostWindow) hostWindow.removeEventListener('keydown', onHostKeyDown, true);
      timers.clearTimeout(timer);
      if (busy) await busy;
      bindings.clear();
      await clearGuests();
    },
    getStatus() { return status; },
  };
}

function plugin(React) {
  return {
    inject: ['slots', 'sessions'],
    apply(ctx) {
      let runtime;
      ctx.effect(() => {
        let owner;
        try {
          owner = globalThis.crypto.randomUUID();
        } catch {
          owner = 'pagepin-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
        }
        runtime = createPagePinRuntime({
          current: () => visibleGuest(document),
          session: () => activeSession(ctx.sessions.list),
          owner,
          getNavigator: () => {
            let dshLocale = '';
            try {
              const snapshot = ctx.get('locale')?.getSnapshot?.();
              if (typeof snapshot === 'string') dshLocale = snapshot;
              else if (snapshot && typeof snapshot === 'object') dshLocale = snapshot.locale || snapshot.id || snapshot.language || snapshot.current || '';
            } catch { /* optional service */ }
            const nav = globalThis.navigator || {};
            return { language: dshLocale || nav.language, languages: nav.languages };
          },
          report: (value) => {
            try { console.debug('[pagepin]', value); } catch { /* ignore */ }
          },
        });
        return () => runtime.dispose();
      }, 'dsh-pagepin.runtime');

      function PagePinDraftBinding({ sessionId, inputActions }) {
        React.useEffect(() => runtime?.bind(sessionId, inputActions), [sessionId, inputActions]);
        return null;
      }

      ctx.effect(() => ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
        name: 'conversation.input.right', id: 'dsh-pagepin', order: 96,
      }, PagePinDraftBinding)), 'dsh-pagepin.binding');
    },
  };
}

if (typeof window !== 'undefined' && window.__ModuleLoader__ && typeof window.__ModuleLoader__.load === 'function') {
  window.__ModuleLoader__.load({
    id: 'dsh-pagepin',
    factory(require) {
      return plugin(require('react'));
    },
  });
}
