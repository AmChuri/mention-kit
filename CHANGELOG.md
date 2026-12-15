# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.6.2] - 2026-12-15

### Changed

- Releases now publish from GitHub Actions with npm trusted publishing (OIDC): no npm token, provenance on every version. The workflow checks that the release tag matches `package.json`, runs typecheck, tests, and build, publishes pre-releases under the `next` dist-tag, and can be run by hand as a dry run.
- `repository`, `homepage`, and `bugs` in `package.json` use the exact GitHub owner casing (`AmChuri`), which provenance verification compares against.

## [0.6.1] - 2026-12-15

### Fixed

- **Chip avatars disappeared after the next keystroke.** The editor re-renders chips on every input from their DOM attributes, which carried only id, name, and color. Chips now keep their full item, so the avatar stays, and `getNodes()`, `meta.nodes`, and `meta.mentionedUsers` include every field you passed (`avatar`, `meta`, `email`, `details`, custom fields). Shortening a chip with Backspace also keeps its avatar.
- **IME input (Chinese, Japanese, Korean, …) broke while composing.** The editor re-rendered the text mid-composition, which cancelled or garbled the candidate, and the `Enter` that confirms a candidate submitted the comment or picked a suggestion. The editor now waits for `compositionend` before it processes input (once, in both the Chrome and Firefox event orders), and ignores keys that belong to the input method (`isComposing`, and Safari's `keyCode` 229).
- 12 new tests (225 total).

## [0.6.0] - 2026-12-15

### Security

- **Paste and drop no longer insert foreign HTML.** Before, pasted or dropped HTML went straight into the editor: a `<span data-mention-id="…">` from another page became a real mention of any id under any display name, and pasted `<img>` tags made network requests. The editor now handles `paste` and `drop` itself and inserts plain text. Copy/cut write `text/plain` plus an internal `application/x-mention-kit+json` payload; pasting it restores chips only for items the editor already knows (shown as suggestions, inserted, set via `setNodes` / `value` / `defaultValue`, or in static `users` / `items` arrays), with name, color, and avatar taken from the known item. Unknown ids paste as text.
- **Regular-expression denial of service in color validation.** The `rgb()` / `hsl()` check had overlapping quantifiers: a 40,000-character color string blocked the main thread for about 4 seconds. The check is now linear-time and capped at 64 characters.
- **CSS injection in the suggestion dropdown.** Item and trigger `color` values were written to `style.cssText` without validation (for example `red;background-image:url(…)`). They are now validated like chip colors.
- **`palette` entries are validated** before use in chips and in `renderCommentMessageToHTML`, and the HTML renderer escapes colors too.
- **Avatar URLs** are loaded only for `http(s):`, `data:image/`, `blob:`, or relative URLs; other values show initials.

### Changed

- Dragging content out of the editor is disabled (copy/cut + paste covers it safely).
- Color validation also accepts `var(--name)` and the space/slash syntax `rgb(1 2 3 / 50%)`.
- **Smaller install and no duplicated core.** The ESM and CJS builds share one core chunk between `.`, `./react`, and `./vue`, so importing from two entry points no longer bundles the editor twice. The npm package no longer ships `media/` (the packed tarball drops from 743 kB to 149 kB).
- Dev toolchain: Vitest 4, happy-dom 21, Vue 3.5.47; removed the unused `@testing-library/vue`. `yarn audit` reports 0 advisories (was 66, all in dev dependencies — the runtime has no dependencies). Demo site: Vite 8.

### Docs

- **LLM-ready docs:** `llms.txt` and `llms-full.txt` (also shipped in the npm package and served on the demo site), `AGENTS.md` for coding agents, `SECURITY.md`, and JSDoc `@example`s on the public API.
- README: fixed the Persistence section (store `serializeToPersist`, not markdown), added `serializeToPersist` / `parsePersist`, completed the React / Vue props, emits, and ref tables, fixed the Vue `:ref` examples, and added Security and "Using with AI assistants" sections.
- README reorganized for quick reading: table of contents, quick starts that show the full type → store → render loop, a "How it works" section, task-based guides, and a single API reference (now including `<RenderedMessage>` props, live vs. mount-time props, and the `Delete` key).
- Blog post: "Add @mentions to React or Vue without a rich-text framework" on the demo site.
- 48 new tests (213 total).

## [0.5.0] - 2026-07-04

### Added

- **Creatable items** — a trigger can set `allowCreate: true` (and optionally `onCreate(query)` / `createLabel(query)`) to offer a "Create …" row when the typed query matches no existing item. Selecting it mints a new mention chip on the fly — e.g. create a brand-new `#tag`. `onCreate` builds the item (custom id/color); the default is `{ id: query, name: query }`.

### Changed

- **Label-style chips for non-`@` triggers** — chips are now trigger-aware. `@` mentions keep their round avatar (person), while `#`/`/`/`:` render as a label pill with a subtle trigger-char prefix (e.g. `# bug`) and no avatar — so tags read as tags, not people. Applies to the editor and to `renderCommentMessage` / `renderCommentMessageToHTML`. `@` output is unchanged.
- 6 new tests (165 total).

### Docs

- **Demo areas now show a rendered preview after submit** — the React and Vue component demos and the multi-trigger demo render the submitted content as styled chips (via `RenderedMessage` / `renderCommentMessageToHTML`) alongside the stored `@{id}` string, so you can see exactly how a saved comment looks. The multi-trigger demo also lets you create new `#tags` and shows them resolved in the preview.

## [0.4.0] - 2026-07-04

### Added

- **Slash-command actions** — a trigger can set `onSelect(item, ctx)` to run a callback instead of inserting a chip. The typed trigger text is removed first; `ctx.insertText(text)` inserts content at the caret. Great for `/` commands (assign, due date, insert snippet). New `TriggerActionContext` type.
- **Controlled `value`** — React/Vue `<MentionInput>` and the hook/composable accept a `value` prop (persisted `@{id}` string). The editor re-seeds only when `value` changes to something other than its current content (pair with `onChange` + `serializeToPersist`), so typing keeps its caret.
- **Combobox accessibility** — the editable now exposes `aria-autocomplete="list"` and toggles `aria-expanded`, `aria-controls`, and `aria-activedescendant` as the suggestion list opens / navigates / closes; the listbox and each option carry stable ids.
- 6 new tests (159 total), including React-render coverage for controlled `value`.

## [0.3.0] - 2026-07-04

### Added

- **Multiple / custom triggers** — new `triggers` option (`MentionTrigger[]`) lets one editor handle `@` users, `#` tags, `/` commands, `:` emoji, etc. Each trigger has its own `items`, `filter`, `color`, `label`, `renderItem`, `minChars`, and `allowSpaces`. Backward compatible: `users` + `renderUser` are synthesized into the default `@` trigger, so existing setups are unchanged.
- **Async suggestions** — a trigger's `items` may be `(query) => Promise<MentionItem[]>`. Resolution is debounced (`debounce`, opt-in), shows a loading row, and guards against stale/out-of-order responses. Set `serverFiltered: true` when the source already filtered.
- **Custom filter** — per-trigger `filter(item, query)` replaces the built-in case-insensitive `name.includes` matcher.
- **`MentionNode.trigger`** — mentions now record which trigger produced them (absent = `@`). `serializeToText` / `serializeToMarkdown` / `serializeToPersist` emit `<trigger>…` accordingly (e.g. `#{t1}`).
- **`triggerItems` param** on `parsePersist`, `renderCommentMessage`, and `renderCommentMessageToHTML` (optional, trailing) resolves non-`@` tokens back to items. React `<RenderedMessage>` gains a matching `triggerItems` prop. Rendered spans carry `data-mention-trigger` for non-`@` triggers.
- New public types: `MentionTrigger`, `MentionItem`, `TriggerItems`. New examples and demo section.
- 11 new tests (153 total).

## [0.2.1] - 2026-07-04

### Docs

- **New examples** for the v0.2.0 hovercard + theming features: [`examples/react/with-hovercards.tsx`](examples/react/with-hovercards.tsx) (`<RenderedMessage hovercard>`, copyable fields, light/dark `theme` toggle) and [`examples/vue/with-hovercards.vue`](examples/vue/with-hovercards.vue) (`renderCommentMessage` + `attachHovercards` with cleanup on unmount and theme change).
- README examples table updated to list the new files.

### Chore

- **`release` / `release:dry` scripts** — `npm run release` (or `yarn release`) publishes to npm; both pin `--registry https://registry.npmjs.org` so they work through yarn too. `prepublishOnly` now also runs the test suite.

## [0.2.0] - 2026-07-04

### Added

- **Hover user-info cards** — `attachHovercards(root, users, opts?)` wires a floating profile card onto every rendered mention (`renderCommentMessage` / `renderCommentMessageToHTML` output). The card shows a large avatar, name, `meta`, the new `email` row, and any `details[]` rows. Returns a cleanup function.
- **Copy actions** — each info row gets a click-to-copy button (`copyFields`, default on) and the card has a "copy user" button that copies a formatted summary (`copyUser`, default on; pass a function for custom text). Uses `navigator.clipboard` and no-ops where unavailable.
- **`<RenderedMessage hovercard theme={…} />`** (React) — add the `hovercard` prop (`boolean | HovercardOptions`) to enable cards, and `theme` to restyle chips + card. Cards attach/clean up automatically with the component lifecycle.
- **Custom themes** — chip and card styles now read from `--mk-*` CSS variables with the built-in look as the `var()` fallback (default appearance unchanged). Override via plain CSS, or pass a `theme` object (with `light` / `dark` presets) to `createMentionEditor`, React/Vue `MentionInput`, or `RenderedMessage`. New helpers `resolveThemeVars(theme)` and `applyTheme(el, theme)`.
- **`MentionUser.email` / `MentionUser.details[]`** and the `MentionUserDetail` type for richer hovercard content.
- Rendered mention spans (both DOM and HTML output) now carry `data-mention-id` and a `mk-chip` class so hovercards and custom styling can target them.
- 23 new tests (142 total).

## [0.1.2] - 2026-04-21

### Added

- **`serializeToPersist(nodes)`** / **`parsePersist(text, users)`** — first-class `@{userId}` persistence format that round-trips with `renderCommentMessage`/`renderCommentMessageToHTML`. Eliminates the need for custom `nodesToString`/`stringToNodes` helpers.
- **`defaultValue`** prop (React + Vue) — pass a persisted `@{userId}` string directly instead of pre-parsing to `EditorNode[]`. The library handles parsing internally.
- **`setDisabled(value)`** — new instance method. Reactively toggles `contentEditable` after mount. React and Vue bindings now watch the `disabled` prop and call this automatically — no more DOM querySelector hacks.
- **`onFocus` / `onBlur`** callbacks on `MentionEditorOptions`. Wired as props on React `MentionInput` / hook, and as `@focus` / `@blur` emits on Vue `MentionInput`.
- **`meta.mentionedUserIds`** — `string[]` of de-duplicated user IDs in every callback, saves a `.map(u => u.id)`.
- **`el`** — new readonly property on `MentionEditorInstance` exposing the underlying `contentEditable` DOM element for measuring/querying without re-typing.
- **`<RenderedMessage />`** React component — renders a stored `@{userId}` message with styled mention chips. Replaces `dangerouslySetInnerHTML` with a typed, XSS-safe component.
- 21 new tests (119 total).

## [0.1.1] - 2026-04-21

### Changed

- **Breaking:** `onChange` and `onSubmit` callback signature changed from `(data: EditorCallbackData) => void` to `(text: string, meta: EditorCallbackMeta) => void`. Text is now the primary first argument; `nodes` and `mentionedUsers` are in the second `meta` argument for power users.
- Renamed `EditorCallbackData` to `EditorCallbackMeta` (no longer contains `text`).
- Vue emits updated: `@change="(text, meta) => ..."` and `@submit="(text, meta) => ..."`.

## [0.1.0] - 2026-04-20

### Added

- Headless mention editor core built on `contentEditable`
- `createMentionEditor()` — vanilla JS factory
- `serializeToText()` / `serializeToMarkdown()` — serialisation helpers
- `renderCommentMessage()` / `renderCommentMessageToHTML()` — re-render stored mentions
- `DEFAULT_MENTION_PALETTE` — customisable color palette
- **React bindings** (`@cursortag/mention-kit/react`)
  - `<MentionInput />` drop-in component
  - `useMentionEditor()` hook for custom containers (MUI, shadcn, etc.)
- **Vue 3 bindings** (`@cursortag/mention-kit/vue`)
  - `<MentionInput />` drop-in component with `@change` / `@submit` emits
  - `useMentionEditor()` composable with reactive getter support
- Keyboard navigation: `@` to open, `↑↓` to navigate, `Enter`/`Tab` to select, `Escape` to close
- Chip backspace: shrinks display name word-by-word, then removes
- Selection deletion: correctly handles expanded selections spanning chips
- Custom palette support via `palette` option
- Per-user color override via `MentionUser.color`
- Custom dropdown renderer via `renderUser` option
- Dual CJS + ESM builds with full `.d.ts` types
- GitHub Pages demo site with live interactive examples

[0.5.0]: https://github.com/amchuri/mention-kit/releases/tag/v0.5.0
[0.4.0]: https://github.com/amchuri/mention-kit/releases/tag/v0.4.0
[0.3.0]: https://github.com/amchuri/mention-kit/releases/tag/v0.3.0
[0.2.1]: https://github.com/amchuri/mention-kit/releases/tag/v0.2.1
[0.2.0]: https://github.com/amchuri/mention-kit/releases/tag/v0.2.0
[0.1.2]: https://github.com/amchuri/mention-kit/releases/tag/v0.1.2
[0.1.1]: https://github.com/amchuri/mention-kit/releases/tag/v0.1.1
[0.1.0]: https://github.com/amchuri/mention-kit/releases/tag/v0.1.0
