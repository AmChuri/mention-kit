# mention-kit

<p align="center">
  <img src="https://raw.githubusercontent.com/amchuri/mention-kit/main/media/banner.svg" alt="mention-kit — headless mention editor" width="100%" />
</p>

<p align="center">
  <strong>Headless, zero-dependency TypeScript @mention editor</strong><br/>
  Built on <code>contentEditable</code>. Works with React, Vue 3, or vanilla JS.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@cursortag/mention-kit"><img src="https://img.shields.io/npm/v/@cursortag/mention-kit?color=7c3aed&label=npm" alt="npm version" /></a>
  <a href="https://github.com/amchuri/mention-kit/blob/main/LICENSE"><img src="https://img.shields.io/npm/l/@cursortag/mention-kit?color=059669" alt="license" /></a>
  <a href="https://www.npmjs.com/package/@cursortag/mention-kit"><img src="https://img.shields.io/npm/dt/@cursortag/mention-kit?color=0891b2" alt="downloads" /></a>
  <a href="https://amchuri.github.io/mention-kit/"><img src="https://img.shields.io/badge/demo-live-d97706" alt="demo" /></a>
</p>

Add `@people`, `#tags`, and `/commands` to any comment box or chat input. mention-kit gives you the editor, the dropdown, and safe rendering. You keep full control of the markup and styling.

