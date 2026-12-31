/** Shadow-DOM styles for the in-page annotation overlay. */
export function buildGuestCss(theme) {
  const t = theme || {};
  const v = (value, fallback) => String(value || fallback).replace(/[;{}]/g, '');
  return `
.pp-root {
  --pp-bg: ${v(t.bg, '#ffffff')};
  --pp-layer: color-mix(in srgb, var(--pp-bg) 93%, var(--pp-text));
  --pp-hover: color-mix(in srgb, var(--pp-bg) 86%, var(--pp-text));
  --pp-text: ${v(t.text, '#171717')};
  --pp-muted: ${v(t.muted, '#71717a')};
  --pp-border: ${v(t.border, '#e4e4e7')};
  --pp-accent: ${v(t.accent, '#0069fb')};
  --pp-accent-ink: ${v(t.accentInk, '#ffffff')};
  --pp-danger: ${v(t.danger, '#dc2626')};
  --pp-shadow: 0 14px 38px rgba(0, 0, 0, .18), 0 2px 8px rgba(0, 0, 0, .08);
  position: fixed;
  inset: 0;
  pointer-events: none;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 13px;
  line-height: 1.45;
  color: var(--pp-text);
  text-align: left;
  -webkit-font-smoothing: antialiased;
}
.pp-root *, .pp-root *::before, .pp-root *::after { box-sizing: border-box; }
.pp-root [hidden] { display: none !important; }
.pp-root button { font: inherit; }
.pp-root textarea { font: inherit; color: inherit; }
.pp-root button { cursor: pointer; }
.pp-root button:focus-visible { outline: 2px solid var(--pp-accent); outline-offset: 2px; }
.pp-root textarea:focus-visible { outline: none; }
.pp-blocker {
  position: fixed; inset: 0; z-index: 1; pointer-events: auto;
  background: transparent; touch-action: pan-x pan-y;
}
.pp-hover {
  position: fixed; z-index: 2; pointer-events: none;
  border: 2px solid var(--pp-accent);
  background: color-mix(in srgb, var(--pp-accent) 4%, transparent);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .35);
  border-radius: 2px;
}
.pp-region {
  position: fixed; z-index: 3; pointer-events: none;
  border: 2px dashed var(--pp-accent);
  background: color-mix(in srgb, var(--pp-accent) 8%, transparent);
  border-radius: 3px;
}
.pp-textsel { position: fixed; inset: 0; z-index: 2; pointer-events: none; }
.pp-textbox {
  position: fixed; pointer-events: none; border-radius: 2px;
  background: color-mix(in srgb, var(--pp-accent) 32%, transparent);
}
.pp-hl-layer { position: fixed; inset: 0; z-index: 2; pointer-events: none; }
.pp-hl {
  position: fixed; pointer-events: none; border-radius: 2px;
  border: 2px solid var(--pp-accent);
  background: color-mix(in srgb, var(--pp-accent) 5%, transparent);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .25);
}
.pp-hl.is-region { border-style: dashed; }
.pp-markers { position: fixed; inset: 0; z-index: 5; pointer-events: none; }
.pp-marker {
  position: fixed; width: 28px; height: 28px; padding: 0;
  border: 0;
  border-radius: 50% 50% 50% 2px;
  background: var(--pp-accent);
  color: var(--pp-accent-ink);
  display: flex; align-items: center; justify-content: center;
  font-weight: 700; font-size: 12px; line-height: 1;
  pointer-events: auto;
  box-shadow: 0 2px 6px rgba(0, 0, 0, .24), inset 0 0 0 1px rgba(255, 255, 255, .18);
  transition: transform .12s ease, box-shadow .12s ease;
  user-select: none;
}
.pp-marker:hover, .pp-marker[data-selected="true"] { transform: scale(1.1); }
.pp-marker[data-selected="true"] {
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--pp-accent) 35%, transparent), 0 4px 12px rgba(0, 0, 0, .28);
}
[data-suspended="true"] .pp-marker { pointer-events: none; opacity: .75; }
.pp-meta {
  position: fixed; z-index: 6; pointer-events: none;
  display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 8px;
  padding: 6px 8px; max-width: 300px;
  background: var(--pp-bg); color: var(--pp-text);
  border: 1px solid var(--pp-border); border-radius: 8px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, .18);
  font-size: 11.5px; line-height: 1.35;
}
.pp-meta-tag { font-weight: 700; color: var(--pp-accent); }
.pp-meta-size { color: var(--pp-muted); text-align: right; }
.pp-meta-key { color: var(--pp-muted); }
.pp-meta-val { color: var(--pp-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-toolbar {
  position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%);
  z-index: 20; display: flex; align-items: center; gap: 6px;
  max-width: calc(100vw - 24px); padding: 7px 8px 7px 6px;
  background: var(--pp-bg); color: var(--pp-text);
  border: 1px solid var(--pp-border); border-radius: 14px;
  box-shadow: var(--pp-shadow); pointer-events: auto;
  user-select: none;
}
.pp-grip {
  width: 24px; height: 28px; padding: 0; border: 0; border-radius: 7px;
  background: transparent; color: var(--pp-muted);
  display: inline-flex; align-items: center; justify-content: center;
  cursor: grab; flex: none;
}
.pp-grip:hover { background: var(--pp-layer); color: var(--pp-text); }
.pp-grip:active { cursor: grabbing; }
.pp-status { display: inline-flex; align-items: center; gap: 6px; padding-left: 2px; font-weight: 600; font-size: 12px; white-space: nowrap; flex: none; }
.pp-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--pp-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--pp-accent) 16%, transparent); }
[data-suspended="true"] .pp-dot { background: var(--pp-muted); box-shadow: none; }
.pp-count {
  min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px;
  background: var(--pp-accent); color: var(--pp-accent-ink);
  font-size: 11px; font-weight: 700;
  display: inline-flex; align-items: center; justify-content: center;
}
.pp-hint, .pp-warn {
  font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  padding: 0 4px; min-width: 0;
}
.pp-hint { color: var(--pp-muted); max-width: 360px; }
.pp-warn { color: var(--pp-danger); max-width: 340px; }
.pp-toolbar-actions { display: flex; align-items: center; gap: 6px; margin-left: auto; flex: none; }
.pp-btn {
  border: 1px solid var(--pp-border); background: var(--pp-layer); color: var(--pp-text);
  border-radius: 9px; padding: 6px 10px; font-size: 12px; line-height: 1.1; white-space: nowrap;
  transition: filter .12s ease;
}
.pp-btn:hover { background: var(--pp-hover); }
.pp-btn:disabled { opacity: .45; cursor: default; }
.pp-btn-primary { border-color: var(--pp-accent); background: var(--pp-accent); color: var(--pp-accent-ink); font-weight: 600; }
.pp-btn-primary:hover { background: var(--pp-accent); filter: brightness(.95); }
.pp-btn-primary:disabled { background: var(--pp-layer); border-color: var(--pp-border); color: var(--pp-muted); opacity: .85; cursor: default; filter: none; }
.pp-btn-ghost { border-color: transparent; background: transparent; color: var(--pp-muted); }
.pp-btn-ghost:hover { background: var(--pp-layer); color: var(--pp-text); }
.pp-btn-danger { color: var(--pp-danger); border-color: color-mix(in srgb, var(--pp-danger) 35%, transparent); background: transparent; }
.pp-btn-danger:hover { background: color-mix(in srgb, var(--pp-danger) 8%, transparent); }
.pp-icon-btn {
  width: 30px; height: 30px; padding: 0; border: 0; border-radius: 8px;
  background: transparent; color: var(--pp-muted);
  display: inline-flex; align-items: center; justify-content: center; flex: none;
}
.pp-icon-btn:hover { background: var(--pp-layer); color: var(--pp-text); }
.pp-icon-btn:disabled { opacity: .4; cursor: default; }
.pp-editor {
  position: fixed; z-index: 25; width: 440px; max-width: calc(100vw - 16px);
  display: flex; align-items: flex-end; gap: 6px;
  padding: 7px 8px; pointer-events: auto;
  background: var(--pp-bg); color: var(--pp-text);
  border: 1px solid var(--pp-border); border-radius: 26px;
  box-shadow: var(--pp-shadow);
}
.pp-editor:focus-within { border-color: color-mix(in srgb, var(--pp-accent) 45%, var(--pp-border)); }
.pp-editor-tools {
  width: 32px; height: 32px; padding: 0; border: 0; border-radius: 50%;
  background: transparent; color: var(--pp-muted);
  display: inline-flex; align-items: center; justify-content: center; flex: none;
}
.pp-editor-tools:hover, .pp-editor-tools[aria-expanded="true"] { background: var(--pp-layer); color: var(--pp-text); }
.pp-editor textarea {
  flex: 1; min-width: 0; width: 100%; min-height: 32px; max-height: 120px;
  resize: none; overflow-y: auto; border: 0; outline: none; padding: 6px 4px;
  background: transparent; color: var(--pp-text);
  font-size: 14px; line-height: 20px;
}
.pp-editor textarea:focus-visible { outline: none; }
.pp-editor textarea::placeholder { color: var(--pp-muted); }
.pp-editor-send {
  width: 32px; height: 32px; padding: 0; border: 0; border-radius: 50%;
  background: var(--pp-accent); color: var(--pp-accent-ink);
  display: inline-flex; align-items: center; justify-content: center; flex: none;
  transition: filter .12s ease;
}
.pp-editor-send:hover { filter: brightness(.95); }
.pp-editor-send:disabled { background: var(--pp-layer); color: var(--pp-muted); opacity: .9; cursor: default; filter: none; }
.pp-editor-menu {
  position: fixed; z-index: 46; min-width: 236px; max-width: calc(100vw - 16px); padding: 5px; pointer-events: auto;
  background: var(--pp-bg); color: var(--pp-text);
  border: 1px solid var(--pp-border); border-radius: 11px; box-shadow: var(--pp-shadow);
  user-select: none;
}
.pp-editor-menu-head { padding: 7px 9px 6px; border-bottom: 1px solid var(--pp-border); margin-bottom: 4px; }
.pp-editor-menu-title { font-size: 12px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-editor-menu-sub { margin-top: 2px; font-size: 10.5px; color: var(--pp-muted); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-menu-kbd {
  margin-left: auto; flex: none; padding: 1px 5px; border-radius: 5px;
  border: 1px solid var(--pp-border); background: var(--pp-layer);
  color: var(--pp-muted); font-size: 10px; line-height: 1.4;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.pp-modal-layer {
  position: fixed; inset: 0; z-index: 40; display: flex; align-items: center; justify-content: center;
  padding: 16px; background: rgba(0, 0, 0, .28); pointer-events: auto;
}
.pp-modal {
  width: 340px; max-width: 100%; padding: 16px;
  background: var(--pp-bg); color: var(--pp-text);
  border: 1px solid var(--pp-border); border-radius: 14px; box-shadow: var(--pp-shadow);
}
.pp-modal-title { font-size: 14px; font-weight: 700; margin-bottom: 6px; }
.pp-modal-desc { font-size: 12.5px; color: var(--pp-muted); line-height: 1.55; margin-bottom: 14px; }
.pp-modal-actions { display: flex; justify-content: flex-end; gap: 8px; }
.pp-menu-layer { position: fixed; inset: 0; z-index: 45; pointer-events: auto; background: transparent; }
.pp-menu {
  position: fixed; min-width: 204px; padding: 5px;
  background: var(--pp-bg); color: var(--pp-text);
  border: 1px solid var(--pp-border); border-radius: 11px; box-shadow: var(--pp-shadow);
  user-select: none;
}
.pp-menu-item {
  display: flex; align-items: center; gap: 8px; width: 100%;
  padding: 7px 9px; border: 0; border-radius: 7px;
  background: transparent; color: var(--pp-text); font-size: 12.5px; text-align: left; white-space: nowrap;
}
.pp-menu-item:hover, .pp-menu-item:focus-visible { background: var(--pp-layer); outline: none; }
.pp-menu-item:disabled { opacity: .45; cursor: default; }
.pp-menu-icon { display: inline-flex; color: var(--pp-muted); }
.pp-menu-sep { height: 1px; margin: 4px 6px; background: var(--pp-border); }
.pp-menu-hint { padding: 5px 9px 4px; color: var(--pp-muted); font-size: 10.5px; line-height: 1.35; white-space: nowrap; }
.pp-toast {
  position: fixed; left: 50%; bottom: 82px; transform: translateX(-50%); z-index: 35;
  max-width: calc(100vw - 32px); padding: 8px 12px; border-radius: 9px;
  background: color-mix(in srgb, var(--pp-text) 92%, transparent); color: var(--pp-bg); font-size: 12px; line-height: 1.45;
  box-shadow: 0 8px 24px rgba(0, 0, 0, .25); pointer-events: none; text-align: center;
}
@media (max-width: 760px) {
  .pp-hint { display: none; }
  .pp-toolbar { gap: 4px; padding: 6px; flex-wrap: wrap; justify-content: center; row-gap: 4px; }
  .pp-warn { order: 5; flex-basis: 100%; max-width: none; white-space: normal; text-align: center; line-height: 1.35; padding: 0 4px; }
  .pp-toolbar-actions { margin-left: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .pp-root *, .pp-root *::before, .pp-root *::after { animation: none !important; transition: none !important; }
}
`;
}
