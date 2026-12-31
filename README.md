<div align="center">

<img src="icon.svg" width="72" alt="">

# dsh-pagepin

**Annotate web pages like Codex, right inside DSH Desktop's sidebar browser**

[![npm](https://img.shields.io/npm/v/dsh-pagepin?label=npm&color=cb3837)](https://www.npmjs.com/package/dsh-pagepin) [![GitHub release](https://img.shields.io/github/v/release/zxyakusoku/dsh-pagepin?label=release&color=4d6bfe)](https://github.com/zxyakusoku/dsh-pagepin/releases) ![DSH 0.4.1-alpha.1+](https://img.shields.io/badge/DSH-0.4.1--alpha.1%2B-4d6bfe) ![status-alpha](https://img.shields.io/badge/status-alpha-orange) [![MIT](https://img.shields.io/badge/license-MIT-2ea44f)](LICENSE)

English · [中文](README.zh.md)

</div>

![PagePin annotation mode: a compact comment bar, a teardrop number pin, and the hover outline on a demo page](research/screenshots/guest-03-editor.png)

<sub>Playwright screenshot on the bundled demo page. No browser extension and no extra server: PagePin runs inside DSH Desktop's built-in sidebar browser.</sub>

## Highlights

- **Annotate, don't describe**: hover for an outline plus tag, size, color and font; click an element, drag out a region, or drag across text to select it.
- **The composer is the buffer**: every annotation becomes its own quote in the chat box immediately. **Enter** adds it and keeps you annotating; **Ctrl/⌘+Enter** adds it and leaves annotation mode. Nothing is batched on the page.
- **Compact by design**: the editor is one line for the comment, a small actions menu on the left, and a round send arrow on the right; the target carries a single numbered pin. The editor has no title bar, target card, hint row, or footer buttons — only a small floating status bar remains at the bottom of the page.
- **Agent-ready context**: selector, XPath, HTML, role/name, position, computed styles and your comment are wrapped in a structured Markdown blockquote. The composer shows only a short summary until you send the message.
- **Shortcuts follow the pointer**: with the pointer over the page, **Esc**, **Ctrl/⌘+Shift+.** and the editor's **Enter / Ctrl+Enter** work even while keyboard focus is still in the DSH composer. Move the pointer off the page and those keys are no longer intercepted.
- **Feels native**: uses DSH's `--dsw-alias-*` theme tokens and `inputActions.insertQuote()`, keeps each annotation tied to the chat where it started, and ships English and Chinese UI.

## Screenshots

<table>
<tr>
<td width="50%"><img src="research/screenshots/guest-02-hover.png" alt="Hovering an element shows an outline and its tag, size, color and font"><br><sub>Hover: outline plus element metadata</sub></td>
<td width="50%"><img src="research/screenshots/guest-10-editor-menu.png" alt="The actions menu above the compact comment bar"><br><sub>Left menu: add, send, select parent, cancel</sub></td>
</tr>
<tr>
<td width="50%"><img src="research/screenshots/guest-09-context-menu.png" alt="Right-click menu with Ask Agent and Annotate"><br><sub>Right-click: Ask Agent or Annotate</sub></td>
<td width="50%"><img src="research/screenshots/guest-04-text-drag.png" alt="Dragging across a paragraph selects text for annotation"><br><sub>Drag across text to annotate a selection</sub></td>
</tr>
</table>

## Quick start

**Install PagePin in DSH Desktop 0.4.1-alpha.1 or newer. It works in the built-in sidebar browser; it is not a Chrome extension.**

1. Open **Plugins**, turn on **Custom plugin indexes** under **Experimental plugins**, open **Discover**, and choose **Add index source**.
2. Enter the index URL:

   ```text
   https://raw.githubusercontent.com/zxyakusoku/dsh-pagepin/main/market/index.json
   ```

3. Select **PagePin — webpage annotation** and click **Install**. Confirm the source is the GitHub repository `zxyakusoku/dsh-pagepin`.
4. Open the sidebar browser (`Ctrl+T`), load any HTTP(S) page, then right-click it and choose **Annotate** or **Ask Agent** (or press `Ctrl/⌘+Shift+.` while the pointer is over the page).

### Other ways to install

- **npm**: install `dsh-pagepin@0.1.1` from the npm registry in the same plugin dialog. The package is published as [`dsh-pagepin`](https://www.npmjs.com/package/dsh-pagepin); if DSH cannot resolve the unpinned name right away, pin the version.
- **GitHub tag**: install `github:zxyakusoku/dsh-pagepin#v0.1.1` from **Plugins → Add plugin → Install a third-party plugin**.
- **Release tarball**: download `dsh-pagepin-0.1.1.tgz` from the [v0.1.1 release](https://github.com/zxyakusoku/dsh-pagepin/releases/tag/v0.1.1) and install it as a local tarball.
- **Local checkout**: `git clone`, `npm install`, `npm run build`, then add the repository root as a local plugin directory in DSH.

The package has no install scripts and no runtime dependencies; the built `client.js` is committed.

## Usage

### Enter annotation mode

- **Right-click** the page and choose **Annotate** (opens the comment bar for that element) or **Ask Agent** (opens the question bar for that element). Hold **Shift** while right-clicking for the browser's native menu.
- Press **Ctrl/⌘+Shift+.** while the pointer is over the page.
- There is no floating launcher button in the corner of the page.

### Pick a target

- **Element**: click it. Hovering shows an outline and a small metadata card with tag, size, color and font.
- **Region**: drag from a non-text area.
- **Text**: drag across text to select it.

While annotating, the page is blocked for normal clicks; hold **Space** to scroll or interact with the page temporarily.

### Write and add

The editor is a compact bar: an actions icon on the left, a single-line comment field, and a round send arrow on the right.

| Action | What it does |
| --- | --- |
| **Enter** / **Add** | Adds the current annotation to the chat box as its own quote and keeps annotation mode active. |
| **Ctrl/⌘+Enter** / **Send** / send arrow | Adds the current annotation as its own quote and exits annotation mode. |
| **Shift+Enter** | Inserts a newline in the comment field. |
| **Esc** | Closes the actions menu if open; otherwise exits annotation mode. Unsaved comment text asks for confirmation first. |
| **Select parent** | Moves an element annotation to its parent element while keeping the text you typed. |

The left menu also shows the current target (element, region, or text). Each annotation is one independent quote in the composer; to change or remove one, delete its quote with the × on the quote and annotate again. Nothing is sent to the agent automatically: review or edit the draft, then send it as a normal message.

### What reaches the agent

The composer shows a compact quote summary such as:

```text
❝ 网页标注 把主按钮改成品牌橙色，文案换成「立即体验」
```

The full structured prompt stays inside the quote and is serialized as a Markdown blockquote when the message is sent. It includes the page URL and title, viewport, selector, XPath, element HTML, role/name, viewport and page coordinates, computed styles, and your comment. Region and text anchors include the area rectangle, nearby text, selected text and the containing element's selector.

- Credentials in the page URL are stripped; query parameters matching `token`, `secret`, `password`, `auth`, `code`, `key` and `session` are redacted.
- Page text and comments are inserted as plain text, never as HTML. Web content can still contain prompt injection: review the draft before sending.

## How it works

```text
DSH Desktop
  └ dsh-pagepin bundle
      ├ Host + Client (src/client.js)
      │   ├ finds the visible sidebar <webview>
      │   ├ injects the page runtime (src/runtime.js + guestCss.js)
      │   ├ polls state and forwards keys when the pointer is over the page
      │   └ writes the quote with inputActions.insertQuote(fullPrompt, summary)
      └ Page runtime (Shadow DOM)
          ├ hover outline, metadata card, numbered pin
          ├ click / region / text selection
          └ compact editor, actions menu, toolbar and confirm dialogs
```

- The page runtime lives in the page's main world but only touches its own Shadow DOM overlay. It does not expose host APIs to the page.
- The host talks to the page only through `webview.executeJavaScript`, accepts only its own runtime key and owner, and disposes the previous runtime before installing a new one.
- An annotation is bound to the chat where annotation started. Switching chats shows a warning and refuses to write into the wrong draft until you switch back.
- If the composer is not ready, the toolbar shows a waiting state and retries. If writing fails, the toolbar shows an error and offers **Cancel** to restore the editor with the text intact.
- Only one visible `<webview>` is supported. HTTP(S) pages only; `about:blank`, start pages, `chrome://` and DSH's PDF preview are out of scope.

## Tested versions

| PagePin | DSH Desktop | Verification |
| --- | --- | --- |
| **0.1.1** | **0.4.1-alpha.1** | 5 format/validation unit tests; 6 host runtime tests (quote delivery, session isolation, write-failure retry, `insertQuote` preference, pointer shortcut forwarding); 13 Playwright E2E groups against a local page; real Desktop smoke check of right-click entry and the editor; quote delivery verified by host runtime tests and checked against DSH's `InputActions.insertQuote` source (no real-DSH quote screenshot) |

- 0.1.1 is a README and npm metadata update of 0.1.0; the plugin code and tests are unchanged.
- DSH 0.4.1-alpha.1 is the only version tested. The plugin uses internal sidebar `<webview>` and composer `inputActions` hooks, so re-test after a DSH upgrade.
- Real DSH screenshots are kept out of this repository because they contain the author's private workspace and chat list. The screenshots here are generated by the Playwright suite.
- Dark theme is verified against DSH's dark tokens in a standalone page (`research/screenshots/guest-08-dark.png`); a real DSH dark-theme capture is still on the list.

## Limitations

- **No screenshots or image attachments**: annotations carry structured DOM context only. DSH's `<webview>` does not expose `capturePage` to the plugin.
- **No live design tweaks**: the page DOM and styles are never modified; there is no Adjust-style preview.
- **No multi-select append**: one target per annotation. **Ask Agent** opens the editor; it does not send a commentless prompt directly.
- **No DSH global shortcut or browser toolbar button**: entry is the page right-click menu and the page-level `Ctrl/⌘+Shift+.`.
- **Not for split view**: only the single visible sidebar browser is annotated. PDF preview, artifacts, cross-origin iframe contents and page-level Shadow DOM elements are not supported.
- **Unsaved editor text is not persisted**: navigating or refreshing the page loses text that has not been added to the chat box. Quotes already in the composer stay with the composer draft.
- **No `beforeunload` guard**: navigation, refresh and address-bar jumps are not intercepted.
- **Packaging**: distributed through GitHub Releases, the custom DSH index, and npm (`dsh-pagepin`). The community catalog entry is prepared but cannot be submitted until the repository is one day old.

## Repository layout

| Path | Contents |
| --- | --- |
| `package.json`, `cordis.patch.yml`, `index.js` | DSH bundle manifest, patch that inserts the `dsh-pagepin` row, and the Host stub |
| `client.js` | Built client bundle (esbuild IIFE), committed so installs need no build step |
| `src/` | `client.js` (host), `runtime.js` (page runtime), `guestCss.js`, `format.js`, `messages.js` |
| `locale/`, `icon.svg` | Plugin title/description in Chinese and English, plus the icon |
| `market/` | DSH custom plugin index (`index.json`, format 1), its icon, and the community catalog entry draft |
| `tests/` | Unit tests, host runtime tests, Playwright E2E and its fixture page |
| `scripts/` | Build, local preview, fixture extraction and market index validation |
| `demo/` | Single-file demo landing page (“Yejian”) with preview images |
| `docs/` | [Development notes](docs/DEVELOPMENT.md) and [publishing guide](docs/PUBLISHING.md) (Chinese) |
| `research/` | Codex desktop annotation research report and public test screenshots |
| `.github/workflows/ci.yml` | Build freshness, tests, market index check and package content check |

## Development

```bash
npm install
npm run build          # rebuild client.js
npm test               # unit + host tests, then Playwright E2E
npm run preview        # demo page at http://127.0.0.1:8791/index.html
npm run validate:market
```

The E2E test finds Edge or Chrome automatically; set `PAGE_PIN_BROWSER` to point at a specific browser executable. To try local source changes in DSH, re-enable the bundle in the Plugins page (or call `plugin_manager set_plugin` with `include:dsh-pagepin`) after rebuilding.

See [docs/PUBLISHING.md](docs/PUBLISHING.md) for the release process, index validation, updating a version, and submitting to the community catalog.

## Documents

- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): project background, repository layout, verification records and Codex research summary (Chinese).
- [docs/PUBLISHING.md](docs/PUBLISHING.md): release and distribution, custom index updates, npm and community catalog steps (Chinese).
- [research/codex-desktop-annotation.md](research/codex-desktop-annotation.md): evidence-first reverse-engineering report on Codex desktop's sidebar browser annotation (Chinese).
- [demo/README.md](demo/README.md): the demo page and its known annotation targets (Chinese).

## License

MIT, see [LICENSE](LICENSE).