**[Live demo](https://amchuri.github.io/mention-kit/)** · **[Blog: add @mentions without a rich-text framework](https://amchuri.github.io/mention-kit/blog/headless-mention-editor/)** · **[Docs for AI assistants](#using-with-ai-assistants)**

<!--
  DEMO MEDIA (drop-in — recorded GIFs render here once added; nothing breaks until then).
  Record ~8–12s clips against the live demo (e.g. with Kap / LICEcap / QuickTime), 640px wide,
  save under media/, and uncomment the matching line:

  ![Overview](media/demo.gif)
  ![Multiple triggers + creatable tags](media/triggers.gif)
  ![Async / commands](media/async.gif)
  ![Hovercards + themes](media/hovercards.gif)
-->

## Contents

- [Features](#features)
- [Install](#install)
- [Quick start](#quick-start) — React, Vue 3, vanilla JS
- [How it works: store ids, render later](#how-it-works-store-ids-render-later)
- Guides
  - [Multiple triggers: #tags, /commands, :emoji](#multiple-triggers)
  - [Async search](#async-search)
  - [Create new items](#create-new-items)
  - [Slash commands](#slash-commands)
  - [Controlled value](#controlled-value)
  - [Hover cards](#hover-cards)
  - [Styling and theming](#styling-and-theming)
  - [Custom containers (hooks, composables, UI kits)](#custom-containers)
- [API reference](#api-reference)
- [Security](#security)
- [Using with AI assistants](#using-with-ai-assistants)
- [Examples](#examples)

---

## Features

- **Zero dependencies.** About 10 kB min+gzip. ESM + CommonJS, full TypeScript types.
- **React, Vue 3, vanilla JS.** A drop-in component, a hook / composable, or a plain function.
- **Headless.** Renders one plain `<div>`. Style it with Tailwind, MUI, shadcn, or your own CSS.
- **Multiple triggers.** `@` people, `#` tags, `/` commands, `:` emoji. Each has its own data, color, and filter.
- **Async search** with debounce and a loading state. **Creatable items** ("Create #new-tag").
- **Slash commands.** A trigger can run an action instead of inserting a chip.
- **Safe storage and rendering.** Mentions store as `@{id}` tokens. Render helpers escape all user text.
- **Hover cards** with avatar, details, and copy buttons. **Theming** with `--mk-*` CSS variables.
- **Accessible.** ARIA combobox pattern, keyboard first.
- **Paste-safe.** Paste and drop insert plain text, so copied HTML cannot forge mentions.

---

## Install

```bash
npm install @cursortag/mention-kit
# or: yarn add @cursortag/mention-kit / pnpm add @cursortag/mention-kit
```

React (17+) and Vue (3+) are optional peer dependencies. Install only the one you use.

| Import from                    | You get                                                         |
| ------------------------------ | --------------------------------------------------------------- |
| `@cursortag/mention-kit`       | `createMentionEditor` and all helpers (vanilla JS)              |
| `@cursortag/mention-kit/react` | `MentionInput`, `useMentionEditor`, `RenderedMessage` + helpers |
| `@cursortag/mention-kit/vue`   | `MentionInput`, `useMentionEditor` + helpers                    |

---

## Quick start

Each example does the full loop: type a comment, store it, show it.

### React

```tsx
import { useRef, useState } from 'react';
import {
  MentionInput,
  RenderedMessage,
  serializeToPersist,
  type MentionEditorInstance,
} from '@cursortag/mention-kit/react';

const users = [
  { id: 'u1', name: 'Alice Johnson', meta: 'Engineering' },
  { id: 'u2', name: 'Bob Smith', meta: 'Design' },
];

export function Comments() {
  const input = useRef<MentionEditorInstance>(null);
  const [comments, setComments] = useState<string[]>([]);

  return (
    <>
      {comments.map((stored, i) => (
        <p key={i}>
          <RenderedMessage message={stored} users={users} />
        </p>
      ))}

      <MentionInput
        ref={input}
        users={users}
        placeholder="Write a comment… (type @ to mention)"
        className="comment-box"
        onSubmit={(_text, { nodes }) => {
          setComments((prev) => [...prev, serializeToPersist(nodes)]); // "Hi @{u1}"
          input.current?.clear();
        }}
      />
    </>
  );
}
```

### Vue 3

```vue
<script setup lang="ts">
import { ref } from 'vue';
import {
  MentionInput,
  renderCommentMessageToHTML,
  serializeToPersist,
  type EditorCallbackMeta,
  type MentionEditorInstance,
} from '@cursortag/mention-kit/vue';

const users = [
  { id: 'u1', name: 'Alice Johnson', meta: 'Engineering' },
  { id: 'u2', name: 'Bob Smith', meta: 'Design' },
];
const comments = ref<string[]>([]);
const input = ref<MentionEditorInstance | null>(null);

function onSubmit(_text: string, { nodes }: EditorCallbackMeta) {
  comments.value.push(serializeToPersist(nodes)); // "Hi @{u1}"
  input.value?.clear();
}
</script>

<template>
  <!-- renderCommentMessageToHTML escapes all user text, so v-html is safe here. -->
  <p
    v-for="(stored, i) in comments"
    :key="i"
    v-html="renderCommentMessageToHTML(stored, users)"
  />

  <MentionInput
    ref="input"
    :users="users"
    placeholder="Write a comment… (type @ to mention)"
    class="comment-box"
    @submit="onSubmit"
  />
</template>
```

### Vanilla JS

```ts
import {
  createMentionEditor,
  renderCommentMessageToHTML,
  serializeToPersist,
} from '@cursortag/mention-kit';

const users = [
  { id: 'u1', name: 'Alice Johnson' },
  { id: 'u2', name: 'Bob Smith' },
];
const list = document.getElementById('comments')!;

const editor = createMentionEditor({
  container: document.getElementById('editor')!,
  users,
  placeholder: 'Write a comment… (type @ to mention)',
  onSubmit: (_text, { nodes }) => {
    const stored = serializeToPersist(nodes); // "Hi @{u1}"
    const p = document.createElement('p');
    p.innerHTML = renderCommentMessageToHTML(stored, users); // escaped, safe
    list.append(p);
    editor.clear();
  },
});

// When you remove the editor from the page:
// editor.destroy();
```

**Style the container.** The editor fills the element you give it. The placeholder is absolutely positioned, so give the container `position: relative`:

```css
.comment-box {
  position: relative;
  min-height: 80px;
  padding: 8px 12px;
  border: 1px solid #d0d7de;
  border-radius: 8px;
}
```

---

## How it works: store ids, render later

`onChange` and `onSubmit` get two arguments:

```ts
onSubmit: (text: string, meta: EditorCallbackMeta) => void;
```

| Argument                | Type            | Use it for                                                 |
| ----------------------- | --------------- | ---------------------------------------------------------- |
| `text`                  | `string`        | Display text, e.g. `"Hi @Alice Johnson"`. Not for storage. |
| `meta.nodes`            | `EditorNode[]`  | The document. Pass it to `serializeToPersist`.             |
| `meta.mentionedUserIds` | `string[]`      | Ids to notify (de-duplicated).                             |
| `meta.mentionedUsers`   | `MentionUser[]` | The mentioned users (de-duplicated).                       |

The recommended flow:

1. **Store** `serializeToPersist(meta.nodes)`. Mentions become id tokens: `"Great work @{u1}, see #{t7}"`.
2. **Notify** `meta.mentionedUserIds`.
3. **Render** the stored string with `<RenderedMessage>` (React), `renderCommentMessage` (DOM nodes), or `renderCommentMessageToHTML` (an escaped HTML string; also works on the server).
4. **Edit** it later: pass it as `value` / `defaultValue`, or call `editor.setNodes(parsePersist(stored, users))`.

Because you store ids, not names, a renamed user shows their new name in every old comment.

> Do not render stored strings with `innerHTML` or `dangerouslySetInnerHTML` yourself. Use the render helpers: they escape names and text.

---

## Guides

### Multiple triggers

By default the editor has one `@` trigger that uses `users`. Pass `triggers` to add more. `triggers` replaces the `users` shorthand, so include `@` in it if you want it.

```ts
createMentionEditor({
  container,
  users: [], // ignored when `triggers` is set
  triggers: [
    { trigger: '@', items: people, color: '#7c3aed' },
    { trigger: '#', items: tags, color: '#0891b2', label: 'Add a tag' },
    { trigger: ':', items: emoji, label: 'Emoji' },
  ],
});
```

`@` mentions render as chips with an avatar. Other triggers render as label pills, e.g. `# bug`. They store as `<trigger>{id}`, e.g. `#{t1}`.

To render or parse stored content that has non-`@` tokens, pass the item lists as `triggerItems`:

```tsx
const triggerItems = [{ trigger: '#', items: tags }];

<RenderedMessage message={stored} users={people} triggerItems={triggerItems} />; // React
renderCommentMessageToHTML(stored, people, undefined, triggerItems); // anywhere
parsePersist(stored, people, triggerItems); // back to EditorNode[]
```

React and Vue `<MentionInput>` take `triggers` as a prop. All trigger options are in [Trigger options](#trigger-options).

### Async search

Make `items` a function. It gets the query and returns items or a `Promise` of items. The dropdown shows a loading row while it waits, and drops stale responses.

```ts
{
  trigger: '@',
  debounce: 200,         // wait 200 ms after the last keystroke
  minChars: 1,           // open after one character
  serverFiltered: true,  // the server already filtered; skip local filtering
  items: async (query) => {
    const res = await fetch(`/api/users?q=${encodeURIComponent(query)}`);
    return res.json(); // [{ id, name, ... }]
  },
}
```

### Create new items

Set `allowCreate: true` (or give `onCreate`). When the query matches no item, the dropdown offers a **Create "…"** row.

```ts
{
  trigger: '#',
  items: tags,
  allowCreate: true,
  // Optional. Default: { id: query, name: query }
  onCreate: (query) => ({ id: `tag:${query}`, name: query, color: '#0891b2' }),
}
```

The new item stores like any other, e.g. `#{tag:release}`. To render it later, add it to the `triggerItems` you pass to the render helpers.

### Slash commands

Give a trigger `onSelect`. Selecting an item then runs your callback instead of inserting a chip. The typed `/command` text is removed first. Use `ctx.insertText(text)` to insert text at the caret.

```ts
{
  trigger: '/',
  items: [
    { id: 'date', name: 'date', meta: 'Insert today' },
    { id: 'assign', name: 'assign', meta: 'Assign to a teammate' },
  ],
  onSelect: (item, ctx) => {
    if (item.id === 'date') ctx.insertText(new Date().toISOString().slice(0, 10));
    else openAssignDialog();
  },
}
```

### Controlled value

Pass `value` (a stored `@{id}` string) and update it from `onChange`. The editor re-syncs only when `value` differs from its content, so the caret does not jump while typing.

```tsx
// React
const [value, setValue] = useState('Hi @{u1}');

<MentionInput
  users={users}
  value={value}
  onChange={(_text, { nodes }) => setValue(serializeToPersist(nodes))}
/>;
```

```vue
<!-- Vue -->
<MentionInput
  :users="users"
  :value="value"
  @change="(_text, { nodes }) => (value = serializeToPersist(nodes))"
/>
```

`value` also works on `useMentionEditor`. For a starting value without control, use `defaultValue` (stored string) or `defaultNodes` (`EditorNode[]`).

### Hover cards

Show a profile card when a reader hovers a mention in a rendered message. Add the fields you want to show to your users:

```ts
const users = [
  {
    id: 'u1',
    name: 'Alice Johnson',
    meta: 'Staff Engineer',
    avatar: 'https://example.com/alice.png',
    email: 'alice@example.com', // copyable row
    details: [
      { label: 'Team', value: 'Platform' },
      {
        label: 'Slack',
        value: '@alice',
        href: 'https://example.slack.com/team/alice',
      },
    ],
  },
];
```

**React:** add `hovercard` to `<RenderedMessage>`.

```tsx
<RenderedMessage message={stored} users={users} hovercard />

<RenderedMessage
  message={stored}
  users={users}
  hovercard={{ copyFields: true, copyUser: (u) => `${u.name} <${u.email}>` }}
/>
```

**Vue / vanilla:** render the message, then call `attachHovercards`. It returns a cleanup function. Call it on unmount.

```ts
import {
  renderCommentMessageToHTML,
  attachHovercards,
} from '@cursortag/mention-kit';

container.innerHTML = renderCommentMessageToHTML(stored, users); // escaped
const cleanup = attachHovercards(container, users, { openDelay: 180 });
// later: cleanup();
```

| Option       | Type                          | Default | Description                      |
| ------------ | ----------------------------- | ------- | -------------------------------- |
| `openDelay`  | `number`                      | `180`   | ms before the card opens         |
| `closeDelay` | `number`                      | `140`   | ms before the card closes        |
| `copyFields` | `boolean`                     | `true`  | Copy button on each row          |
| `copyUser`   | `boolean \| (user) => string` | `true`  | "Copy user" button, and its text |
| `render`     | `(user) => HTMLElement`       | —       | Replace the whole card body      |
| `theme`      | `MentionTheme`                | —       | Theme for the card               |
| `className`  | `string`                      | —       | Extra class on the card          |

Copy buttons use `navigator.clipboard`. Where it is not available, they do nothing.

### Styling and theming

**Colors.** A mention uses `user.color` if set. Otherwise it gets a stable color from the palette, based on its id.

```ts
import { DEFAULT_MENTION_PALETTE } from '@cursortag/mention-kit';

createMentionEditor({ ..., palette: ['#e11d48', '#0ea5e9', '#16a34a'] });
createMentionEditor({ ..., palette: [...DEFAULT_MENTION_PALETTE, '#f59e0b'] });
```

Colors can be hex, `rgb()` / `hsl()`, a named color, or `var(--name)`. Other values fall back to the palette (see [Security](#security)).

**Theme with CSS.** Chips and hover cards read `--mk-*` CSS variables. Set them on any ancestor of the chips, or on `.mk-hovercard` for the card:

```css
.comments {
  --mk-chip-bg: #eef2ff;
  --mk-chip-text: #4338ca;
  --mk-chip-radius: 6px;
}
.mk-hovercard {
  --mk-card-bg: #0b1220;
  --mk-card-text: #e2e8f0;
  --mk-accent: #60a5fa;
}
```

**Theme with JS.** Pass a `theme` object to `<MentionInput>`, `<RenderedMessage>`, the Vue component, or `createMentionEditor`. A `light` or `dark` preset sets the card colors. Your keys override it.

```tsx
<RenderedMessage
  message={stored}
  users={users}
  hovercard
  theme={{ preset: 'dark' }}
/>
```

| Theme key    | CSS variable       | Applies to           |
| ------------ | ------------------ | -------------------- |
| `preset`     | (seeds card vars)  | `'light'` / `'dark'` |
| `chipBg`     | `--mk-chip-bg`     | chip background      |
| `chipText`   | `--mk-chip-text`   | chip text            |
| `chipRadius` | `--mk-chip-radius` | chip corners         |
| `cardBg`     | `--mk-card-bg`     | card background      |
| `cardText`   | `--mk-card-text`   | card text            |
| `cardMuted`  | `--mk-card-muted`  | labels / meta        |
| `cardBorder` | `--mk-card-border` | card border          |
| `cardShadow` | `--mk-card-shadow` | card shadow          |
| `cardRadius` | `--mk-card-radius` | card corners         |
| `accent`     | `--mk-accent`      | copy buttons / links |

`resolveThemeVars(theme)` returns the `{ '--mk-*': value }` map. `applyTheme(el, theme)` writes it onto an element.

### Custom containers

Use the hook (React) or composable (Vue) when you want to own the container element, for example inside a UI kit.

**React — `useMentionEditor`.** Put `containerRef` on any element:

```tsx
import {
  useMentionEditor,
  serializeToPersist,
} from '@cursortag/mention-kit/react';

function CommentField() {
  const editor = useMentionEditor({
    users,
    onSubmit: (_text, { nodes }) => {
      save(serializeToPersist(nodes));
      editor.clear();
    },
  });

  return <div ref={editor.containerRef} className="comment-box" />;
}
```

With MUI: `<Box ref={editor.containerRef} sx={{ border: 1, borderRadius: 1, p: 1.5, minHeight: 80, position: 'relative' }} />`.

**Vue — `useMentionEditor`.** Bind with `:ref`:

```vue
<script setup lang="ts">
import {
  useMentionEditor,
  serializeToPersist,
} from '@cursortag/mention-kit/vue';

const editor = useMentionEditor({
  get users() {
    return users.value; // a getter keeps the list reactive
  },
  onSubmit: (_text, { nodes }) => {
    save(serializeToPersist(nodes));
    editor.clear();
  },
});
</script>

<template>
  <div :ref="editor.containerRef" class="comment-box" />
</template>
```

**UI kits (Element Plus, Vuetify, …).** `containerRef` must be a plain DOM element. A ref on a component such as `<el-input>` gives a component instance, not an element. Put the ref on a `<div>` and give it the kit's input class, e.g. `<div :ref="editor.containerRef" class="el-textarea__inner" />`.

---

## API reference

### React (`@cursortag/mention-kit/react`)

#### `<MentionInput />`

Renders one `<div>` and mounts the editor in it. All editor options are props.

| Prop              | Type                               | Description                                   |
| ----------------- | ---------------------------------- | --------------------------------------------- |
| `users`           | `MentionUser[]`                    | People for the default `@` trigger            |
| `triggers`        | `MentionTrigger[]`                 | Custom / multiple triggers (replaces `users`) |
| `onSubmit`        | `(text, meta) => void`             | Called on `Enter`                             |
| `onChange`        | `(text, meta) => void`             | Called on every edit                          |
| `onFocus`         | `() => void`                       | Editor gained focus                           |
| `onBlur`          | `() => void`                       | Editor lost focus                             |
| `value`           | `string`                           | Controlled stored `@{id}` string              |
| `defaultValue`    | `string`                           | Initial stored `@{id}` string                 |
| `defaultNodes`    | `EditorNode[]`                     | Initial content as nodes                      |
| `placeholder`     | `string`                           | Placeholder text                              |
| `disabled`        | `boolean`                          | Disable editing                               |
| `maxSuggestions`  | `number`                           | Max dropdown rows (default `8`)               |
| `palette`         | `string[]`                         | Fallback chip colors                          |
| `theme`           | `MentionTheme`                     | Theme as `--mk-*` CSS variables               |
| `renderUser`      | `(user, selected) => HTMLElement`  | Custom dropdown row                           |
| `popoverPosition` | `{ top?, left?, bottom?, right? }` | Fixed dropdown position                       |
| `className`       | `string`                           | Class on the container `<div>`                |
| `style`           | `CSSProperties`                    | Inline style on the container `<div>`         |

**Live vs. mount-time props.** `users`, `onChange`, `onSubmit`, `placeholder`, `disabled`, and `value` update live. All other props are read once, when the editor mounts. To change `triggers` or `theme` later, remount with a new `key`, or make trigger `items` a function that reads current data from a ref.

**Ref** (`useRef<MentionEditorInstance>`):

| Member                   | Description                                         |
| ------------------------ | --------------------------------------------------- |
| `getNodes()`             | Current content as `EditorNode[]`                   |
| `setNodes(nodes, emit?)` | Replace content. `emit: true` also fires `onChange` |
| `clear()`                | Remove all content                                  |
| `focus()`                | Focus the editor, caret at the end                  |
| `setPlaceholder(text)`   | Change the placeholder                              |
| `setDisabled(value)`     | Enable or disable editing                           |
| `destroy()`              | Tear down (the component does this on unmount)      |
| `el`                     | The `contentEditable` element                       |

#### `useMentionEditor(options)`

Same options as `<MentionInput>` (except `className` / `style`). Returns `containerRef` (attach it to your element), `el`, and the ref methods above except `destroy` (cleanup is automatic).

#### `<RenderedMessage />`

Renders a stored string as text and chips. Use it instead of `dangerouslySetInnerHTML`.

| Prop           | Type                          | Description                           |
| -------------- | ----------------------------- | ------------------------------------- |
| `message`      | `string`                      | Stored string, e.g. `"Hi @{u1}"`      |
| `users`        | `MentionUser[]`               | Resolves `@{id}` tokens to names      |
| `triggerItems` | `TriggerItems[]`              | Resolves other tokens, e.g. `#{t1}`   |
| `hovercard`    | `boolean \| HovercardOptions` | Show hover cards                      |
| `theme`        | `MentionTheme`                | Theme for chips and cards             |
| `palette`      | `string[]`                    | Fallback chip colors                  |
| `className`    | `string`                      | Class on the wrapping `<span>`        |
| `style`        | `CSSProperties`               | Inline style on the wrapping `<span>` |

Memoize object props (`users`, `triggerItems`, `hovercard`, `theme`). A new object on every render re-renders the message.

### Vue 3 (`@cursortag/mention-kit/vue`)

#### `<MentionInput />`

| Prop             | Type               | Description                                   |
| ---------------- | ------------------ | --------------------------------------------- |
| `users`          | `MentionUser[]`    | People for the default `@` trigger (required) |
| `triggers`       | `MentionTrigger[]` | Custom / multiple triggers                    |
| `value`          | `string`           | Controlled stored `@{id}` string              |
| `defaultValue`   | `string`           | Initial stored `@{id}` string                 |
| `defaultNodes`   | `EditorNode[]`     | Initial content as nodes                      |
| `placeholder`    | `string`           | Placeholder text                              |
| `disabled`       | `boolean`          | Disable editing                               |
| `maxSuggestions` | `number`           | Max dropdown rows (default `8`)               |
| `palette`        | `string[]`         | Fallback chip colors                          |
| `theme`          | `MentionTheme`     | Theme as `--mk-*` CSS variables               |

| Event    | Payload                                    | When            |
| -------- | ------------------------------------------ | --------------- |
| `submit` | `(text: string, meta: EditorCallbackMeta)` | `Enter` pressed |
| `change` | `(text: string, meta: EditorCallbackMeta)` | Every edit      |
| `focus`  | —                                          | Editor focused  |
| `blur`   | —                                          | Editor blurred  |

Template ref exposes `getNodes`, `setNodes`, `clear`, `focus`, `setPlaceholder`, `setDisabled`, and `el`.

#### `useMentionEditor(options)`

Same as the React hook. Bind `containerRef` with `:ref`. Use a `get users()` getter for a reactive list.

There is no Vue render component. Use `v-html="renderCommentMessageToHTML(stored, users)"` (escaped) or `renderCommentMessage` + `attachHovercards`.

### Core (`@cursortag/mention-kit`)

Everything below except `createMentionEditor` is also exported from `/react` and `/vue`.

| Export                                                               | Returns                     | Use                                                                    |
| -------------------------------------------------------------------- | --------------------------- | ---------------------------------------------------------------------- |
| `createMentionEditor(options)`                                       | `MentionEditorInstance`     | Mount an editor in `options.container`. Call `destroy()` to remove it. |
| `serializeToPersist(nodes)`                                          | `string`                    | **Storage format:** `"Hi @{u1} #{t1}"`                                 |
| `parsePersist(stored, users, triggerItems?)`                         | `EditorNode[]`              | Stored string back to nodes (unknown ids: "Unknown User")              |
| `renderCommentMessage(stored, users, palette?, triggerItems?)`       | `(string \| HTMLElement)[]` | Text + chip elements to append to the DOM                              |
| `renderCommentMessageToHTML(stored, users, palette?, triggerItems?)` | `string`                    | Escaped HTML string. No DOM needed (works on the server)               |
| `serializeToText(nodes)`                                             | `string`                    | Plain text: `"Hi @Alice Johnson"`                                      |
| `serializeToMarkdown(nodes)`                                         | `string`                    | Export: `"Hi @[Alice Johnson](u1)"`. Not read by the render helpers    |
| `attachHovercards(root, users, options?)`                            | `() => void` (cleanup)      | Hover cards on rendered mentions inside `root`                         |
| `resolveThemeVars(theme)`                                            | `Record<string, string>`    | Theme object to `--mk-*` variables                                     |
| `applyTheme(el, theme)`                                              | `void`                      | Write theme variables onto an element                                  |
| `DEFAULT_MENTION_PALETTE`                                            | `string[]`                  | Built-in chip colors                                                   |

`createMentionEditor` options: `container` (required), `users`, `triggers`, `onChange`, `onSubmit`, `onFocus`, `onBlur`, `placeholder`, `disabled`, `maxSuggestions`, `palette`, `theme`, `renderUser`, `popoverPosition`. They match the React props above.

### Trigger options

| Field            | Type                                           | Default         | Description                               |
| ---------------- | ---------------------------------------------- | --------------- | ----------------------------------------- |
| `trigger`        | `string`                                       | —               | Single trigger char (`@`, `#`, `/`, `:`)  |
| `items`          | `MentionItem[] \| (query) => Items \| Promise` | —               | Static list or a (async) search function  |
| `filter`         | `(item, query) => boolean`                     | `name.includes` | Custom matcher                            |
| `serverFiltered` | `boolean`                                      | `false`         | Skip local filtering (source pre-filters) |
| `debounce`       | `number`                                       | `0`             | ms to debounce async `items()`            |
| `minChars`       | `number`                                       | `0`             | Min query length before opening           |
| `allowSpaces`    | `boolean`                                      | `false`         | Allow spaces inside the query             |
| `maxSuggestions` | `number`                                       | top-level       | Max rows shown                            |
| `color`          | `string`                                       | palette         | Default chip color for this trigger       |
| `label`          | `string`                                       | see note        | Dropdown header                           |
| `renderItem`     | `(item, selected) => HTMLElement`              | —               | Custom row renderer                       |
| `onSelect`       | `(item, ctx) => void`                          | —               | Slash-command mode (see below)            |
| `allowCreate`    | `boolean`                                      | `false`         | Offer a "Create …" row for new items      |
| `onCreate`       | `(query) => MentionItem`                       | —               | Build the created item (implies create)   |
| `createLabel`    | `(query) => string`                            | `Create "<q>"`  | Label for the "Create …" row              |

`label` defaults to "Mention someone" for `@` and "Insert <trigger>" for others. A trigger with `onCreate` has `allowCreate` on.

### Keyboard

| Key             | Dropdown open               | Dropdown closed                                     |
| --------------- | --------------------------- | --------------------------------------------------- |
| `↑` / `↓`       | Move the highlight          | —                                                   |
| `Enter` / `Tab` | Insert the highlighted item | `Enter` submits (calls `onSubmit`)                  |
| `Escape`        | Close the dropdown          | —                                                   |
| `Shift+Enter`   | —                           | New line                                            |
| `Backspace`     | —                           | Next to a chip: remove its last word, then the chip |
| `Delete`        | —                           | Same as `Backspace`, forwards (first word)          |

Without `onSubmit`, `Enter` inserts a new line.

### Accessibility

The editor uses the ARIA combobox pattern. The editable has `role="textbox"`, `aria-multiline`, and `aria-autocomplete="list"`. While the dropdown is open it sets `aria-expanded`, `aria-controls`, and `aria-activedescendant`. The dropdown is a `role="listbox"` with `role="option"` rows. The placeholder is also the editable's `aria-label`.

Input methods (IME) for Chinese, Japanese, Korean, and other languages work normally: the editor waits for a composition to finish before it updates, and the `Enter` that confirms a candidate never submits or picks a suggestion.

### Types

```ts
interface MentionUser {
  id: string;
  name: string;
  avatar?: string; // URL — shown in chip avatar
  meta?: string; // Subtitle shown in dropdown + hovercard
  color?: string; // CSS color — overrides palette
  email?: string; // Copyable row in the hovercard
  details?: MentionUserDetail[]; // Extra hovercard rows
  [key: string]: unknown;
}

interface MentionUserDetail {
  label: string;
  value: string;
  copyable?: boolean; // default true
  href?: string; // renders value as a link (http(s)/mailto/tel)
}

type MentionItem = MentionUser; // items a trigger can suggest

interface MentionTrigger {
  trigger: string; // single char: '@', '#', '/', ':'
  items:
    | MentionItem[]
    | ((query: string) => MentionItem[] | Promise<MentionItem[]>);
  filter?: (item: MentionItem, query: string) => boolean;
  serverFiltered?: boolean; // items() already filtered — skip local filter
  debounce?: number; // ms, for async items() (default 0)
  minChars?: number; // default 0
  allowSpaces?: boolean; // default false
  maxSuggestions?: number;
  color?: string;
  label?: string;
  renderItem?: (item: MentionItem, selected: boolean) => HTMLElement;
  onSelect?: (item: MentionItem, ctx: TriggerActionContext) => void; // slash-command mode
  allowCreate?: boolean; // offer a "Create …" row for unmatched queries
  onCreate?: (query: string) => MentionItem; // build the created item
  createLabel?: (query: string) => string; // "Create …" row label
}

interface TriggerActionContext {
  trigger: string; // the trigger char that fired
  insertText: (text: string) => void; // insert text at the caret
}

// Item lists per trigger char, for parsing/rendering stored multi-trigger content
interface TriggerItems {
  trigger: string;
  items: MentionItem[];
}

type TextNode = { type: 'text'; text: string };
type MentionNode = {
  type: 'mention';
  user: MentionUser;
  displayName: string;
  trigger?: string; // absent means '@'
};
type EditorNode = TextNode | MentionNode;

interface EditorCallbackMeta {
  nodes: EditorNode[];
  mentionedUsers: MentionUser[];
  mentionedUserIds: string[];
}

interface MentionEditorInstance {
  getNodes: () => EditorNode[];
  setNodes: (nodes: EditorNode[], emit?: boolean) => void;
  focus: () => void;
  clear: () => void;
  destroy: () => void;
  setPlaceholder: (text: string) => void;
  setDisabled: (value: boolean) => void;
  readonly el: HTMLElement; // the contentEditable element
}
```

---

## Security

From **0.6.0**:

- **Paste and drop insert plain text.** Pasted HTML never enters the editor. A forged `data-mention-id` span cannot become a mention, and pasted `<img>` tags load nothing.
- **Copy and paste between editors keeps chips, safely.** Copy and cut also write an internal `application/x-mention-kit+json` format. On paste, a chip comes back only if the editor already knows that item: it was suggested, inserted, set via `setNodes` / `value` / `defaultValue`, or is in a static `users` / `items` list. Its name, color, and avatar come from that item, not from the clipboard. Unknown ids paste as text, e.g. `@Alice`.
- **Dragging content out of the editor is disabled.** Drops from outside insert plain text.
- **Colors are validated.** `color` and `palette` values must be hex, `rgb()` / `rgba()` / `hsl()` / `hsla()`, a named color, or `var(--name)`, at most 64 characters. Anything else falls back to the palette.
- **Avatar URLs** load only from `http(s):`, `data:image/`, `blob:`, or relative URLs. Otherwise the chip shows initials.
- **Render helpers escape everything:** names, ids, trigger characters, and colors.
- **No runtime dependencies.**

**On your server:** treat ids in stored strings as untrusted. Notify from `meta.mentionedUserIds`, and check that the author may mention each id. Known limitation: text typed literally as `@{u1}` is stored as is and renders as a mention of `u1`. Anyone can also send such a string to your API directly, so the server check is the real guard.

**Report a vulnerability** privately through a [GitHub security advisory](https://github.com/amchuri/mention-kit/security/advisories/new). See [SECURITY.md](./SECURITY.md).

---

## Using with AI assistants

mention-kit ships docs written for coding assistants (Claude, Copilot, Cursor, ChatGPT):

- [`llms.txt`](https://raw.githubusercontent.com/amchuri/mention-kit/main/llms.txt) — short index ([llmstxt.org](https://llmstxt.org) format)
- [`llms-full.txt`](https://raw.githubusercontent.com/amchuri/mention-kit/main/llms-full.txt) — the whole API, recipes, and do / don't rules in one file
- Installed copy: `node_modules/@cursortag/mention-kit/llms-full.txt`

Paste this into your assistant:

```text
Read node_modules/@cursortag/mention-kit/llms-full.txt and follow its "Rules for AI assistants" when you write code that uses mention-kit.
```

---

## Examples

Runnable examples are in [`examples/`](./examples):

| File                                                                         | Shows                                                              |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [`examples/react/basic.tsx`](./examples/react/basic.tsx)                     | Drop-in `<MentionInput>`, submit, clear                            |
| [`examples/react/with-hook.tsx`](./examples/react/with-hook.tsx)             | `useMentionEditor` with a custom container and toolbar             |
| [`examples/react/with-mui.tsx`](./examples/react/with-mui.tsx)               | MUI `<Box>` container and send button                              |
| [`examples/react/with-hovercards.tsx`](./examples/react/with-hovercards.tsx) | `<RenderedMessage hovercard>`, copyable fields, light / dark theme |
| [`examples/vue/basic.vue`](./examples/vue/basic.vue)                         | Drop-in `<MentionInput>` with `@submit` / `@change`                |
| [`examples/vue/with-composable.vue`](./examples/vue/with-composable.vue)     | `useMentionEditor` with a reactive, filtered user list             |
| [`examples/vue/with-hovercards.vue`](./examples/vue/with-hovercards.vue)     | `renderCommentMessage` + `attachHovercards`, cleanup on unmount    |

---

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). Changes are listed in [CHANGELOG.md](./CHANGELOG.md).

## License

MIT © [Amay Churi](https://github.com/amchuri)
