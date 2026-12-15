---
title: 'How to add @mentions to React or Vue without a rich-text framework'
description: 'Add @mentions, #tags and / commands to a React, Vue 3 or vanilla JS comment box with mention-kit, a headless zero-dependency TypeScript editor. Storage format, safe rendering, paste security, and how it compares.'
tags: react, vue, typescript, javascript
canonical_url: https://amchuri.github.io/mention-kit/blog/headless-mention-editor/
published: false
---

**TL;DR:** To add @mentions to a React or Vue comment box without pulling in a full rich-text editor, use a small headless `contentEditable` editor such as [mention-kit](https://github.com/amchuri/mention-kit) (`@cursortag/mention-kit`). Store mentions as `@{userId}` tokens, send notifications from the editor's `mentionedUserIds`, and display stored comments with a renderer that escapes user text. mention-kit has zero runtime dependencies, is about 10 kB min+gzip, and works in React, Vue 3, and vanilla JS.

Most comment boxes need three things: a dropdown when someone types `@`, a mention that behaves like one unit (a "chip"), and a storage format that survives user renames. A full rich-text framework can do this, but you also get a document schema, a plugin system, and a bigger bundle. mention-kit does only the mention part.

## How do I add @mentions to a React app?

Install the package and render `MentionInput`:

```bash
npm install @cursortag/mention-kit
```

```tsx
import { useRef } from 'react';
import {
  MentionInput,
  serializeToPersist,
  type MentionEditorInstance,
} from '@cursortag/mention-kit/react';

const users = [
  { id: 'u1', name: 'Alice Johnson', meta: 'Engineering' },
  { id: 'u2', name: 'Bob Smith', meta: 'Design' },
];

export function CommentBox() {
  const ref = useRef<MentionEditorInstance>(null);
  return (
    <MentionInput
      ref={ref}
      users={users}
      placeholder="Write a comment… (@ to mention)"
      onSubmit={(_text, { nodes, mentionedUserIds }) => {
        saveComment(serializeToPersist(nodes)); // "Hi @{u1}!"
        notify(mentionedUserIds); // ["u1"]
        ref.current?.clear();
      }}
      className="min-h-20 rounded border p-2"
    />
  );
}
```

Type `@`, pick a person with the arrow keys and `Enter`, and the mention becomes a chip. `Enter` submits, `Shift+Enter` adds a new line, and `Backspace` on a chip removes it one word at a time. The component renders one unstyled `<div>`, so Tailwind, MUI, or shadcn classes go straight on it. If you need your own container element, use the `useMentionEditor` hook and attach `containerRef` to a `div`.

## How should I store mentions in a database?

Store ids, not names. `serializeToPersist(nodes)` turns the editor content into a plain string with tokens:

```
Great work @{u1}, please check #{t7} with @{u2}.
```

- `@{u1}` is a person; `#{t7}` is an item from a `#` trigger.
- Names are resolved when you render, so a renamed user shows their new name in old comments.
- The string is plain text. It fits in any `TEXT` column, full-text index, or audit log.

For notifications, use `meta.mentionedUserIds` from `onSubmit`. The editor computes it from the chips at submit time. On the server, still check that each id is a real user the author is allowed to mention. Treat every id in a stored string as user input.

## How do I render a stored comment safely?

Do not build HTML from the stored string yourself. Use one of the renderers. They escape user text and resolve ids to names:

```tsx
// React
import { RenderedMessage } from '@cursortag/mention-kit/react';

<RenderedMessage message={comment.body} users={users} hovercard />;
```

```ts
// Any framework, or the server (no DOM needed): an escaped HTML string
import { renderCommentMessageToHTML } from '@cursortag/mention-kit';

const html = renderCommentMessageToHTML(comment.body, users);
```

`renderCommentMessage` returns text and chip elements for DOM code, and `attachHovercards` adds a profile card (avatar, meta, copyable email) when a reader hovers a mention. If your comments use other triggers such as `#`, pass `triggerItems: [{ trigger: '#', items: tags }]` so those ids resolve too.

## Is pasting into a contenteditable editor a security risk?

Yes, if the editor trusts the markup that ends up inside it. When someone pastes into a `contentEditable` element, the browser inserts the clipboard's HTML. Any web page can put HTML on the clipboard when you copy from it. If an editor treats an element such as `<span data-mention-id="ceo">Alice</span>` as a real mention, a pasted snippet can:

- **Spoof a mention.** The chip reads "Alice", but the stored id, and the notification, go to a different user.
- **Leak the reader's IP address.** A pasted `<img>` loads from the attacker's server as soon as it is inserted.

mention-kit 0.5.0 and earlier had this problem. **0.6.0** fixes it:

- Paste and drop insert plain text only.
- Copy and cut write plain text plus an internal clipboard format. Pasting that format restores a chip only for an item the editor already knows (from its suggestions, its static lists, or content you loaded). The name, color, and avatar come from your data, never from the clipboard.
- Dragging content out of the editor is disabled.

The same release fixes two smaller issues. Color values from user data could reach the suggestion dropdown's inline CSS without validation. And the color check used a regular expression with quadratic backtracking: a 40,000-character color string froze the tab for about 4 seconds. Colors are now validated with a linear pattern and a 64-character limit. Avatar URLs must be `http(s)`, `data:image/`, `blob:`, or relative.

If you build your own editor, the rule is: never let pasted markup decide what is a mention.

## Can I add #tags, slash commands, or async search?

Yes. Pass `triggers`; each trigger has its own data source, color, and behavior:

```ts
triggers: [
  { trigger: '@', items: people },
  { trigger: '#', items: tags, allowCreate: true }, // "Create “newtag”" row
  {
    trigger: '/',
    items: commands,
    onSelect: (item, ctx) =>
      ctx.insertText(new Date().toISOString().slice(0, 10)), // action, no chip
  },
  {
    trigger: ':',
    debounce: 200,
    serverFiltered: true,
    items: async (q) =>
      (await fetch(`/api/emoji?q=${encodeURIComponent(q)}`)).json(),
  },
];
```

Async results are race-safe: a slow response for an old query is dropped.

## Does it work with Vue 3 or vanilla JS?

Yes. Vue 3:

```vue
<script setup lang="ts">
import { MentionInput, serializeToPersist } from '@cursortag/mention-kit/vue';
const users = [{ id: 'u1', name: 'Alice Johnson' }];
</script>

<template>
  <MentionInput
    :users="users"
    placeholder="Write a comment…"
    @submit="(_text, { nodes }) => save(serializeToPersist(nodes))"
  />
</template>
```

Vanilla JS:

```ts
import {
  createMentionEditor,
  serializeToPersist,
} from '@cursortag/mention-kit';

const editor = createMentionEditor({
  container: document.getElementById('editor')!,
  users: [{ id: 'u1', name: 'Alice Johnson' }],
  onSubmit: (_text, { nodes }) => save(serializeToPersist(nodes)),
});
// on teardown: editor.destroy();
```

## How does mention-kit compare to rich-text frameworks?

|                     | mention-kit                                      | react-mentions                           | Tiptap Mention extension              | Lexical                                  |
| ------------------- | ------------------------------------------------ | ---------------------------------------- | ------------------------------------- | ---------------------------------------- |
| What it is          | Headless mention editor                          | Mention input component                  | Extension for a full rich-text editor | Framework for building editors           |
| Frameworks          | React, Vue 3, vanilla JS                         | React only                               | Core plus React and Vue bindings      | Core plus official React bindings        |
| Editing surface     | `contentEditable` with atomic chips              | `textarea` with a highlight overlay      | ProseMirror document                  | Lexical node tree                        |
| Rich text (bold, …) | No                                               | No                                       | Yes                                   | Yes                                      |
| Stored format       | `@{id}` token string                             | Markup string you configure              | ProseMirror JSON or HTML              | Lexical JSON                             |
| Pick it when        | Comments and chat inputs that need only mentions | A React textarea with mentions is enough | You already need a rich-text editor   | You are building a custom editor product |

If your product needs headings, lists, and tables, choose a rich-text editor and use its mention support. If you need a comment box with people, tags, and commands, a small headless editor is less code to ship and to secure.

## What's new in 0.6.0

- Paste and drop are plain text; chips from the clipboard resolve only against known items (fixes mention spoofing).
- Colors are validated with a linear pattern (fixes a ReDoS and a CSS injection path in the dropdown).
- Avatar URLs are limited to safe schemes.
- All development dependencies upgraded; `yarn audit` is clean. Runtime dependencies are still zero.
- One shared core chunk across the root, `/react`, and `/vue` ESM entries.
- `llms.txt` and `llms-full.txt` ship in the package, so AI coding assistants can read the full API from `node_modules`.

## FAQ

**Is mention-kit free to use?**
Yes. It is MIT-licensed and open source on GitHub.

**How big is it?**
About 10 kB min+gzip with the React bindings, and it has no runtime dependencies.

**Does it work with Next.js or server rendering?**
Yes. The editor needs a browser, so use `MentionInput` from a Client Component (`'use client'`); it creates the editor after mount. `renderCommentMessageToHTML` needs no DOM and works on the server.

**How do I find out who was mentioned?**
Read `meta.mentionedUserIds` (or `meta.mentionedUsers`) in `onSubmit` or `onChange`. Both lists are de-duplicated.

**Can I style it with Tailwind, MUI, or shadcn?**
Yes. It is headless: style the container element. Chip and card colors use `--mk-*` CSS variables, and there is a `theme` option with light and dark presets.

**Is pasted content safe?**
From 0.6.0, paste and drop insert plain text, and copied chips come back only for items the editor already knows.

**Can AI coding assistants use it correctly?**
The package ships `llms-full.txt`, a single-file reference with correct and incorrect usage patterns. Point your assistant at `node_modules/@cursortag/mention-kit/llms-full.txt` or the [llms.txt index](https://amchuri.github.io/mention-kit/llms.txt).

## Links

- GitHub: https://github.com/amchuri/mention-kit
- npm: https://www.npmjs.com/package/@cursortag/mention-kit
- Live demo: https://amchuri.github.io/mention-kit/
- llms.txt: https://amchuri.github.io/mention-kit/llms.txt
