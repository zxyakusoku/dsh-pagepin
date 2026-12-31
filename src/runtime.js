/**
 * In-page annotation runtime for DSH's built-in sidebar browser.
 *
 * This function is serialized with Function.prototype.toString() and executed inside
 * the guest page through <webview>.executeJavaScript(). It must stay fully
 * self-contained: no imports, no closures over host values, no DOM APIs from the host.
 *
 * The visual model follows Codex desktop's browser annotation mode:
 * hover outline + element metadata, click/drag/text anchors, numbered markers,
 * floating annotation toolbar, hold-Space to temporarily use the page, pending
 * batch sent to the chat composer, and discard confirmation on exit.
 */
export function installPagePinRuntime(owner, initialSessionId, messages, css, accent, language) {
  var KEY = '__pagePinRuntimeV1';
  var existing = globalThis[KEY];
  if (existing && existing.version === 1 && existing.owner === owner) return existing;
  if (existing && typeof existing.dispose === 'function') {
    try { existing.dispose(); } catch (e) { /* stale runtime */ }
  }

  var doc = document;
  var win = window;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var MAX_ANNOTATIONS = 30;
  var dead = false;
  var active = false;
  var suspended = false;
  var blocked = false;
  var hiddenMarkers = false;
  var annotations = [];
  var editingId = null;
  var draft = null;
  var pending = null;
  var pendingAnnotation = null;
  var pendingExitAfter = false;
  var pendingSince = 0;
  var hasComposer = true;
  var writeFailed = false;
  var lastSessionId = initialSessionId || '';
  var contextSession = initialSessionId || '';
  var hover = null;
  var drag = null;
  var markerEls = new Map();
  var draftMarker = null;
  var coachShown = false;
  var toastTimer = 0;
  var layoutRaf = 0;
  var toolbarPos = null;
  var modalOpen = false;
  var modalReturnFocus = null;
  var modalDiscard = null;
  var menuOpen = false;
  var menuTarget = null;
  var editorMenuOpen = false;
  var editorMenuBtn = null;
  var pointerInside = false;
  var lang = language === 'en' ? 'en' : 'zh';
  var msg = messages && typeof messages === 'object' ? messages : {};

  function m(key, vars) {
    var text = typeof msg[key] === 'string' ? msg[key] : key;
    if (vars) {
      Object.keys(vars).forEach(function (name) {
        text = text.split('{' + name + '}').join(String(vars[name]));
      });
    }
    return text;
  }

  function make(tag, cls) {
    var node = doc.createElement(tag);
    if (cls) node.className = cls;
    return node;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function round(value) {
    return Math.round(value * 10) / 10;
  }

  function inside(event) {
    if (!event || typeof event.composedPath !== 'function') return false;
    return event.composedPath().indexOf(host) !== -1;
  }

  function isEditable(target) {
    if (!target || target.nodeType !== 1) return false;
    var tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'OPTION') return true;
    return !!target.isContentEditable;
  }

  function genId() {
    try {
      if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') return 'a_' + globalThis.crypto.randomUUID();
    } catch (e) { /* fall through */ }
    var rnd = '';
    try {
      var arr = new Uint32Array(4);
      globalThis.crypto.getRandomValues(arr);
      for (var i = 0; i < arr.length; i++) rnd += arr[i].toString(16).padStart(8, '0');
    } catch (e2) {
      rnd = String(Date.now()) + Math.random().toString(16).slice(2);
    }
    return 'a_' + rnd;
  }

  function pageUrl() {
    try {
      var u = new URL(location.href);
      var keys = [];
      u.searchParams.forEach(function (_v, k) { keys.push(k); });
      keys.forEach(function (key) {
        if (/token|secret|pass|auth|code|key|session/i.test(key)) u.searchParams.set(key, '[redacted]');
      });
      u.username = '';
      u.password = '';
      if (/token|secret|password|access_token|id_token/i.test(u.hash)) u.hash = '#[redacted]';
      return u.href.slice(0, 2000);
    } catch (e) {
      return String(location.href || '').slice(0, 2000);
    }
  }

  function pageInfo() {
    return {
      url: pageUrl(),
      title: String(doc.title || '').slice(0, 240),
      viewport: { width: Math.round(win.innerWidth), height: Math.round(win.innerHeight) },
      scroll: { x: Math.round(win.scrollX), y: Math.round(win.scrollY) },
    };
  }

  function icon(name, size) {
    var defs = {
      comment: [['path', 'M21 11.5a8.4 8.4 0 0 1-8.5 8.4 8.9 8.9 0 0 1-3.2-.6L4 21l1.6-4.1A8.1 8.1 0 0 1 4 11.5 8.4 8.4 0 0 1 12.5 3 8.4 8.4 0 0 1 21 11.5Z']],
      sparkle: [['path', 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z'], ['path', 'M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z']],
      sliders: [['path', 'M4 7h10M18 7h2M4 17h2M10 17h10'], ['circle', 16, 7, 2.2], ['circle', 8, 17, 2.2]],
      x: [['path', 'M6 6l12 12M18 6 6 18']],
      send: [['path', 'M5 12h14M13 6l6 6-6 6']],
      eye: [['path', 'M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z'], ['circle', 12, 12, 2.6]],
      eyeOff: [['path', 'M3 3l18 18'], ['path', 'M10.6 6.2A10.8 10.8 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.8M6.1 7.3A17.4 17.4 0 0 0 2 12s3.6 6 10 6a10.4 10.4 0 0 0 4.1-.8'], ['path', 'M9.9 9.9a3 3 0 0 0 4.2 4.2']],
      grip: [['circle', 9, 6, 1.2], ['circle', 15, 6, 1.2], ['circle', 9, 12, 1.2], ['circle', 15, 12, 1.2], ['circle', 9, 18, 1.2], ['circle', 15, 18, 1.2]],
      trash: [['path', 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3']],
      up: [['path', 'M12 19V5M6 11l6-6 6 6']],
    };
    var svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', String(size || 16));
    svg.setAttribute('height', String(size || 16));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    (defs[name] || []).forEach(function (part) {
      if (part[0] === 'path') {
        var p = doc.createElementNS(SVG_NS, 'path');
        p.setAttribute('d', part[1]);
        svg.appendChild(p);
      } else if (part[0] === 'circle') {
        var c = doc.createElementNS(SVG_NS, 'circle');
        c.setAttribute('cx', String(part[1]));
        c.setAttribute('cy', String(part[2]));
        c.setAttribute('r', String(part[3]));
        c.setAttribute('fill', 'currentColor');
        c.setAttribute('stroke', 'none');
        svg.appendChild(c);
      }
    });
    return svg;
  }

  // ---------------------------------------------------------------- DOM shell

  var host = doc.createElement('div');
  host.id = 'pagepin-host';
  host.setAttribute('data-pagepin', '1');
  host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2147483647!important;pointer-events:none!important;display:block!important;';
  var shadow = host.attachShadow({ mode: 'open' });
  var styleInjected = false;
  try {
    if (typeof CSSStyleSheet === 'function') {
      var sheet = new CSSStyleSheet();
      sheet.replaceSync(css || '');
      shadow.adoptedStyleSheets = [sheet];
      styleInjected = true;
    }
  } catch (e) { styleInjected = false; }
  if (!styleInjected) {
    var styleEl = doc.createElement('style');
    styleEl.textContent = css || '';
    shadow.appendChild(styleEl);
  }

  var root = make('div', 'pp-root');
  var blocker = make('div', 'pp-blocker');
  blocker.hidden = true;
  var hoverBox = make('div', 'pp-hover');
  hoverBox.hidden = true;
  var regionBox = make('div', 'pp-region');
  regionBox.hidden = true;
  var textLayer = make('div', 'pp-textsel');
  textLayer.hidden = true;
  var hlLayer = make('div', 'pp-hl-layer');
  hlLayer.hidden = true;
  var markers = make('div', 'pp-markers');
  markers.hidden = true;
  var meta = make('div', 'pp-meta');
  meta.hidden = true;
  var toolbar = make('div', 'pp-toolbar');
  toolbar.hidden = true;
  toolbar.setAttribute('role', 'toolbar');
  toolbar.setAttribute('aria-label', m('annotating'));
  var editor = make('div', 'pp-editor');
  editor.hidden = true;
  editor.setAttribute('role', 'dialog');
  var editorMenu = make('div', 'pp-editor-menu');
  editorMenu.hidden = true;
  editorMenu.setAttribute('role', 'menu');
  var modalLayer = make('div', 'pp-modal-layer');
  modalLayer.hidden = true;
  var modal = make('div', 'pp-modal');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'pp-modal-title');
  modal.setAttribute('aria-describedby', 'pp-modal-desc');
  var modalTitle = make('div', 'pp-modal-title');
  modalTitle.id = 'pp-modal-title';
  var modalDesc = make('div', 'pp-modal-desc');
  modalDesc.id = 'pp-modal-desc';
  var modalActions = make('div', 'pp-modal-actions');
  var keepBtn = make('button', 'pp-btn');
  keepBtn.type = 'button';
  var discardBtn = make('button', 'pp-btn pp-btn-danger');
  discardBtn.type = 'button';
  modalActions.appendChild(keepBtn);
  modalActions.appendChild(discardBtn);
  modal.appendChild(modalTitle);
  modal.appendChild(modalDesc);
  modal.appendChild(modalActions);
  modalLayer.appendChild(modal);
  var menuLayer = make('div', 'pp-menu-layer');
  menuLayer.hidden = true;
  var menu = make('div', 'pp-menu');
  menu.setAttribute('role', 'menu');
  var menuAskBtn = make('button', 'pp-menu-item');
  menuAskBtn.type = 'button';
  menuAskBtn.setAttribute('role', 'menuitem');
  var menuAskIcon = make('span', 'pp-menu-icon');
  menuAskIcon.appendChild(icon('sparkle', 15));
  var menuAskLabel = make('span');
  menuAskLabel.textContent = m('askAgent');
  menuAskBtn.appendChild(menuAskIcon);
  menuAskBtn.appendChild(menuAskLabel);
  var menuAnnotateBtn = make('button', 'pp-menu-item');
  menuAnnotateBtn.type = 'button';
  menuAnnotateBtn.setAttribute('role', 'menuitem');
  var menuAnnotateIcon = make('span', 'pp-menu-icon');
  menuAnnotateIcon.appendChild(icon('comment', 15));
  var menuAnnotateLabel = make('span');
  menuAnnotateLabel.textContent = m('annotate');
  menuAnnotateBtn.appendChild(menuAnnotateIcon);
  menuAnnotateBtn.appendChild(menuAnnotateLabel);
  var menuSep = make('div', 'pp-menu-sep');
  var menuHintEl = make('div', 'pp-menu-hint');
  menuHintEl.textContent = m('menuHint');
  menu.appendChild(menuAskBtn);
  menu.appendChild(menuAnnotateBtn);
  menu.appendChild(menuSep);
  menu.appendChild(menuHintEl);
  menuLayer.appendChild(menu);
  var toast = make('div', 'pp-toast');
  toast.hidden = true;
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');

  // Toolbar children
  var grip = make('button', 'pp-grip');
  grip.type = 'button';
  grip.title = m('moveToolbar');
  grip.setAttribute('aria-label', m('moveToolbar'));
  grip.appendChild(icon('grip', 16));
  var status = make('span', 'pp-status');
  var statusDot = make('span', 'pp-dot');
  var statusText = make('span');
  statusText.textContent = m('annotating');
  var countEl = make('span', 'pp-count');
  countEl.hidden = true;
  status.appendChild(statusDot);
  status.appendChild(statusText);
  status.appendChild(countEl);
  var hintEl = make('span', 'pp-hint');
  hintEl.textContent = m('hint');
  var warnEl = make('span', 'pp-warn');
  warnEl.hidden = true;
  var actions = make('div', 'pp-toolbar-actions');
  var hideBtn = make('button', 'pp-icon-btn');
  hideBtn.type = 'button';
  hideBtn.appendChild(icon('eye', 16));
  var sendBtn = make('button', 'pp-btn pp-btn-primary');
  sendBtn.type = 'button';
  sendBtn.textContent = m('send');
  var cancelSendBtn = make('button', 'pp-btn pp-btn-ghost');
  cancelSendBtn.type = 'button';
  cancelSendBtn.textContent = m('cancelSend');
  cancelSendBtn.hidden = true;
  var exitBtn = make('button', 'pp-icon-btn');
  exitBtn.type = 'button';
  exitBtn.title = m('exit');
  exitBtn.setAttribute('aria-label', m('exit'));
  exitBtn.appendChild(icon('x', 16));
  actions.appendChild(hideBtn);
  actions.appendChild(sendBtn);
  actions.appendChild(cancelSendBtn);
  actions.appendChild(exitBtn);
  toolbar.appendChild(grip);
  toolbar.appendChild(status);
  toolbar.appendChild(hintEl);
  toolbar.appendChild(warnEl);
  toolbar.appendChild(actions);

  root.appendChild(blocker);
  root.appendChild(hoverBox);
  root.appendChild(regionBox);
  root.appendChild(textLayer);
  root.appendChild(hlLayer);
  root.appendChild(markers);
  root.appendChild(meta);
  root.appendChild(toolbar);
  root.appendChild(editor);
  root.appendChild(editorMenu);
  root.appendChild(modalLayer);
  root.appendChild(menuLayer);
  root.appendChild(toast);
  shadow.appendChild(root);

  // Keep UI events inside the overlay; the page must not receive clicks/keys from our chrome.
  // Wheel over the blocker is the exception: it must reach the page so the document can
  // scroll while annotation mode is active. Wheel over our own chrome stays contained.
  ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'pointermove', 'contextmenu', 'wheel', 'keydown', 'keyup', 'keypress', 'input', 'change', 'touchstart', 'touchend'].forEach(function (type) {
    shadow.addEventListener(type, function (event) {
      if (!inside(event)) return;
      if (type === 'wheel' && event.composedPath && event.composedPath()[0] === blocker) return;
      event.stopPropagation();
    }, false);
  });

  // -------------------------------------------------------------- geometry/helpers

  function setRect(node, rect) {
    node.style.left = round(rect.left) + 'px';
    node.style.top = round(rect.top) + 'px';
    node.style.width = Math.max(0, round(rect.width)) + 'px';
    node.style.height = Math.max(0, round(rect.height)) + 'px';
  }

  function normalizeRect(a, b) {
    var left = Math.min(a.x, b.x);
    var top = Math.min(a.y, b.y);
    var right = Math.max(a.x, b.x);
    var bottom = Math.max(a.y, b.y);
    left = clamp(left, 0, win.innerWidth);
    top = clamp(top, 0, win.innerHeight);
    right = clamp(right, 0, win.innerWidth);
    bottom = clamp(bottom, 0, win.innerHeight);
    return { left: left, top: top, width: right - left, height: bottom - top };
  }

  function roundRect(rect) {
    return { x: round(rect.x), y: round(rect.y), width: round(rect.width), height: round(rect.height) };
  }

  function viewportRect(rect) {
    return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
  }

  function pageRectOf(rect) {
    return { x: rect.left + win.scrollX, y: rect.top + win.scrollY, width: rect.width, height: rect.height };
  }

  function rangeRects(range) {
    var list = [];
    try {
      var raw = range.getClientRects();
      for (var i = 0; i < raw.length; i++) {
        var r = raw[i];
        if (r.width > 0 && r.height > 0) list.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height });
      }
    } catch (e) { /* detached range */ }
    return list;
  }

  function rectsUnion(rects) {
    if (!rects || !rects.length) return null;
    var left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    rects.forEach(function (r) {
      left = Math.min(left, r.left);
      top = Math.min(top, r.top);
      right = Math.max(right, r.right);
      bottom = Math.max(bottom, r.bottom);
    });
    return { left: left, top: top, width: right - left, height: bottom - top, right: right, bottom: bottom };
  }

  function inViewport(rect) {
    return !!rect && rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.bottom > 0 && rect.left < win.innerWidth && rect.top < win.innerHeight;
  }

  function deepElementAt(x, y) {
    var list;
    try { list = doc.elementsFromPoint(x, y); } catch (e) { list = []; }
    var target = null;
    for (var i = 0; i < list.length; i++) {
      var node = list[i];
      if (node === host || node === root || host.contains(node)) continue;
      target = node;
      break;
    }
    for (var d = 0; target && target.shadowRoot && d < 8; d++) {
      var inner = null;
      try { inner = target.shadowRoot.elementFromPoint(x, y); } catch (e) { inner = null; }
      if (!inner || inner === target) break;
      target = inner;
    }
    return target;
  }

  function normalizeTarget(el) {
    if (!el || el.nodeType !== 1) return null;
    if (el === doc.documentElement || el === doc.body || el === host || host.contains(el)) return null;
    var annot = null;
    try { annot = el.closest('[oai-annotatable], [data-annotatable]'); } catch (e) { annot = null; }
    if (annot && annot !== doc.body && annot !== doc.documentElement && !host.contains(annot)) return annot;
    if (el.namespaceURI === SVG_NS || (el.closest && el.closest('svg'))) {
      var interactive = el.closest('button, a, [role="button"], [role="link"], label');
      if (interactive && interactive !== doc.body && !host.contains(interactive)) return interactive;
    }
    return el;
  }

  function isTextCandidate(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.closest && el.closest('input, textarea, select, option, button, a, [role="button"], [role="link"], [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]')) return false;
    var style = win.getComputedStyle(el);
    if (style.userSelect === 'none' || style.webkitUserSelect === 'none') return false;
    var text = (el.innerText || el.textContent || '').trim();
    return text.length > 0;
  }

  function caretRangeAt(x, y) {
    // The full-screen blocker sits above the page, so hit-testing would otherwise
    // resolve the caret against the overlay/host. Let the point fall through briefly.
    var prev = blocker.style.pointerEvents;
    blocker.style.pointerEvents = 'none';
    try {
      if (typeof doc.caretRangeFromPoint === 'function') {
        var range = doc.caretRangeFromPoint(x, y);
        if (range) return range;
      }
      if (typeof doc.caretPositionFromPoint === 'function') {
        var pos = doc.caretPositionFromPoint(x, y);
        if (pos && pos.offsetNode) {
          var r = doc.createRange();
          r.setStart(pos.offsetNode, pos.offset);
          r.collapse(true);
          return r;
        }
      }
    } catch (e) { /* outside text */ } finally {
      blocker.style.pointerEvents = prev;
    }
    return null;
  }

  function rangeFromCarets(a, b) {
    if (!a || !b) return null;
    try {
      var range = doc.createRange();
      var order = 0;
      if (a.startContainer !== b.startContainer) {
        var pos = a.startContainer.compareDocumentPosition(b.startContainer);
        order = (pos & 4) ? -1 : 1;
      } else {
        order = a.startOffset - b.startOffset;
      }
      if (order <= 0) {
        range.setStart(a.startContainer, a.startOffset);
        range.setEnd(b.startContainer, b.startOffset);
      } else {
        range.setStart(b.startContainer, b.startOffset);
        range.setEnd(a.startContainer, a.startOffset);
      }
      return range;
    } catch (e) { return null; }
  }

  function cssEscape(value) {
    if (globalThis.CSS && typeof globalThis.CSS.escape === 'function') return globalThis.CSS.escape(value);
    return String(value).replace(/[^a-zA-Z0-9_-]/g, function (ch) { return '\\' + ch; });
  }

  function isUniqueSelector(selector) {
    try { return doc.querySelectorAll(selector).length === 1; } catch (e) { return false; }
  }

  function uniqueSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    var rootNode = el.getRootNode ? el.getRootNode() : doc;
    var scope = rootNode && rootNode.querySelectorAll ? rootNode : doc;
    try {
      if (el.id) {
        var idSel = '#' + cssEscape(el.id);
        if (scope.querySelectorAll(idSel).length === 1) return idSel;
      }
    } catch (e) { /* fall through */ }
    var stableAttrs = ['data-testid', 'data-test', 'data-qa', 'data-cy', 'aria-label', 'name'];
    for (var a = 0; a < stableAttrs.length; a++) {
      var attr = stableAttrs[a];
      var value = el.getAttribute && el.getAttribute(attr);
      if (value && value.length <= 80 && !/[\n\r]/.test(value)) {
        var attrSel = el.localName + '[' + attr + '="' + value.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"]';
        try { if (scope.querySelectorAll(attrSel).length === 1) return attrSel; } catch (e) { /* ignore */ }
      }
    }
    var parts = [];
    var current = el;
    for (var depth = 0; current && current.nodeType === 1 && depth < 8; depth++) {
      var part = current.localName || 'div';
      var parent = current.parentElement;
      if (current !== el && current.id) {
        var pid = '#' + cssEscape(current.id);
        try { if (scope.querySelectorAll(pid).length === 1) { parts.unshift(pid); break; } } catch (e) { /* ignore */ }
      }
      var classes = [];
      if (current.classList) {
        for (var c = 0; c < current.classList.length && classes.length < 2; c++) {
          var cls = current.classList[c];
          if (cls && cls.length <= 40 && !/^[0-9]/.test(cls) && !/[a-f0-9]{8,}/i.test(cls)) classes.push('.' + cssEscape(cls));
        }
      }
      part += classes.join('');
      if (parent) {
        var same = 0, index = 0;
        for (var s = 0; s < parent.children.length; s++) {
          if (parent.children[s].localName === current.localName) {
            same++;
            if (parent.children[s] === current) index = same;
          }
        }
        if (same > 1) part += ':nth-of-type(' + index + ')';
      }
      parts.unshift(part);
      var candidate = parts.join(' > ');
      if (isUniqueSelector(candidate)) return candidate;
      current = parent;
    }
    var fallback = parts.join(' > ');
    if (fallback && isUniqueSelector(fallback)) return fallback;
    // Last resort: full nth-of-type path from body.
    var chain = [];
    var node = el;
    while (node && node.nodeType === 1 && node !== doc.documentElement) {
      var tag = node.localName || 'div';
      var siblings = node.parentElement ? Array.prototype.filter.call(node.parentElement.children, function (child) { return child.localName === node.localName; }) : [node];
      var idx = siblings.indexOf(node) + 1;
      chain.unshift(tag + (siblings.length > 1 ? ':nth-of-type(' + idx + ')' : ''));
      node = node.parentElement;
    }
    var full = chain.join(' > ');
    return full || (el.localName || 'div');
  }

  function xpathOf(el) {
    if (!el || el.nodeType !== 1) return '';
    var parts = [];
    var node = el;
    while (node && node.nodeType === 1) {
      var tag = node.localName || 'div';
      var idx = 1;
      var sibling = node.previousElementSibling;
      while (sibling) {
        if (sibling.localName === node.localName) idx++;
        sibling = sibling.previousElementSibling;
      }
      parts.unshift(tag + '[' + idx + ']');
      if (node === doc.documentElement) break;
      if (!node.parentElement && node.parentNode && node.parentNode.host) {
        parts.unshift('>>>');
        node = node.parentNode.host;
      } else {
        node = node.parentElement;
      }
    }
    return '/' + parts.join('/');
  }

  function implicitRole(el) {
    var tag = (el.localName || '').toLowerCase();
    if (el.getAttribute) {
      var explicit = el.getAttribute('role');
      if (explicit) return explicit.trim().slice(0, 60);
    }
    if (tag === 'a' && el.hasAttribute('href')) return 'link';
    if (tag === 'button' || tag === 'summary') return 'button';
    if (tag === 'input') {
      var type = (el.getAttribute('type') || 'text').toLowerCase();
      if (type === 'checkbox' || type === 'radio') return type;
      if (type === 'button' || type === 'submit' || type === 'reset') return 'button';
      if (type === 'range') return 'slider';
      return 'textbox';
    }
    if (tag === 'textarea') return 'textbox';
    if (tag === 'select') return 'combobox';
    if (tag === 'img') return 'img';
    if (tag === 'nav') return 'navigation';
    if (tag === 'main') return 'main';
    if (tag === 'header') return 'banner';
    if (tag === 'footer') return 'contentinfo';
    if (/^h[1-6]$/.test(tag)) return 'heading';
    if (tag === 'ul' || tag === 'ol') return 'list';
    if (tag === 'li') return 'listitem';
    if (tag === 'table') return 'table';
    if (tag === 'form') return 'form';
    if (tag === 'dialog') return 'dialog';
    return tag;
  }

  function immediateText(el) {
    if (!el) return '';
    if (el.matches && el.matches('input, textarea, select')) {
      return String(el.getAttribute('placeholder') || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    }
    var clone;
    try { clone = el.cloneNode(true); } catch (e) { clone = null; }
    if (!clone) return String(el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    var strip = clone.querySelectorAll ? clone.querySelectorAll('script, style, noscript, template, input, textarea, select, [contenteditable]') : [];
    for (var i = 0; i < strip.length; i++) {
      if (strip[i].parentNode) strip[i].parentNode.removeChild(strip[i]);
    }
    return String(clone.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  }

  function elementName(el) {
    if (!el || !el.getAttribute) return '';
    var attrs = ['aria-label', 'alt', 'title', 'placeholder'];
    for (var i = 0; i < attrs.length; i++) {
      var v = el.getAttribute(attrs[i]);
      if (v && v.trim()) return v.trim().slice(0, 200);
    }
    var text = immediateText(el);
    if (text) return text.slice(0, 120);
    return (el.localName || 'element').toLowerCase();
  }

  function outerHtml(el) {
    try {
      var html = el.outerHTML || '';
      return html.replace(/\s+/g, ' ').trim().slice(0, 800);
    } catch (e) { return ''; }
  }

  function computedMeta(el) {
    var cs = win.getComputedStyle(el);
    var rect = el.getBoundingClientRect();
    return {
      tag: (el.localName || 'element').toLowerCase(),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      color: cs.color || '',
      backgroundColor: cs.backgroundColor || '',
      fontFamily: cs.fontFamily || '',
      fontSize: cs.fontSize || '',
      fontWeight: cs.fontWeight || '',
      lineHeight: cs.lineHeight || '',
      font: [cs.fontSize, cs.fontWeight, cs.fontFamily].filter(Boolean).join(' ').slice(0, 240),
      borderRadius: cs.borderRadius || '',
      display: cs.display || '',
      position: cs.position || '',
      role: implicitRole(el),
      name: elementName(el),
    };
  }

  function buildElementAnchor(el) {
    var rect = el.getBoundingClientRect();
    var cs = win.getComputedStyle(el);
    var anchor = {
      kind: 'element',
      pageUrl: pageUrl(),
      title: String(doc.title || '').slice(0, 240),
      selector: uniqueSelector(el),
      xpath: xpathOf(el),
      tag: (el.localName || 'element').toLowerCase(),
      role: implicitRole(el),
      name: elementName(el),
      text: immediateText(el),
      html: outerHtml(el),
      metadata: computedMeta(el),
      rect: roundRect(viewportRect(rect)),
      pageRect: roundRect(pageRectOf(rect)),
      isFixed: cs.position === 'fixed' || cs.position === 'sticky',
    };
    try { Object.defineProperty(anchor, '_el', { value: el, writable: true, enumerable: false, configurable: true }); } catch (e) { /* ignore */ }
    return anchor;
  }

  function buildRegionAnchor(rect, centerX, centerY) {
    var centerEl = normalizeTarget(deepElementAt(centerX, centerY));
    var nearby = centerEl ? immediateText(centerEl) : '';
    return {
      kind: 'region',
      pageUrl: pageUrl(),
      title: String(doc.title || '').slice(0, 240),
      selector: centerEl ? uniqueSelector(centerEl) : '',
      tag: centerEl ? (centerEl.localName || 'element').toLowerCase() : '',
      role: centerEl ? implicitRole(centerEl) : '',
      name: centerEl ? elementName(centerEl) : '',
      nearbyText: nearby.slice(0, 400),
      rect: roundRect(viewportRect(rect)),
      pageRect: roundRect(pageRectOf(rect)),
      isFixed: false,
    };
  }

  function textContainerFor(range) {
    var node = range.commonAncestorContainer;
    var el = node.nodeType === 1 ? node : node.parentElement;
    if (!el) return doc.body;
    while (el && el !== doc.body && el !== doc.documentElement) {
      var display = '';
      try { display = win.getComputedStyle(el).display || ''; } catch (e) { display = ''; }
      if (display && display.indexOf('inline') !== 0) return el;
      if (/^(P|LI|H1|H2|H3|H4|H5|H6|TD|TH|BLOCKQUOTE|FIGCAPTION|LABEL|BUTTON|A|DIV|SECTION|ARTICLE|HEADER|FOOTER|MAIN|ASIDE|PRE|CODE)$/.test(el.tagName)) return el;
      el = el.parentElement;
    }
    return el || doc.body;
  }

  function buildTextAnchor(range) {
    var selectedText = String(range.toString() || '').replace(/\u00a0/g, ' ').trim().slice(0, 600);
    if (!selectedText) return null;
    var rects = rangeRects(range);
    var union = rectsUnion(rects);
    if (!union) return null;
    var container = textContainerFor(range);
    var cs = win.getComputedStyle(container);
    var context = String(container.innerText || container.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 600);
    var anchor = {
      kind: 'text',
      pageUrl: pageUrl(),
      title: String(doc.title || '').slice(0, 240),
      selectedText: selectedText,
      context: context,
      selector: uniqueSelector(container),
      xpath: xpathOf(container),
      tag: (container.localName || 'element').toLowerCase(),
      role: implicitRole(container),
      name: elementName(container),
      rect: roundRect(viewportRect(union)),
      pageRect: roundRect(pageRectOf(union)),
      selectionRects: rects.map(function (r) { return roundRect(viewportRect(r)); }),
      isFixed: cs.position === 'fixed' || cs.position === 'sticky',
    };
    try { Object.defineProperty(anchor, '_range', { value: range.cloneRange(), writable: true, enumerable: false, configurable: true }); } catch (e) { /* ignore */ }
    return anchor;
  }

  function findTextRange(anchor) {
    var quote = String(anchor.selectedText || '').trim();
    if (!quote) return null;
    var roots = [];
    if (anchor.selector) {
      try { var container = doc.querySelector(anchor.selector); if (container) roots.push(container); } catch (e) { /* ignore */ }
    }
    if (doc.body) roots.push(doc.body);
    for (var r = 0; r < roots.length; r++) {
      var rootNode = roots[r];
      if (!rootNode) continue;
      var nodes = [];
      var text = '';
      var walker = doc.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT, {
        acceptNode: function (node) {
          if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          var parent = node.parentElement;
          if (!parent || host.contains(parent)) return NodeFilter.FILTER_REJECT;
          if (parent.closest && parent.closest('script, style, noscript, template, [contenteditable]')) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      });
      var current;
      while ((current = walker.nextNode())) {
        nodes.push({ node: current, start: text.length });
        text += current.nodeValue;
        if (text.length > 300000) break;
      }
      var index = text.indexOf(quote);
      if (index === -1) continue;
      var endIndex = index + quote.length;
      var startNode = null, startOffset = 0, endNode = null, endOffset = 0;
      for (var n = 0; n < nodes.length; n++) {
        var entry = nodes[n];
        var end = entry.start + entry.node.nodeValue.length;
        if (!startNode && index >= entry.start && index <= end) {
          startNode = entry.node;
          startOffset = index - entry.start;
        }
        if (endIndex >= entry.start && endIndex <= end) {
          endNode = entry.node;
          endOffset = endIndex - entry.start;
          break;
        }
      }
      if (startNode && endNode) {
        try {
          var range = doc.createRange();
          range.setStart(startNode, startOffset);
          range.setEnd(endNode, endOffset);
          return range;
        } catch (e) { /* try next root */ }
      }
    }
    return null;
  }

  function rectsForAnchor(anchor) {
    if (!anchor) return [];
    if (anchor.kind === 'region') {
      var pr = anchor.pageRect || anchor.rect;
      if (!pr) return [];
      var rect = { left: pr.x - win.scrollX, top: pr.y - win.scrollY, width: pr.width, height: pr.height, right: pr.x - win.scrollX + pr.width, bottom: pr.y - win.scrollY + pr.height };
      return [rect];
    }
    if (anchor.kind === 'text') {
      var range = anchor._range;
      if (range && range.startContainer && range.startContainer.isConnected) {
        var rr = rangeRects(range);
        if (rr.length) return rr;
      }
      range = findTextRange(anchor);
      if (range) {
        try { Object.defineProperty(anchor, '_range', { value: range, writable: true, enumerable: false, configurable: true }); } catch (e) { /* ignore */ }
        var found = rangeRects(range);
        if (found.length) return found;
      }
    } else {
      var el = anchor._el;
      if (el && el.isConnected) {
        var r = el.getBoundingClientRect();
        if (r.width > 0 || r.height > 0) return [r];
      }
      if (anchor.selector) {
        try { el = doc.querySelector(anchor.selector); } catch (e) { el = null; }
        if (el) {
          try { Object.defineProperty(anchor, '_el', { value: el, writable: true, enumerable: false, configurable: true }); } catch (e2) { /* ignore */ }
          var rect2 = el.getBoundingClientRect();
          if (rect2.width > 0 || rect2.height > 0) return [rect2];
        }
      }
    }
    var pageRect = anchor.pageRect;
    if (pageRect) {
      var left = pageRect.x - win.scrollX;
      var top = pageRect.y - win.scrollY;
      return [{ left: left, top: top, width: pageRect.width, height: pageRect.height, right: left + pageRect.width, bottom: top + pageRect.height }];
    }
    if (anchor.rect) {
      var rect3 = anchor.rect;
      return [{ left: rect3.x, top: rect3.y, width: rect3.width, height: rect3.height, right: rect3.x + rect3.width, bottom: rect3.y + rect3.height }];
    }
    return [];
  }

  // --------------------------------------------------------------- UI feedback

  function hideToast() {
    if (toastTimer) { win.clearTimeout(toastTimer); toastTimer = 0; }
    toast.hidden = true;
  }

  function showToast(text, ms) {
    if (dead) return;
    if (toastTimer) win.clearTimeout(toastTimer);
    toast.textContent = text;
    toast.hidden = false;
    toastTimer = win.setTimeout(function () { toast.hidden = true; toastTimer = 0; }, ms || 2400);
  }

  function clearPageSelection() {
    try {
      var selection = win.getSelection && win.getSelection();
      if (selection && selection.removeAllRanges) selection.removeAllRanges();
    } catch (e) { /* ignore */ }
  }

  function hideHover() {
    hover = null;
    hoverBox.hidden = true;
    meta.hidden = true;
    meta.replaceChildren();
    if (active && !suspended && !drag) setCursor(false);
  }

  function setCursor(textMode) {
    if (!active || suspended) {
      blocker.style.cursor = '';
      return;
    }
    // No floating comment-bubble cursor: a plain crosshair (or text I-beam) keeps
    // the target pin as the only blue marker on the page, like Codex's pin.
    blocker.style.cursor = textMode ? 'text' : 'crosshair';
  }

  function hideRegionBox() {
    regionBox.hidden = true;
  }

  function hideTextSelection() {
    textLayer.hidden = true;
    textLayer.replaceChildren();
  }

  function hideHighlight() {
    hlLayer.replaceChildren();
    hlLayer.hidden = true;
  }

  function showHighlight(rects, kind) {
    hlLayer.replaceChildren();
    var shown = 0;
    (rects || []).forEach(function (rect) {
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      var box = make('div', 'pp-hl' + (kind === 'region' ? ' is-region' : ''));
      setRect(box, rect);
      hlLayer.appendChild(box);
      shown++;
    });
    hlLayer.hidden = shown === 0;
  }

  function refreshDraftHighlight() {
    if (draft) showHighlight(rectsForAnchor(draft.anchor), draft.anchor.kind);
    else hideHighlight();
  }

  function showHover(el) {
    var rect = el.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      hideHover();
      return;
    }
    var textMode = isTextCandidate(el);
    hover = { el: el, rect: rect, textMode: textMode };
    hoverBox.hidden = false;
    setRect(hoverBox, rect);
    hoverBox.classList.toggle('is-text', textMode);
    setCursor(textMode);
    renderMeta(el, rect);
  }

  function renderMeta(el, rect) {
    var data = computedMeta(el);
    meta.replaceChildren();
    var tag = make('span', 'pp-meta-tag');
    tag.textContent = data.tag;
    var size = make('span', 'pp-meta-size');
    size.textContent = data.width + ' × ' + data.height;
    meta.appendChild(tag);
    meta.appendChild(size);
    var colorKey = make('span', 'pp-meta-key');
    colorKey.textContent = m('color');
    var colorVal = make('span', 'pp-meta-val');
    colorVal.textContent = data.color || '—';
    meta.appendChild(colorKey);
    meta.appendChild(colorVal);
    var fontKey = make('span', 'pp-meta-key');
    fontKey.textContent = m('font');
    var fontVal = make('span', 'pp-meta-val');
    fontVal.textContent = (data.fontSize + ' ' + data.fontFamily).trim() || '—';
    meta.appendChild(fontKey);
    meta.appendChild(fontVal);
    meta.hidden = false;
    var mw = meta.offsetWidth, mh = meta.offsetHeight;
    var left = clamp(rect.left, 8, Math.max(8, win.innerWidth - mw - 8));
    var top;
    if (rect.bottom + 8 + mh <= win.innerHeight - 8) top = rect.bottom + 8;
    else if (rect.top - mh - 8 >= 8) top = rect.top - mh - 8;
    else top = clamp(rect.bottom + 8, 8, Math.max(8, win.innerHeight - mh - 8));
    meta.style.left = round(left) + 'px';
    meta.style.top = round(top) + 'px';
  }

  // ------------------------------------------------------------------- markers

  function markerPosition(rect, kind) {
    var size = 28;
    var x, y;
    if (kind === 'region') {
      x = rect.left + 8;
      y = rect.top + 8;
    } else {
      x = rect.left - 7;
      y = rect.top - 30;
      if (y < 6) {
        // Not enough room above: flip below the target, then fall back inside it.
        y = rect.bottom + 2;
        if (y > win.innerHeight - size - 6) y = rect.top + 6;
      }
      if (x < 6) x = rect.left + 6;
    }
    return {
      left: clamp(x, 6, Math.max(6, win.innerWidth - size - 6)),
      top: clamp(y, 6, Math.max(6, win.innerHeight - size - 6)),
    };
  }

  function markerOverlaps(pos, placed) {
    for (var i = 0; i < placed.length; i++) {
      if (Math.abs(pos.left - placed[i].left) < 25 && Math.abs(pos.top - placed[i].top) < 25) return true;
    }
    return false;
  }

  function placeMarker(button, rect, kind, placed) {
    var base = markerPosition(rect, kind);
    var size = 28;
    var candidates = [
      base,
      { left: base.left + 30, top: base.top },
      { left: base.left - 30, top: base.top },
      { left: base.left, top: base.top + 30 },
      { left: base.left, top: base.top - 30 },
      { left: base.left + 30, top: base.top + 30 },
      { left: base.left - 30, top: base.top + 30 },
    ];
    var chosen = base;
    for (var i = 0; i < candidates.length; i++) {
      var pos = {
        left: clamp(candidates[i].left, 6, Math.max(6, win.innerWidth - size - 6)),
        top: clamp(candidates[i].top, 6, Math.max(6, win.innerHeight - size - 6)),
      };
      if (!placed || !markerOverlaps(pos, placed)) { chosen = pos; break; }
    }
    if (placed) placed.push(chosen);
    button.style.left = round(chosen.left) + 'px';
    button.style.top = round(chosen.top) + 'px';
  }

  function makeMarker(number, isDraft) {
    var btn = make('button', 'pp-marker' + (isDraft ? ' is-draft' : ''));
    btn.type = 'button';
    btn.setAttribute('aria-label', isDraft ? m('draftMarkerLabel') : m('markerLabel', { n: number }));
    var label = make('span');
    label.textContent = String(number);
    btn.appendChild(label);
    return btn;
  }

  function renderMarkers() {
    markers.replaceChildren();
    markerEls.clear();
    draftMarker = null;
    markers.hidden = !active || hiddenMarkers;
    if (!active) return;
    annotations.forEach(function (annotation, index) {
      var btn = makeMarker(index + 1, false);
      btn.title = annotation.body;
      btn.dataset.selected = editingId === annotation.id ? 'true' : 'false';
      btn.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        if (pending) return;
        if (editorOpen()) { focusTextarea(); return; }
        openEditor(annotation.anchor, annotation);
      });
      btn.addEventListener('pointerenter', function () {
        if (pending || editorOpen()) return;
        showHighlight(rectsForAnchor(annotation.anchor), annotation.anchor.kind);
      });
      btn.addEventListener('pointerleave', function () {
        if (editorOpen()) refreshDraftHighlight();
        else hideHighlight();
      });
      markers.appendChild(btn);
      markerEls.set(annotation.id, btn);
    });
    if (draft && !editingId) {
      draftMarker = makeMarker(annotations.length + 1, true);
      draftMarker.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        focusTextarea();
      });
      markers.appendChild(draftMarker);
    }
    layoutMarkers();
  }

  function layoutMarkers() {
    if (!active) return;
    markers.hidden = hiddenMarkers;
    var placed = [];
    markerEls.forEach(function (btn, id) {
      var annotation = null;
      for (var i = 0; i < annotations.length; i++) if (annotations[i].id === id) { annotation = annotations[i]; break; }
      if (!annotation) { btn.hidden = true; return; }
      var rects = rectsForAnchor(annotation.anchor);
      var rect = null;
      for (var j = 0; j < rects.length; j++) if (inViewport(rects[j])) { rect = rects[j]; break; }
      if (!rect) rect = rects[0] || null;
      var visible = !!rect && inViewport(rect) && !hiddenMarkers;
      btn.hidden = !visible;
      if (visible) placeMarker(btn, rect, annotation.anchor.kind, placed);
      btn.dataset.selected = editingId === id ? 'true' : 'false';
    });
    if (draftMarker && draft) {
      var dRects = rectsForAnchor(draft.anchor);
      var dRect = null;
      for (var k = 0; k < dRects.length; k++) if (inViewport(dRects[k])) { dRect = dRects[k]; break; }
      if (!dRect) dRect = dRects[0] || null;
      var dVisible = !!dRect && inViewport(dRect) && !hiddenMarkers;
      draftMarker.hidden = !dVisible;
      if (dVisible) placeMarker(draftMarker, dRect, draft.anchor.kind, placed);
    }
  }

  // -------------------------------------------------------------------- editor

  function editorOpen() {
    return !editor.hidden;
  }

  function targetInfo(anchor) {
    if (anchor.kind === 'region') {
      return {
        kind: m('regionKind'),
        name: anchor.rect ? anchor.rect.width + ' × ' + anchor.rect.height + ' px' : m('regionKind'),
        sub: anchor.nearbyText || anchor.selector || '',
      };
    }
    if (anchor.kind === 'text') {
      return {
        kind: m('textKind'),
        name: '「' + String(anchor.selectedText || '').replace(/\s+/g, ' ').slice(0, 40) + '」',
        sub: anchor.selector || '',
      };
    }
    var name = anchor.name || anchor.text || '';
    return {
      kind: m('elementKind'),
      name: (anchor.tag || 'element') + (name ? ' · ' + String(name).replace(/\s+/g, ' ').slice(0, 40) : ''),
      sub: anchor.selector || anchor.xpath || '',
    };
  }

  function focusTextarea() {
    var area = editor.querySelector('textarea');
    if (area) {
      try { area.focus({ preventScroll: true }); } catch (e) { area.focus(); }
      try { area.setSelectionRange(area.value.length, area.value.length); } catch (e2) { /* ignore */ }
    }
  }

  function autoGrowTextarea(area) {
    area.style.height = 'auto';
    var next = Math.min(area.scrollHeight || 32, 120);
    area.style.height = Math.max(32, next) + 'px';
  }

  function renderEditor() {
    if (!draft) return;
    closeEditorMenu();
    editor.replaceChildren();
    editor.hidden = false;
    editor.setAttribute('aria-label', editingId ? m('editorEdit') : m('editorNew'));
    var toolsBtn = make('button', 'pp-editor-tools');
    toolsBtn.type = 'button';
    toolsBtn.title = m('editorTools');
    toolsBtn.setAttribute('aria-label', m('editorTools'));
    toolsBtn.setAttribute('aria-haspopup', 'menu');
    toolsBtn.setAttribute('aria-expanded', 'false');
    toolsBtn.appendChild(icon('sliders', 17));
    toolsBtn.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      toggleEditorMenu();
    });
    editorMenuBtn = toolsBtn;

    var area = make('textarea');
    area.value = draft.body || '';
    area.placeholder = draft.intent === 'ask' ? m('placeholderAsk') : m('placeholder');
    area.maxLength = 2000;
    area.rows = 1;
    area.spellcheck = false;
    area.title = m('editorHint');
    area.setAttribute('aria-label', editingId ? m('editorEdit') : m('editorNew'));
    area.addEventListener('input', function () {
      if (draft) draft.body = area.value;
      sendNowBtn.disabled = !area.value.trim();
      autoGrowTextarea(area);
      positionEditor();
      if (editorMenuOpen) openEditorMenu();
    });
    area.addEventListener('keydown', function (event) {
      if (event.isComposing) return;
      if (event.key === 'Escape') {
        // The window capture handler owns Esc (close editor menu, or exit annotation mode).
        return;
      }
      if (event.key !== 'Enter') return;
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        event.stopPropagation();
        sendFromEditor();
      } else if (!event.shiftKey && !event.altKey) {
        event.preventDefault();
        event.stopPropagation();
        saveEditor();
      }
      // Shift+Enter (and Alt+Enter) keep the textarea's native newline behavior.
    });
    var sendNowBtn = make('button', 'pp-editor-send');
    sendNowBtn.type = 'button';
    sendNowBtn.title = m('send') + ' (Ctrl/⌘+Enter)';
    sendNowBtn.setAttribute('aria-label', m('send'));
    sendNowBtn.setAttribute('aria-keyshortcuts', 'Control+Enter Meta+Enter');
    sendNowBtn.disabled = !String(draft.body || '').trim();
    sendNowBtn.appendChild(icon('up', 16));
    sendNowBtn.addEventListener('click', function (event) { event.preventDefault(); event.stopPropagation(); sendFromEditor(); });

    editor.appendChild(toolsBtn);
    editor.appendChild(area);
    editor.appendChild(sendNowBtn);
    autoGrowTextarea(area);
    positionEditor();
    focusTextarea();
    if (editorMenuOpen) positionEditorMenu();
    var editorRect = draft.anchor.rect || null;
    if (editorRect) {
      // Keep the selected target visible while the editor is open.
      var r = rectsForAnchor(draft.anchor)[0];
      if (r && !inViewport(r)) {
        try { draft.anchor._el && draft.anchor._el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* ignore */ }
        positionEditor();
      }
    }
  }

  function editorCanParent() {
    if (!draft || draft.anchor.kind !== 'element' || editingId) return false;
    var el = draft.anchor._el;
    var parent = el && el.parentElement;
    return !!(parent && parent !== doc.body && parent !== doc.documentElement);
  }

  function openEditorMenu() {
    if (!draft) return;
    editorMenu.replaceChildren();
    var info = targetInfo(draft.anchor);
    var head = make('div', 'pp-editor-menu-head');
    var title = make('div', 'pp-editor-menu-title');
    title.textContent = info.name;
    title.title = info.name;
    var sub = make('div', 'pp-editor-menu-sub');
    sub.textContent = info.sub || info.kind;
    sub.title = info.sub || info.kind;
    head.appendChild(title);
    head.appendChild(sub);
    editorMenu.appendChild(head);
    var empty = !String(draft.body || '').trim();
    function addItem(label, kbd, action, disabled) {
      var item = make('button', 'pp-menu-item');
      item.type = 'button';
      item.setAttribute('role', 'menuitem');
      var labelEl = make('span');
      labelEl.textContent = label;
      item.appendChild(labelEl);
      if (kbd) {
        var kbdEl = make('span', 'pp-menu-kbd');
        kbdEl.textContent = kbd;
        item.appendChild(kbdEl);
      }
      item.disabled = !!disabled;
      item.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        closeEditorMenu();
        action();
      });
      editorMenu.appendChild(item);
    }
    addItem(m('add'), 'Enter', saveEditor, empty);
    addItem(m('send'), 'Ctrl/⌘+Enter', sendFromEditor, empty);
    if (editorCanParent()) addItem(m('parent'), '↑', selectParent, false);
    editorMenu.appendChild(make('div', 'pp-menu-sep'));
    addItem(m('cancel'), 'Esc', function () { closeEditor(); }, false);
    editorMenu.hidden = false;
    editorMenuOpen = true;
    if (editorMenuBtn) editorMenuBtn.setAttribute('aria-expanded', 'true');
    positionEditorMenu();
  }

  function closeEditorMenu() {
    if (!editorMenuOpen) return;
    editorMenuOpen = false;
    editorMenu.hidden = true;
    editorMenu.replaceChildren();
    if (editorMenuBtn) editorMenuBtn.setAttribute('aria-expanded', 'false');
  }

  function positionEditorMenu() {
    if (!editorMenuOpen || editor.hidden) return;
    var e = editor.getBoundingClientRect();
    var w = editorMenu.offsetWidth || 240;
    var h = editorMenu.offsetHeight || 180;
    var left = clamp(e.left, 8, Math.max(8, win.innerWidth - w - 8));
    var top = e.top - h - 8;
    if (top < 8) top = clamp(e.bottom + 8, 8, Math.max(8, win.innerHeight - h - 8));
    editorMenu.style.left = round(left) + 'px';
    editorMenu.style.top = round(top) + 'px';
  }

  function toggleEditorMenu() {
    if (editorMenuOpen) closeEditorMenu();
    else openEditorMenu();
  }

  function positionEditor() {
    if (!draft || editor.hidden) return;
    var rects = rectsForAnchor(draft.anchor);
    var rect = null;
    for (var i = 0; i < rects.length; i++) if (inViewport(rects[i])) { rect = rects[i]; break; }
    if (!rect) rect = rects[0] || null;
    var w = editor.offsetWidth || 344;
    var h = editor.offsetHeight || 220;
    var margin = 12;
    var gap = 10;
    var left, top;
    if (!rect) {
      left = Math.max(margin, (win.innerWidth - w) / 2);
      top = Math.max(margin, (win.innerHeight - h) / 2);
    } else {
      left = clamp(rect.left, margin, Math.max(margin, win.innerWidth - w - margin));
      var below = rect.bottom + gap;
      var above = rect.top - h - gap;
      if (below + h <= win.innerHeight - margin) top = below;
      else if (above >= margin) top = above;
      else top = clamp(below, margin, Math.max(margin, win.innerHeight - h - margin));
    }
    editor.style.left = round(left) + 'px';
    editor.style.top = round(top) + 'px';
  }

  function hideEditor() {
    closeEditorMenu();
    editor.hidden = true;
    editor.replaceChildren();
    editorMenuBtn = null;
  }

  function openEditor(anchor, existing, options) {
    if (pending) return;
    if (!existing && annotations.length >= MAX_ANNOTATIONS) {
      showToast(m('max', { n: MAX_ANNOTATIONS }));
      return;
    }
    editingId = existing ? existing.id : null;
    var body = existing ? existing.body : (options && typeof options.body === 'string' ? options.body : '');
    var intent = options && options.intent === 'ask' ? 'ask' : 'comment';
    draft = { anchor: anchor, body: body, intent: intent };
    hideHover();
    hideRegionBox();
    hideTextSelection();
    refreshDraftHighlight();
    renderEditor();
    renderMarkers();
    updateToolbar();
    positionEditor();
  }

  function closeEditor(force) {
    if (pending) return;
    if (!force && draft && String(draft.body || '').trim()) {
      showModal({
        title: m('discardDraftTitle'),
        desc: m('discardDraftDesc'),
        keep: m('keepEditing'),
        discard: m('discardDraft'),
        onDiscard: function () { closeEditor(true); },
      });
      return;
    }
    draft = null;
    editingId = null;
    hideEditor();
    hideHighlight();
    renderMarkers();
    updateToolbar();
    hideHover();
  }

  /**
   * Send the current annotation as its own quote to the chat box. The composer is the
   * buffer: there is no page-side pending batch. "Add" stays in annotation mode; "Send"
   * leaves annotation mode after the quote lands.
   */
  function sendCurrent(exitAfter) {
    if (!draft || pending) return;
    var body = String(draft.body || '').trim();
    if (!body) {
      showToast(m('emptyNote'));
      focusTextarea();
      return;
    }
    if (blocked) {
      showToast(m('blocked'));
      return;
    }
    var now = new Date().toISOString();
    var annotation = { id: genId(), body: body, anchor: draft.anchor, intent: draft.intent, createdAt: now, updatedAt: now };
    pending = {
      id: genId(),
      sessionId: contextSession,
      language: lang,
      page: pageInfo(),
      items: [{ id: annotation.id, body: annotation.body, anchor: annotation.anchor, createdAt: now, updatedAt: now }],
    };
    pendingAnnotation = annotation;
    pendingExitAfter = !!exitAfter;
    pendingSince = Date.now();
    hasComposer = true;
    writeFailed = false;
    draft = null;
    editingId = null;
    hideToast();
    clearPageSelection();
    hideEditor();
    hideHighlight();
    hideHover();
    hideRegionBox();
    hideTextSelection();
    renderMarkers();
    updateToolbar();
  }

  /** Enter / "添加": add this annotation to the chat box and keep annotating. */
  function saveEditor() {
    sendCurrent(false);
  }

  /** Ctrl/Cmd+Enter / "发送": add this annotation to the chat box and leave annotation mode. */
  function sendFromEditor() {
    sendCurrent(true);
  }

  function selectParent() {
    if (!draft || draft.anchor.kind !== 'element' || editingId) return;
    var el = draft.anchor._el;
    var parent = el && el.parentElement;
    if (!parent || parent === doc.body || parent === doc.documentElement) return;
    var body = draft.body;
    var intent = draft.intent;
    draft.anchor = buildElementAnchor(parent);
    draft.body = body;
    draft.intent = intent;
    showHighlight(rectsForAnchor(draft.anchor), 'element');
    renderEditor();
    renderMarkers();
    positionEditor();
  }

  function deleteAnnotation(id) {
    var index = -1;
    for (var i = 0; i < annotations.length; i++) if (annotations[i].id === id) { index = i; break; }
    if (index === -1) return;
    annotations.splice(index, 1);
    if (editingId === id) {
      editingId = null;
      draft = null;
      hideEditor();
    }
    hideHighlight();
    renderMarkers();
    updateToolbar();
    hideHover();
    showToast(m('deleted'));
  }

  // ------------------------------------------------------------------- toolbar

  function applyToolbarPosition() {
    if (toolbarPos) {
      var rect = toolbar.getBoundingClientRect();
      var w = rect.width || 300;
      var h = rect.height || 42;
      toolbarPos.left = clamp(toolbarPos.left, 8, Math.max(8, win.innerWidth - w - 8));
      toolbarPos.top = clamp(toolbarPos.top, 8, Math.max(8, win.innerHeight - h - 8));
      toolbar.style.left = round(toolbarPos.left) + 'px';
      toolbar.style.top = round(toolbarPos.top) + 'px';
      toolbar.style.bottom = 'auto';
      toolbar.style.transform = 'none';
    } else {
      toolbar.style.left = '';
      toolbar.style.top = '';
      toolbar.style.bottom = '';
      toolbar.style.transform = '';
    }
  }

  function updateToolbar() {
    if (!active) {
      updateRoot();
      return;
    }
    // The chat box is the buffer now: no page-side batch count or toolbar Send.
    countEl.hidden = true;
    hideBtn.hidden = true;
    sendBtn.hidden = true;
    statusText.textContent = suspended ? m('paused') : m('annotating');
    cancelSendBtn.hidden = !pending;
    exitBtn.disabled = !!pending;
    var problem = '';
    if (blocked) problem = pending ? m('blockedPending') : m('blocked');
    else if (pending) {
      if (!hasComposer) problem = m('waiting');
      else if (writeFailed) problem = m('writeFailed');
    }
    if (problem) {
      hintEl.hidden = true;
      warnEl.hidden = false;
      warnEl.textContent = problem;
    } else {
      hintEl.hidden = false;
      warnEl.hidden = true;
      hintEl.textContent = suspended ? m('pausedHint') : (pending ? m('sendingHint') : m('hint'));
    }
    updateRoot();
  }

  function updateRoot() {
    root.dataset.state = active ? 'active' : 'idle';
    root.dataset.suspended = suspended ? 'true' : 'false';
    root.dataset.blocked = blocked ? 'true' : 'false';
    root.dataset.hiddenMarkers = hiddenMarkers ? 'true' : 'false';
    root.dataset.editing = editorOpen() ? 'true' : 'false';
    root.dataset.pending = pending ? 'true' : 'false';
  }

  function renderAll() {
    updateRoot();
    toolbar.hidden = !active;
    blocker.hidden = !active || suspended;
    markers.hidden = !active || hiddenMarkers;
    if (!active) {
      hideHover();
      hideHighlight();
      hideRegionBox();
      hideTextSelection();
      markers.replaceChildren();
      markerEls.clear();
      draftMarker = null;
      hideEditor();
      hideConfirm(false);
    } else {
      applyToolbarPosition();
      renderMarkers();
    }
    updateToolbar();
  }

  function setSuspended(next) {
    if (dead || !active || editorOpen() || modalOpen) return;
    if (suspended === next) return;
    suspended = next;
    hideHover();
    hideRegionBox();
    hideTextSelection();
    if (drag) cancelDrag();
    blocker.hidden = suspended;
    if (!suspended) {
      if (doc.activeElement && doc.activeElement !== doc.body && !host.contains(doc.activeElement) && typeof doc.activeElement.blur === 'function') {
        try { doc.activeElement.blur(); } catch (e) { /* ignore */ }
      }
      setCursor(false);
    }
    updateRoot();
    updateToolbar();
  }

  function startAnnotation() {
    if (dead || pending) return;
    if (annotations.length === 0 && lastSessionId) {
      contextSession = lastSessionId;
      blocked = false;
    }
    active = true;
    suspended = false;
    writeFailed = false;
    draft = null;
    editingId = null;
    hideToast();
    clearPageSelection();
    hideContextMenu(false);
    hideEditor();
    hideConfirm(false);
    hideHighlight();
    hideHover();
    hideRegionBox();
    hideTextSelection();
    if (doc.activeElement && doc.activeElement !== doc.body && !host.contains(doc.activeElement) && typeof doc.activeElement.blur === 'function') {
      try { doc.activeElement.blur(); } catch (e) { /* ignore */ }
    }
    renderAll();
    if (!coachShown) {
      coachShown = true;
      showToast(m('coach'), 2800);
    }
  }

  function exitRequest() {
    if (dead || pending) return;
    var hasDraft = editorOpen() && draft && String(draft.body || '').trim().length > 0;
    if (hasDraft) {
      showModal({
        title: m('exitTitle'),
        desc: m('exitUnsavedDesc'),
        keep: m('keep'),
        discard: m('discard'),
        onDiscard: function () { closeEditor(true); exitNow(); },
      });
      return;
    }
    if (editorOpen()) closeEditor(true);
    exitNow();
  }

  function exitNow() {
    annotations = [];
    editingId = null;
    draft = null;
    pending = null;
    pendingAnnotation = null;
    pendingExitAfter = false;
    pendingSince = 0;
    writeFailed = false;
    active = false;
    suspended = false;
    blocked = false;
    hideToast();
    clearPageSelection();
    hideContextMenu(false);
    hideConfirm(false);
    hideEditor();
    hideHighlight();
    hideHover();
    hideRegionBox();
    hideTextSelection();
    renderAll();
  }

  function showModal(options) {
    modalTitle.textContent = options.title;
    modalDesc.textContent = options.desc;
    keepBtn.textContent = options.keep;
    discardBtn.textContent = options.discard;
    modalDiscard = options.onDiscard || null;
    modalReturnFocus = shadow.activeElement || doc.activeElement || null;
    modalLayer.hidden = false;
    modalOpen = true;
    updateRoot();
    try { keepBtn.focus({ preventScroll: true }); } catch (e) { keepBtn.focus(); }
  }

  function showConfirm() {
    showModal({
      title: m('exitTitle'),
      desc: m('exitDesc', { n: annotations.length }),
      keep: m('keep'),
      discard: m('discard'),
      onDiscard: exitNow,
    });
  }

  function hideConfirm(restoreFocus) {
    if (modalLayer.hidden) { modalOpen = false; return; }
    modalLayer.hidden = true;
    modalOpen = false;
    var target = modalReturnFocus;
    modalReturnFocus = null;
    modalDiscard = null;
    if (restoreFocus !== false && target && target.isConnected && typeof target.focus === 'function') {
      try { target.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
    updateRoot();
  }

  function hideContextMenu(restoreFocus) {
    if (!menuOpen) return;
    menuLayer.hidden = true;
    menuOpen = false;
    menuTarget = null;
    if (restoreFocus) {
      try {
        var focused = shadow.activeElement || doc.activeElement;
        if (focused && typeof focused.blur === 'function') focused.blur();
      } catch (e) { /* ignore */ }
    }
  }

  function showContextMenu(x, y, target) {
    if (dead || active || modalOpen) return;
    hideHover();
    menuTarget = target || null;
    menuLayer.hidden = false;
    menuOpen = true;
    var w = menu.offsetWidth || 200;
    var h = menu.offsetHeight || 130;
    menu.style.left = round(clamp(x, 8, Math.max(8, win.innerWidth - w - 8))) + 'px';
    menu.style.top = round(clamp(y, 8, Math.max(8, win.innerHeight - h - 8))) + 'px';
    try { menuAskBtn.focus({ preventScroll: true }); } catch (e) { menuAskBtn.focus(); }
  }

  function chooseContextMenu(kind) {
    var target = menuTarget;
    hideContextMenu(false);
    startAnnotation();
    if (target && target.isConnected) {
      var normalized = normalizeTarget(target);
      if (normalized) openEditor(buildElementAnchor(normalized), null, kind === 'ask' ? { intent: 'ask' } : undefined);
    }
  }

  function onWindowPointerDown(event) {
    if (!editorMenuOpen) return;
    var path = event.composedPath ? event.composedPath() : [];
    if (path.indexOf(editorMenu) !== -1) return;
    if (editorMenuBtn && path.indexOf(editorMenuBtn) !== -1) return;
    closeEditorMenu();
  }

  function onContextMenu(event) {
    if (dead) return;
    if (inside(event)) {
      // Right-click on the full-screen blocker while annotating: suppress the browser menu.
      if (active && event.composedPath && event.composedPath()[0] === blocker) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    if (event.shiftKey) return;
    if (active) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    var target = normalizeTarget(deepElementAt(event.clientX, event.clientY));
    showContextMenu(event.clientX, event.clientY, target);
  }

  function cancelDrag() {
    if (!drag) return;
    try { blocker.releasePointerCapture(drag.pointerId); } catch (e) { /* ignore */ }
    drag = null;
    hideRegionBox();
    hideTextSelection();
    setCursor(false);
  }

  function cancelSend() {
    if (!pending) return;
    var annotation = pendingAnnotation;
    pending = null;
    pendingAnnotation = null;
    pendingExitAfter = false;
    pendingSince = 0;
    writeFailed = false;
    // Restore the editor so a failed/queued quote can be retried or edited.
    if (active && annotation) {
      openEditor(annotation.anchor, null, { body: annotation.body, intent: annotation.intent });
    }
    updateToolbar();
  }

  // ------------------------------------------------------------- pointer events

  function onPointerDown(event) {
    if (!active || suspended || pending || editorOpen() || modalOpen) return;
    if (event.button !== 0) return;
    var target = normalizeTarget(deepElementAt(event.clientX, event.clientY));
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    hideHover();
    hideHighlight();
    var textMode = isTextCandidate(target);
    var startCaret = textMode ? caretRangeAt(event.clientX, event.clientY) : null;
    drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      target: target,
      alt: !!event.altKey,
      textMode: !!startCaret,
      startCaret: startCaret,
      moved: false,
      range: null,
      rect: null,
    };
    try { blocker.setPointerCapture(event.pointerId); } catch (e) { /* ignore */ }
  }

  function onPointerMove(event) {
    if (!active || suspended) return;
    if (drag) {
      handleDragMove(event);
      return;
    }
    if (editorOpen() || modalOpen || pending) {
      hideHover();
      return;
    }
    var target = normalizeTarget(deepElementAt(event.clientX, event.clientY));
    if (!target) {
      hideHover();
      return;
    }
    if (hover && hover.el === target) return;
    showHover(target);
  }

  function handleDragMove(event) {
    if (!drag) return;
    var dx = event.clientX - drag.startX;
    var dy = event.clientY - drag.startY;
    if (!drag.moved && Math.sqrt(dx * dx + dy * dy) < 6) return;
    drag.moved = true;
    hideHover();
    hideHighlight();
    if (drag.textMode && drag.startCaret) {
      var endCaret = caretRangeAt(event.clientX, event.clientY);
      var range = endCaret ? rangeFromCarets(drag.startCaret, endCaret) : null;
      var text = range ? range.toString().trim() : '';
      if (range && text) {
        drag.range = range;
        var rects = rangeRects(range);
        drag.rect = rectsUnion(rects);
        textLayer.replaceChildren();
        rects.forEach(function (rect) {
          var box = make('div', 'pp-textbox');
          setRect(box, rect);
          textLayer.appendChild(box);
        });
        textLayer.hidden = false;
        hideRegionBox();
        return;
      }
      drag.range = null;
    }
    var rect = normalizeRect({ x: drag.startX, y: drag.startY }, { x: event.clientX, y: event.clientY });
    drag.rect = rect;
    regionBox.hidden = false;
    setRect(regionBox, rect);
    hideTextSelection();
  }

  function onPointerUp(event) {
    if (!drag) return;
    var current = drag;
    drag = null;
    try { blocker.releasePointerCapture(current.pointerId); } catch (e) { /* ignore */ }
    hideRegionBox();
    hideTextSelection();
    if (!current.moved) {
      var target = current.target;
      if (current.alt && target.parentElement) target = target.parentElement;
      target = normalizeTarget(target);
      if (target) openEditor(buildElementAnchor(target));
      setCursor(false);
      return;
    }
    if (current.range) {
      var anchor = buildTextAnchor(current.range);
      if (anchor) {
        openEditor(anchor);
        return;
      }
    }
    if (current.rect && current.rect.width >= 8 && current.rect.height >= 8) {
      var regionAnchor = buildRegionAnchor(current.rect, current.rect.left + current.rect.width / 2, current.rect.top + current.rect.height / 2);
      openEditor(regionAnchor);
      return;
    }
    setCursor(false);
  }

  function onPointerCancel() {
    if (drag) cancelDrag();
  }

  function onPointerLeave() {
    if (!drag) hideHover();
  }

  // ------------------------------------------------------------- keyboard/scroll

  function onKeyDown(event) {
    if (dead) return;
    if (editorMenuOpen && event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeEditorMenu();
      return;
    }
    if (menuOpen) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        hideContextMenu(true);
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        event.stopPropagation();
        var menuItems = [menuAskBtn, menuAnnotateBtn];
        var menuIndex = menuItems.indexOf(shadow.activeElement);
        menuIndex = (menuIndex + (event.key === 'ArrowDown' ? 1 : -1) + menuItems.length) % menuItems.length;
        menuItems[menuIndex].focus();
        return;
      }
      if (event.key === 'Tab') {
        event.preventDefault();
        event.stopPropagation();
        (shadow.activeElement === menuAskBtn ? menuAnnotateBtn : menuAskBtn).focus();
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') return;
    }
    if (modalOpen && event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      var activeInModal = shadow.activeElement;
      (activeInModal === keepBtn ? discardBtn : keepBtn).focus();
      return;
    }
    if (event.key === 'Escape') {
      if (modalOpen) {
        event.preventDefault();
        event.stopPropagation();
        hideConfirm(true);
        return;
      }
      if (active) {
        // Esc always leaves annotation mode; unsent annotations / an unsaved draft ask first.
        event.preventDefault();
        event.stopPropagation();
        exitRequest();
        return;
      }
    }
    // Codex-style page shortcut: Ctrl/Cmd+Shift+. toggles annotation mode.
    // This is a page-focused shortcut inside the webview, not a DSH global command.
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && (event.code === 'Period' || event.key === '>')) {
      if (modalOpen || editorOpen() || isEditable(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      if (menuOpen) hideContextMenu(false);
      if (active) exitRequest();
      else startAnnotation();
      return;
    }
    if (!active || modalOpen || menuOpen) return;
    if (event.code === 'Space' || event.key === ' ') {
      if (editorOpen() || isEditable(event.target)) return;
      if (event.repeat) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (!suspended) {
        event.preventDefault();
        event.stopPropagation();
        setSuspended(true);
      }
    }
  }

  function onKeyUp(event) {
    if (dead) return;
    if (active && suspended && (event.code === 'Space' || event.key === ' ')) {
      event.preventDefault();
      event.stopPropagation();
      setSuspended(false);
    }
  }

  function onBlur() {
    if (suspended) setSuspended(false);
    if (drag) cancelDrag();
    if (menuOpen) hideContextMenu(false);
  }

  function onPointerEnter() { pointerInside = true; }
  function onPointerLeave() { pointerInside = false; }
  function onPointerMoveWindow() { pointerInside = true; }
  function onMouseOutWindow(event) { if (!event.relatedTarget) pointerInside = false; }

  function onScroll(event) {
    if (dead) return;
    if (menuOpen) hideContextMenu(false);
    if (!active) return;
    if (event && inside(event)) return;
    if (editorMenuOpen) closeEditorMenu();
    hideHover();
    if (drag) cancelDrag();
    if (editorOpen()) {
      refreshDraftHighlight();
      positionEditor();
    } else {
      hideHighlight();
    }
    scheduleLayout();
  }

  function onResize() {
    if (dead) return;
    if (menuOpen) hideContextMenu(false);
    if (editorMenuOpen) closeEditorMenu();
    hideHover();
    if (drag) cancelDrag();
    if (toolbarPos) applyToolbarPosition();
    if (editorOpen()) {
      refreshDraftHighlight();
      positionEditor();
    }
    scheduleLayout();
  }

  function scheduleLayout() {
    if (layoutRaf) return;
    layoutRaf = win.requestAnimationFrame(function () {
      layoutRaf = 0;
      if (!dead && active) layoutMarkers();
    });
  }

  // ----------------------------------------------------------- toolbar dragging

  function startToolbarDrag(event) {
    if (event.button !== 0 || pending) return;
    event.preventDefault();
    event.stopPropagation();
    var rect = toolbar.getBoundingClientRect();
    var startX = event.clientX;
    var startY = event.clientY;
    var baseLeft = rect.left;
    var baseTop = rect.top;
    var pointerId = event.pointerId;
    try { grip.setPointerCapture(pointerId); } catch (e) { /* ignore */ }
    function move(e) {
      var w = toolbar.offsetWidth || rect.width;
      var h = toolbar.offsetHeight || rect.height;
      toolbarPos = {
        left: clamp(baseLeft + (e.clientX - startX), 8, Math.max(8, win.innerWidth - w - 8)),
        top: clamp(baseTop + (e.clientY - startY), 8, Math.max(8, win.innerHeight - h - 8)),
      };
      applyToolbarPosition();
    }
    function up() {
      try { grip.releasePointerCapture(pointerId); } catch (e) { /* ignore */ }
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      grip.removeEventListener('pointercancel', up);
    }
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  }

  // ------------------------------------------------------------------ poll/API

  function uiSnapshot() {
    return {
      active: active,
      menuOpen: menuOpen,
      editorMenuOpen: editorMenuOpen,
      modalOpen: modalOpen,
      editorOpen: editorOpen(),
      pending: !!pending,
      pointerInside: pointerInside,
    };
  }

  /**
   * Handle a key forwarded by the DSH host when the pointer is over the page but
   * keyboard focus is still elsewhere. Returns whether the annotation UI consumed it.
   */
  function handleKey(key, code, ctrlKey, shiftKey, metaKey, altKey) {
    if (dead) return false;
    if (editorOpen() && key === 'Enter') {
      if (ctrlKey || metaKey) { sendFromEditor(); return true; }
      if (!shiftKey && !altKey) { saveEditor(); return true; }
      return false;
    }
    var handled = false;
    var ev = {
      key: key,
      code: code,
      ctrlKey: !!ctrlKey,
      shiftKey: !!shiftKey,
      metaKey: !!metaKey,
      altKey: !!altKey,
      repeat: false,
      isComposing: false,
      target: doc.body,
      preventDefault: function () { handled = true; },
      stopPropagation: function () {},
    };
    onKeyDown(ev);
    return handled;
  }

  function poll(nextSessionId, ack, info) {
    if (dead) return { dead: true, ui: uiSnapshot() };
    if (typeof nextSessionId === 'string' && nextSessionId) lastSessionId = nextSessionId;
    if (info && typeof info.hasComposer === 'boolean') hasComposer = info.hasComposer;
    if (info && typeof info.writeFailed === 'boolean') writeFailed = info.writeFailed;
    if (ack && pending && ack === pending.id) {
      var exitAfter = pendingExitAfter;
      pending = null;
      pendingAnnotation = null;
      pendingExitAfter = false;
      pendingSince = 0;
      writeFailed = false;
      editingId = null;
      draft = null;
      hideConfirm(false);
      hideEditor();
      hideHighlight();
      hideHover();
      hideRegionBox();
      hideTextSelection();
      clearPageSelection();
      if (exitAfter) {
        active = false;
        suspended = false;
        blocked = false;
        renderAll();
        showToast(m('sentToast'), 2600);
        return { sent: true, active: false, blocked: false, count: 0, ui: uiSnapshot() };
      }
      // "添加": the quote is in the chat box; stay in annotation mode for the next one.
      active = true;
      suspended = false;
      renderAll();
      showToast(m('sentStayToast'), 2200);
      return { sent: true, active: true, blocked: false, count: 0, ui: uiSnapshot() };
    }
    if (lastSessionId && annotations.length === 0 && !pending) {
      contextSession = lastSessionId;
    }
    blocked = !lastSessionId || lastSessionId !== contextSession;
    if (pending) {
      if (active) updateToolbar();
      if (blocked) return { blocked: true, ui: uiSnapshot() };
      return { pending: pending, blocked: false, hasComposer: hasComposer, ui: uiSnapshot() };
    }
    if (active) updateToolbar();
    else updateRoot();
    return { blocked: blocked, active: active, count: annotations.length, ui: uiSnapshot() };
  }

  function dispose() {
    if (dead) return;
    dead = true;
    if (toastTimer) win.clearTimeout(toastTimer);
    if (layoutRaf) win.cancelAnimationFrame(layoutRaf);
    win.removeEventListener('keydown', onKeyDown, true);
    win.removeEventListener('keyup', onKeyUp, true);
    win.removeEventListener('blur', onBlur);
    win.removeEventListener('scroll', onScroll, true);
    win.removeEventListener('resize', onResize);
    win.removeEventListener('contextmenu', onContextMenu, true);
    win.removeEventListener('pointerdown', onWindowPointerDown, true);
    win.removeEventListener('pointermove', onPointerMoveWindow, true);
    win.removeEventListener('mouseout', onMouseOutWindow, true);
    try { doc.documentElement.removeEventListener('pointerenter', onPointerEnter); } catch (e) { /* ignore */ }
    try { doc.documentElement.removeEventListener('pointerleave', onPointerLeave); } catch (e) { /* ignore */ }
    try { host.remove(); } catch (e) { /* ignore */ }
    if (globalThis[KEY] === api) {
      try { delete globalThis[KEY]; } catch (e) { globalThis[KEY] = undefined; }
    }
  }

  // ---------------------------------------------------------------- wiring/start

  blocker.addEventListener('pointerdown', onPointerDown);
  blocker.addEventListener('pointermove', onPointerMove);
  blocker.addEventListener('pointerup', onPointerUp);
  blocker.addEventListener('pointercancel', onPointerCancel);
  blocker.addEventListener('pointerleave', onPointerLeave);
  grip.addEventListener('pointerdown', startToolbarDrag);
  hideBtn.addEventListener('click', function (event) {
    event.preventDefault();
    event.stopPropagation();
    if (pending) return;
    hiddenMarkers = !hiddenMarkers;
    renderMarkers();
    updateToolbar();
  });
  cancelSendBtn.addEventListener('click', function (event) { event.preventDefault(); event.stopPropagation(); cancelSend(); });
  exitBtn.addEventListener('click', function (event) { event.preventDefault(); event.stopPropagation(); exitRequest(); });
  keepBtn.addEventListener('click', function (event) { event.preventDefault(); event.stopPropagation(); hideConfirm(true); });
  discardBtn.addEventListener('click', function (event) {
    event.preventDefault();
    event.stopPropagation();
    var action = modalDiscard;
    hideConfirm(false);
    if (action) action();
  });
  modalLayer.addEventListener('pointerdown', function (event) {
    if (event.target === modalLayer) { event.preventDefault(); hideConfirm(true); }
  });
  menuAskBtn.addEventListener('click', function (event) { event.preventDefault(); event.stopPropagation(); chooseContextMenu('ask'); });
  menuAnnotateBtn.addEventListener('click', function (event) { event.preventDefault(); event.stopPropagation(); chooseContextMenu('annotate'); });
  menuLayer.addEventListener('pointerdown', function (event) {
    if (event.target === menuLayer) { event.preventDefault(); event.stopPropagation(); hideContextMenu(false); }
  });
  win.addEventListener('contextmenu', onContextMenu, true);
  win.addEventListener('pointerdown', onWindowPointerDown, true);
  win.addEventListener('pointermove', onPointerMoveWindow, true);
  win.addEventListener('mouseout', onMouseOutWindow, true);
  try { doc.documentElement.addEventListener('pointerenter', onPointerEnter); } catch (e) { /* ignore */ }
  try { doc.documentElement.addEventListener('pointerleave', onPointerLeave); } catch (e) { /* ignore */ }
  win.addEventListener('keydown', onKeyDown, true);
  win.addEventListener('keyup', onKeyUp, true);
  win.addEventListener('blur', onBlur);
  win.addEventListener('scroll', onScroll, true);
  win.addEventListener('resize', onResize);

  var api = { version: 1, installed: true, owner: owner, poll: poll, handleKey: handleKey, getUi: uiSnapshot, dispose: dispose };
  globalThis[KEY] = api;
  (doc.documentElement || doc.body).appendChild(host);
  renderAll();

  return api;
}
