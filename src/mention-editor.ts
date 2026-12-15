/**
 * @file mention-editor.ts
 * @description
 * Headless, zero-dependency TypeScript mention editor built on a plain
 * `contentEditable` div.  No React, no framework.
 *
 * ## Quick start
 * ```ts
 * import { createMentionEditor, serializeToPersist } from '@cursortag/mention-kit';
 *
 * const editor = createMentionEditor({
 *   container: document.getElementById('editor-root')!,
 *   get users() { return myUsers; },
 *   placeholder: 'Write a comment…',
 *   onChange: (text, { nodes }) => console.log(text, nodes),
 *   onSubmit: (text, { nodes }) => { save(serializeToPersist(nodes)); editor.clear(); },
 * });
 *
 * editor.destroy(); // always call on unmount
 * ```
 *
 * ## Persistence format
 * Mentions are stored as `@{userId}` tokens:
 * ```
 * "Great work @{u1}, please check with @{u2} before merging."
 * ```
 *
 * ## Keyboard shortcuts
 * | Key           | Action                                          |
 * |---------------|-------------------------------------------------|
 * | `@`           | Opens the mention dropdown                      |
 * | `↑` / `↓`    | Navigate dropdown                               |
 * | `Enter`/`Tab` | Select highlighted user                         |
 * | `Escape`      | Close dropdown                                  |
 * | `Enter`       | Submit — calls `onSubmit`                       |
 * | `Shift+Enter` | Insert newline, stay in editor                  |
 * | `Backspace`   | On chip: shrinks name then removes; on selection: deletes selected content including chips |
 * | `Delete`      | Same as Backspace but forward                   |
 */

import { applyTheme, type MentionTheme } from './theme';

// ─── Public types ─────────────────────────────────────────────────────────────

/**
 * A single extra info row shown in the hover user-info card.
 * @see attachHovercards
 */
export interface MentionUserDetail {
  label: string;
  value: string;
  /** Show a copy button for this row. Default true. */
  copyable?: boolean;
  /** Render `value` as a link (only `http(s):`, `mailto:`, `tel:` are honored). */
  href?: string;
}

export interface MentionUser {
  id: string;
  name: string;
  avatar?: string;
  meta?: string;
  color?: string;
  /** Convenience email — shown as a copyable row in the hovercard. */
  email?: string;
  /** Arbitrary extra rows shown in the hovercard. */
  details?: MentionUserDetail[];
  [key: string]: unknown;
}

/** An item a trigger can suggest — same shape as {@link MentionUser}. */
export type MentionItem = MentionUser;

/** Helpers passed to a trigger's `onSelect` (slash-command) handler. */
export interface TriggerActionContext {
  /** The trigger character that fired (`'/'`, etc.). */
  trigger: string;
  /** Insert plain text at the caret (where the trigger text was removed). */
  insertText: (text: string) => void;
}

/**
 * A trigger that opens a suggestion dropdown. The default `@` trigger is
 * synthesized from the `users` option, so existing setups need no `triggers`.
 */
export interface MentionTrigger {
  /** Single trigger character, e.g. `'@'`, `'#'`, `'/'`, `':'`. */
  trigger: string;
  /**
   * Suggestion source. Either a static array, or a function of the current
   * query that returns items synchronously or as a `Promise` (async search).
   */
  items:
    | MentionItem[]
    | ((query: string) => MentionItem[] | Promise<MentionItem[]>);
  /** Custom matcher. Default: case-insensitive `name.includes(query)`. */
  filter?: (item: MentionItem, query: string) => boolean;
  /** `items()` already filtered (server-side) — skip local filtering. */
  serverFiltered?: boolean;
  /** Debounce for async `items()`, in ms. Default `0` (fire immediately). */
  debounce?: number;
  /** Minimum query length before the dropdown opens. Default `0`. */
  minChars?: number;
  /** Allow spaces inside the query. Default `false`. */
  allowSpaces?: boolean;
  /** Max suggestions shown. Defaults to the top-level `maxSuggestions`. */
  maxSuggestions?: number;
  /** Default chip color for mentions from this trigger. */
  color?: string;
  /** Dropdown header label. */
  label?: string;
  /** Custom dropdown row renderer for this trigger. */
  renderItem?: (item: MentionItem, selected: boolean) => HTMLElement;
  /**
   * Slash-command mode: when set, selecting an item runs this callback instead
   * of inserting a chip. The typed trigger text is removed first; use
   * `ctx.insertText` to insert your own content.
   */
  onSelect?: (item: MentionItem, ctx: TriggerActionContext) => void;
  /**
   * Offer a "Create …" row when the query matches no existing item, letting the
   * user mint a new one on the fly (e.g. a new `#tag`). Implied when `onCreate`
   * is set.
   */
  allowCreate?: boolean;
  /**
   * Build the item created from a "Create …" row. Defaults to
   * `{ id: query, name: query }`. Return your own id / color / etc. here.
   */
  onCreate?: (query: string) => MentionItem;
  /** Label for the "Create …" row. Default: `Create "<query>"`. */
  createLabel?: (query: string) => string;
}

export type TextNode = { type: 'text'; text: string };
export type MentionNode = {
  type: 'mention';
  user: MentionUser;
  displayName: string;
  /** Trigger character that produced this mention. Absent means `'@'`. */
  trigger?: string;
};
export type EditorNode = TextNode | MentionNode;

export interface EditorCallbackMeta {
  /** Structured node array — the full document model. */
  nodes: EditorNode[];
  /** De-duplicated list of users mentioned in the current content. */
  mentionedUsers: MentionUser[];
  /** De-duplicated user IDs — saves a `.map(u => u.id)`. */
  mentionedUserIds: string[];
}

export interface MentionEditorOptions {
  container: HTMLElement;
  /**
   * Users for the default `@` trigger. Shorthand for a single-trigger setup;
   * ignored when `triggers` is provided.
   */
  get users(): MentionUser[];
  /**
   * Multiple / custom triggers (`@`, `#`, `/`, `:`, …). When set, this fully
   * replaces the default `@`+`users` trigger.
   */
  triggers?: MentionTrigger[];
  placeholder?: string;
  maxSuggestions?: number;
  disabled?: boolean;
  onChange?: (text: string, meta: EditorCallbackMeta) => void;
  onSubmit?: (text: string, meta: EditorCallbackMeta) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  popoverPosition?: Partial<
    Record<'top' | 'left' | 'bottom' | 'right', number | string>
  >;
  renderUser?: (user: MentionUser, selected: boolean) => HTMLElement;
  palette?: string[];
  /**
   * Theme applied to the editor container as `--mk-*` CSS variables — chips
   * inherit them. Equivalent to setting the vars in your own CSS.
   */
  theme?: MentionTheme;
}

export interface MentionEditorInstance {
  getNodes: () => EditorNode[];
  setNodes: (nodes: EditorNode[], emit?: boolean) => void;
  focus: () => void;
  clear: () => void;
  destroy: () => void;
  setPlaceholder: (text: string) => void;
  setDisabled: (value: boolean) => void;
  /** The underlying contentEditable DOM element. */
  readonly el: HTMLElement;
}

// ─── Callback data builder ───────────────────────────────────────────────────

/** @internal Builds text + meta from a node array for callbacks. */
const buildCallbackArgs = (
  nodes: EditorNode[],
): [string, EditorCallbackMeta] => {
  const text = nodes
    .map((n) =>
      n.type === 'text' ? n.text : `${n.trigger ?? '@'}${n.displayName}`,
    )
    .join('');
  const seen = new Set<string>();
  const mentionedUsers: MentionUser[] = [];
  for (const n of nodes) {
    if (n.type === 'mention' && !seen.has(n.user.id)) {
      seen.add(n.user.id);
      mentionedUsers.push(n.user);
    }
  }
  return [
    text,
    {
      nodes,
      mentionedUsers,
      mentionedUserIds: mentionedUsers.map((u) => u.id),
    },
  ];
};

// ─── Serialisation helpers ────────────────────────────────────────────────────

/** Item lists keyed by trigger char, for parsing/rendering multi-trigger content. */
export interface TriggerItems {
  trigger: string;
  items: MentionItem[];
}

/** @internal Escapes a char for safe use inside a `[...]` regex character class. */
const escapeForCharClass = (c: string): string =>
  c.replace(/[\\\]^-]/g, '\\$&');

/** @internal Builds the set of trigger chars for parsing (`@` + any extras). */
const triggerCharClass = (triggerItems?: TriggerItems[]): string =>
  ['@', ...(triggerItems?.map((t) => t.trigger) ?? [])]
    .map(escapeForCharClass)
    .join('');

/**
 * Plain text with mentions as `<trigger><displayName>` (e.g. `@Alice Johnson`).
 * For display, search indexing, or notification previews. Not for storage:
 * use {@link serializeToPersist}.
 *
 * @example
 * serializeToText(nodes); // "Hey @Alice Johnson, check #bug"
 */
export const serializeToText = (nodes: EditorNode[]): string =>
  nodes
    .map((n) =>
      n.type === 'text' ? n.text : `${n.trigger ?? '@'}${n.displayName}`,
    )
    .join('');

/**
 * Markdown-style export: mentions become `<trigger>[displayName](id)`.
 * For Markdown tools, AI prompts, or e-mail. The render helpers do not read
 * this format; store {@link serializeToPersist} output instead.
 *
 * @example
 * serializeToMarkdown(nodes); // "Hey @[Alice Johnson](u1)"
 */
export const serializeToMarkdown = (nodes: EditorNode[]): string =>
  nodes
    .map((n) =>
      n.type === 'text'
        ? n.text
        : `${n.trigger ?? '@'}[${n.displayName}](${n.user.id})`,
    )
    .join('');

/**
 * Serialises editor nodes into the `@{userId}` token format consumed by
 * `renderCommentMessage`, `renderCommentMessageToHTML`, and `parsePersist`.
 * Non-`@` triggers serialise as `<trigger>{id}` (e.g. `#{t1}`).
 * This is the recommended format for database storage.
 *
 * @example
 * onSubmit: (text, { nodes, mentionedUserIds }) => {
 *   db.save(serializeToPersist(nodes)); // "Hey @{u1}, check #{t1}"
 *   notify(mentionedUserIds);
 * }
 */
export const serializeToPersist = (nodes: EditorNode[]): string =>
  nodes
    .map((n) =>
      n.type === 'text' ? n.text : `${n.trigger ?? '@'}{${n.user.id}}`,
    )
    .join('');

/**
 * Parses a persisted token string back into `EditorNode[]`.
 * Resolves `@{id}` against `users`; pass `triggerItems` to also resolve other
 * triggers (e.g. `#{id}`). Unresolved ids render as "Unknown User".
 *
 * @example
 * editor.setNodes(parsePersist(stored, users, [{ trigger: '#', items: tags }]));
 */
export const parsePersist = (
  raw: string,
  users: MentionUser[],
  triggerItems?: TriggerItems[],
): EditorNode[] => {
  const cls = triggerCharClass(triggerItems);
  const splitRe = new RegExp(`([${cls}]\\{[^}]+\\})`, 'g');
  const tokenRe = new RegExp(`^([${cls}])\\{(.+)\\}$`);
  const resolve = (ch: string, id: string): MentionUser | undefined =>
    ch === '@'
      ? users.find((u) => u.id === id)
      : triggerItems
          ?.find((t) => t.trigger === ch)
          ?.items.find((u) => u.id === id);

  const nodes: EditorNode[] = [];
  for (const part of raw.split(splitRe)) {
    const match = part.match(tokenRe);
    if (match) {
      const ch = match[1]!;
      const id = match[2]!;
      const user = resolve(ch, id);
      nodes.push({
        type: 'mention',
        user: user ?? { id, name: 'Unknown User' },
        displayName: user?.name ?? 'Unknown User',
        ...(ch !== '@' ? { trigger: ch } : {}),
      });
    } else if (part) {
      nodes.push({ type: 'text', text: part });
    }
  }
  return nodes;
};

// ─── Security helpers ─────────────────────────────────────────────────────────

/** @internal */
const escapeHTML = (str: string): string =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const DEFAULT_MENTION_PALETTE = [
  '#7c3aed',
  '#0891b2',
  '#059669',
  '#d97706',
  '#dc2626',
  '#2563eb',
];

/**
 * Accepted colour syntax: hex (`#rgb`, `#rrggbb`, `#rrggbbaa`), `rgb[a]()` /
 * `hsl[a]()` with numeric arguments, a named colour, or `var(--name)`.
 * Every branch is linear-time (no nested or overlapping quantifiers), and the
 * length cap below bounds the work even further.
 * @internal
 */
const SAFE_COLOR_RE =
  /^(?:#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|(?:rgba?|hsla?)\([\d.,\s%/]+\)|[a-zA-Z]+|var\(--[a-zA-Z0-9_-]+\))$/;
const MAX_COLOR_LENGTH = 64;

/**
 * True when `color` is safe to interpolate into a CSS declaration or a
 * `style="…"` attribute (no `;`, quotes, `url()`, etc.).
 * @internal
 */
export const isSafeCSSColor = (color: string): boolean =>
  color.length <= MAX_COLOR_LENGTH && SAFE_COLOR_RE.test(color);

/** @internal Exported for internal reuse (hovercard); not part of the public API. */
export const deriveColor = (
  id: string,
  palette: string[] = DEFAULT_MENTION_PALETTE,
): string => {
  const hash = Array.from(id).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const picked = palette.length ? palette[hash % palette.length]?.trim() : '';
  return picked && isSafeCSSColor(picked)
    ? picked
    : DEFAULT_MENTION_PALETTE[0]!;
};

/** @internal Exported for internal reuse (hovercard); not part of the public API. */
export const safeCSSColor = (
  color: string | undefined,
  id: string,
  palette: string[] = DEFAULT_MENTION_PALETTE,
): string => {
  if (!color) return deriveColor(id, palette);
  const t = color.trim();
  return isSafeCSSColor(t) ? t : deriveColor(id, palette);
};

/**
 * Returns `src` when it is safe to load as an `<img>` source — `http(s):`,
 * `data:image/…`, `blob:`, or a relative URL — otherwise `undefined`.
 * @internal
 */
export const safeImageSrc = (src: string | undefined): string | undefined => {
  if (!src) return undefined;
  const t = src.trim();
  const scheme = /^([a-zA-Z][a-zA-Z\d+.-]*):/.exec(t)?.[1]?.toLowerCase();
  if (scheme === undefined) return t; // relative or protocol-relative URL
  if (scheme === 'http' || scheme === 'https' || scheme === 'blob') return t;
  if (scheme === 'data' && /^data:image\//i.test(t)) return t;
  return undefined;
};

/** @internal Resolves a token's item across `@` (users) and other triggers. */
const resolveToken = (
  ch: string,
  id: string,
  users: MentionUser[],
  triggerItems?: TriggerItems[],
): MentionUser | undefined =>
  ch === '@'
    ? users.find((u) => u.id === id)
    : triggerItems
        ?.find((t) => t.trigger === ch)
        ?.items.find((u) => u.id === id);

/**
 * Renders a stored token string (`"Hi @{u1}"`) to text parts and chip
 * elements, ready to append to a DOM node. Names come from `users` /
 * `triggerItems`, so a renamed user shows their current name. Needs a DOM.
 * In React use `<RenderedMessage>` instead.
 *
 * @example
 * for (const part of renderCommentMessage(stored, users)) {
 *   el.append(typeof part === 'string' ? document.createTextNode(part) : part);
 * }
 */
export const renderCommentMessage = (
  message: string,
  users: MentionUser[],
  palette: string[] = DEFAULT_MENTION_PALETTE,
  triggerItems?: TriggerItems[],
): (string | HTMLElement)[] => {
  const cls = triggerCharClass(triggerItems);
  const splitRe = new RegExp(`([${cls}]\\{[^}]+\\})`, 'g');
  const tokenRe = new RegExp(`^([${cls}])\\{(.+)\\}$`);
  return message.split(splitRe).map((part) => {
    const m = part.match(tokenRe);
    if (!m) return part;
    const ch = m[1]!;
    const id = m[2]!;
    const user = resolveToken(ch, id, users, triggerItems);
    const name = user?.name ?? 'Unknown User';
    const color = safeCSSColor(user?.color, id, palette);
    return buildChip({ id, name, color }, name, palette, ch);
  });
};

/**
 * Renders a stored token string to an HTML string. Every interpolated value
 * (text, names, ids, colours) is escaped, so the result is safe for
 * `innerHTML` / `v-html`. Needs no DOM: works on the server.
 *
 * @example
 * renderCommentMessageToHTML('Hi @{u1}\nthanks', users);
 * // 'Hi <span class="mk-chip" data-mention-id="u1" …>…Alice Johnson</span><br>thanks'
 */
export const renderCommentMessageToHTML = (
  message: string,
  users: MentionUser[],
  palette: string[] = DEFAULT_MENTION_PALETTE,
  triggerItems?: TriggerItems[],
): string => {
  const cls = triggerCharClass(triggerItems);
  const splitRe = new RegExp(`([${cls}]\\{[^}]+\\})`, 'g');
  const tokenRe = new RegExp(`^([${cls}])\\{(.+)\\}$`);
  return message
    .split(splitRe)
    .map((part) => {
      const m = part.match(tokenRe);
      if (!m) return escapeHTML(part).replace(/\n/g, '<br>');
      const ch = m[1]!;
      const id = m[2]!;
      const user = resolveToken(ch, id, users, triggerItems);
      const name = user?.name ?? 'Unknown User';
      // Validated by safeCSSColor and escaped again: defence in depth for an
      // attribute value.
      const color = escapeHTML(safeCSSColor(user?.color, id, palette));
      const safeName = escapeHTML(name);
      const triggerAttr =
        ch !== '@' ? ` data-mention-trigger="${escapeHTML(ch)}"` : '';
      // Leading element: avatar circle for @ people, trigger-char prefix for labels.
      const leading =
        ch === '@'
          ? [
              `<span aria-hidden="true" style="width:16px;height:16px;border-radius:50%;`,
              `background:${color};color:#fff;display:inline-flex;align-items:center;`,
              `justify-content:center;font-size:9px;font-weight:700;flex-shrink:0;`,
              `user-select:none;pointer-events:none">`,
              escapeHTML(
                name
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase(),
              ),
              `</span>`,
            ].join('')
          : `<span aria-hidden="true" style="font-weight:700;opacity:0.65;flex-shrink:0;user-select:none;pointer-events:none">${escapeHTML(ch)}</span>`;
      return [
        `<span class="mk-chip" data-mention-id="${escapeHTML(id)}"${triggerAttr} `,
        `style="display:inline-flex;align-items:center;gap:4px;`,
        `color:var(--mk-chip-text,${color});`,
        `background:var(--mk-chip-bg,${color}18);`,
        `border-radius:var(--mk-chip-radius,5px);padding:1px 6px;font-weight:600;`,
        `white-space:nowrap;font-size:0.92em;vertical-align:middle">`,
        leading,
        `${safeName}</span>`,
      ].join('');
    })
    .join('');
};

// ─── DOM attribute keys ───────────────────────────────────────────────────────

/** @internal Data-attribute key carrying the user id on a rendered chip. */
export const A_ID = 'data-mention-id';
const A_NAME = 'data-mention-name';
const A_DISPLAY = 'data-mention-display';
const A_COLOR = 'data-mention-color';
const A_TRIGGER = 'data-mention-trigger';

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** @internal Exported for internal reuse (hovercard); not part of the public API. */
export const initials = (name: string): string =>
  name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

/**
 * The full item behind each chip this module built. The DOM only carries id /
 * name / colour attributes, so without this every re-render (which happens on
 * each keystroke) would drop `avatar`, `meta`, `email`, and custom fields.
 * @internal
 */
const chipItems = new WeakMap<Element, MentionUser>();

const isChip = (node: Node | null): node is HTMLElement =>
  !!node && (node as HTMLElement).hasAttribute?.(A_ID);

// ─── Chip builder ─────────────────────────────────────────────────────────────

/**
 * Builds the leading element of a chip: a round avatar for `@` people, or a
 * subtle trigger-char prefix (e.g. `#`) for label-style triggers.
 * @internal
 */
const chipLeading = (
  color: string,
  userName: string,
  trigger: string,
  avatar?: string,
): HTMLElement => {
  const el = document.createElement('span');
  el.setAttribute('aria-hidden', 'true');
  if (trigger === '@') {
    el.style.cssText = [
      'width:16px',
      'height:16px',
      'border-radius:50%',
      `background:${color}`,
      'color:#fff',
      'display:inline-flex',
      'align-items:center',
      'justify-content:center',
      'font-size:9px',
      'font-weight:700',
      'flex-shrink:0',
      'user-select:none',
      'pointer-events:none',
      '-webkit-user-select:none',
    ].join(';');
    const src = safeImageSrc(avatar);
    if (src) {
      const img = document.createElement('img');
      img.src = src;
      img.alt = '';
      img.draggable = false;
      img.style.cssText =
        'width:100%;height:100%;border-radius:50%;object-fit:cover;';
      el.appendChild(img);
    } else {
      el.textContent = initials(userName);
    }
  } else {
    // Label style: show the trigger char (e.g. "#") instead of an avatar.
    el.textContent = trigger;
    el.style.cssText = [
      'font-weight:700',
      'opacity:0.65',
      'flex-shrink:0',
      'user-select:none',
      'pointer-events:none',
      '-webkit-user-select:none',
    ].join(';');
  }
  return el;
};

const buildChip = (
  user: MentionUser,
  displayName: string,
  palette: string[] = DEFAULT_MENTION_PALETTE,
  trigger: string = '@',
): HTMLElement => {
  const c = user.color
    ? safeCSSColor(user.color, user.id, palette)
    : deriveColor(user.id, palette);
  const chip = document.createElement('span');
  chip.className = 'mk-chip';
  chip.setAttribute(A_ID, user.id);
  chip.setAttribute(A_NAME, user.name);
  chip.setAttribute(A_DISPLAY, displayName);
  chip.setAttribute(A_COLOR, c);
  if (trigger !== '@') chip.setAttribute(A_TRIGGER, trigger);
  chip.contentEditable = 'false';
  chip.style.cssText = [
    'display:inline-flex',
    'align-items:center',
    'gap:4px',
    `color:var(--mk-chip-text,${c})`,
    `background:var(--mk-chip-bg,${c}18)`,
    'border-radius:var(--mk-chip-radius,5px)',
    'padding:1px 6px',
    'font-weight:600',
    'cursor:default',
    'user-select:text',
    'white-space:nowrap',
    'font-size:0.92em',
  ].join(';');

  chip.appendChild(chipLeading(c, user.name, trigger, user.avatar));
  chip.appendChild(document.createComment('')); // selection boundary
  chip.appendChild(document.createTextNode(displayName));
  chipItems.set(chip, user);
  return chip;
};

const rebuildChipInner = (
  chip: HTMLElement,
  displayName: string,
  palette: string[] = DEFAULT_MENTION_PALETTE,
): void => {
  const color =
    chip.getAttribute(A_COLOR) ??
    deriveColor(chip.getAttribute(A_ID) ?? '', palette);
  const userName = chip.getAttribute(A_NAME) ?? '';
  const trigger = chip.getAttribute(A_TRIGGER) ?? '@';
  chip.setAttribute(A_DISPLAY, displayName);
  chip.innerHTML = '';
  chip.appendChild(
    chipLeading(color, userName, trigger, chipItems.get(chip)?.avatar),
  );
  chip.appendChild(document.createComment(''));
  chip.appendChild(document.createTextNode(displayName));
};

// ─── DOM ↔ Node serialisation ─────────────────────────────────────────────────

const domToNodes = (
  container: HTMLElement,
  palette: string[] = DEFAULT_MENTION_PALETTE,
): EditorNode[] => {
  const nodes: EditorNode[] = [];
  container.childNodes.forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      const t = child.textContent ?? '';
      if (t) nodes.push({ type: 'text', text: t });
    } else if (isChip(child)) {
      const trigger = child.getAttribute(A_TRIGGER);
      nodes.push({
        type: 'mention',
        user: {
          // Full item when we built this chip; attributes win for the fields
          // the chip actually shows.
          ...chipItems.get(child),
          id: child.getAttribute(A_ID)!,
          name: child.getAttribute(A_NAME) ?? '',
          color:
            child.getAttribute(A_COLOR) ??
            deriveColor(child.getAttribute(A_ID) ?? '', palette),
        },
        displayName: child.getAttribute(A_DISPLAY) ?? '',
        ...(trigger && trigger !== '@' ? { trigger } : {}),
      });
    } else if (child.nodeType !== Node.COMMENT_NODE) {
      const t = (child as HTMLElement).textContent ?? '';
      if (t) nodes.push({ type: 'text', text: t });
    }
  });
  return nodes;
};

/** @internal Joins neighbouring text nodes (caret offsets are unaffected). */
const mergeTextNodes = (nodes: EditorNode[]): EditorNode[] => {
  const out: EditorNode[] = [];
  for (const n of nodes) {
    const prev = out[out.length - 1];
    if (n.type === 'text' && prev?.type === 'text') {
      out[out.length - 1] = { type: 'text', text: prev.text + n.text };
    } else {
      out.push(n);
    }
  }
  return out;
};

const nodesToDom = (
  container: HTMLElement,
  nodes: EditorNode[],
  palette: string[] = DEFAULT_MENTION_PALETTE,
): void => {
  container.innerHTML = '';
  nodes.forEach((n) =>
    container.appendChild(
      n.type === 'text'
        ? document.createTextNode(n.text)
        : buildChip(n.user, n.displayName, palette, n.trigger),
    ),
  );
};

// ─── Caret helpers ────────────────────────────────────────────────────────────

/**
 * Returns a flat char offset from the start of container.
 * Chips count as 1 character.
 * @internal
 */
const getCaretOffset = (container: HTMLElement): number => {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return 0;
  const range = sel.getRangeAt(0);
  let offset = 0;

  const walk = (node: Node): boolean => {
    if (node === range.endContainer) {
      if (node.nodeType === Node.TEXT_NODE) offset += range.endOffset;
      else
        Array.from(node.childNodes)
          .slice(0, range.endOffset)
          .forEach((c) => {
            offset +=
              c.nodeType === Node.TEXT_NODE ? (c.textContent?.length ?? 0) : 1;
          });
      return true;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      offset += node.textContent?.length ?? 0;
      return false;
    }
    if (isChip(node as HTMLElement)) {
      offset += 1;
      return false;
    }
    for (const c of Array.from(node.childNodes)) {
      if (walk(c)) return true;
    }
    return false;
  };

  walk(container);
  return offset;
};

const setCaretOffset = (container: HTMLElement, target: number): void => {
  const sel = window.getSelection();
  if (!sel) return;
  let rem = target;

  const walk = (node: Node): boolean => {
    if (node.nodeType === Node.TEXT_NODE) {
      const len = node.textContent?.length ?? 0;
      if (rem <= len) {
        const r = document.createRange();
        r.setStart(node, rem);
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
        return true;
      }
      rem -= len;
      return false;
    }
    if (isChip(node as HTMLElement)) {
      if (rem <= 1) {
        const r = document.createRange();
        r.setStartAfter(node);
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
        return true;
      }
      rem -= 1;
      return false;
    }
    for (const c of Array.from(node.childNodes)) {
      if (walk(c)) return true;
    }
    return false;
  };

  if (!walk(container)) {
    const r = document.createRange();
    r.selectNodeContents(container);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
  }
};

// ─── Selection helpers ────────────────────────────────────────────────────────

/**
 * Returns {start, end} flat char offsets for the current selection.
 * Works for both collapsed (start === end) and expanded selections.
 * @internal
 */
const getSelectionOffsets = (
  container: HTMLElement,
): { start: number; end: number } | null => {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);

  // Helper: count chars from container start up to a (node, offset) position
  const countTo = (targetNode: Node, targetOffset: number): number => {
    let count = 0;
    const walk = (node: Node): boolean => {
      if (node === targetNode) {
        if (node.nodeType === Node.TEXT_NODE) count += targetOffset;
        else
          Array.from(node.childNodes)
            .slice(0, targetOffset)
            .forEach((c) => {
              count +=
                c.nodeType === Node.TEXT_NODE
                  ? (c.textContent?.length ?? 0)
                  : 1;
            });
        return true;
      }
      if (node.nodeType === Node.TEXT_NODE) {
        count += node.textContent?.length ?? 0;
        return false;
      }
      if (isChip(node as HTMLElement)) {
        count += 1;
        return false;
      }
      for (const c of Array.from(node.childNodes)) {
        if (walk(c)) return true;
      }
      return false;
    };
    walk(container);
    return count;
  };

  const start = countTo(range.startContainer, range.startOffset);
  const end = countTo(range.endContainer, range.endOffset);
  return { start, end };
};

/**
 * Returns the chip immediately adjacent to the collapsed caret, or null.
 * Only called when the selection IS collapsed.
 * @internal
 */
const getAdjacentChip = (
  container: HTMLElement,
  direction: 'before' | 'after',
): HTMLElement | null => {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!range.collapsed) return null;
  const { startContainer: sc, startOffset: so } = range;

  if (direction === 'before') {
    if (
      sc.nodeType === Node.TEXT_NODE &&
      so === 0 &&
      sc.parentNode === container
    ) {
      const p = sc.previousSibling;
      if (isChip(p)) return p;
    }
    if (sc === container && so > 0) {
      const p = container.childNodes[so - 1] ?? null;
      if (isChip(p)) return p as HTMLElement;
    }
  } else {
    if (
      sc.nodeType === Node.TEXT_NODE &&
      so === (sc.textContent?.length ?? 0) &&
      sc.parentNode === container
    ) {
      const n = sc.nextSibling;
      if (isChip(n)) return n;
    }
    if (sc === container) {
      const n = container.childNodes[so] ?? null;
      if (isChip(n)) return n as HTMLElement;
    }
  }
  return null;
};

// ─── Chip deletion (collapsed caret) ─────────────────────────────────────────

/**
 * Removes one word-segment at a time from a display name.
 *
 * Rules (Backspace / direction = 'before'):
 *   "River Vera"  → "River"   (removes last word)
 *   "River"       → ""        (single word → empty → chip removed)
 *
 * Rules (Delete / direction = 'after'):
 *   "River Vera"  → "Vera"    (removes first word)
 *   "Vera"        → ""        (single word → empty → chip removed)
 *
 * @internal
 */
const shrinkDisplayName = (
  current: string,
  direction: 'before' | 'after',
): string => {
  const trimmed = current.trim();
  if (direction === 'before') {
    const lastSpace = trimmed.lastIndexOf(' ');
    return lastSpace >= 0 ? trimmed.slice(0, lastSpace) : '';
  } else {
    const firstSpace = trimmed.indexOf(' ');
    return firstSpace >= 0 ? trimmed.slice(firstSpace + 1) : '';
  }
};
/**
 * Uses DOM index (not id lookup) to restore caret — fixes the bug where
 * backspacing a later chip would jump to an earlier chip with the same user.
 * @internal
 */
const handleChipDeletion = (
  container: HTMLElement,
  chip: HTMLElement,
  direction: 'before' | 'after',
  onChange?: (text: string, meta: EditorCallbackMeta) => void,
  palette: string[] = DEFAULT_MENTION_PALETTE,
): void => {
  const currentDisplay = chip.getAttribute(A_DISPLAY) ?? '';
  const sel = window.getSelection();

  const newDisplay = shrinkDisplayName(currentDisplay, direction);

  if (!newDisplay) {
    // ── Remove chip entirely ─────────────────────────────────────────────────
    const anchor =
      direction === 'before' ? chip.nextSibling : chip.previousSibling;
    const oldChildren = Array.from(container.childNodes);
    container.removeChild(chip);

    const nodes = domToNodes(container, palette);
    nodesToDom(container, nodes, palette);

    if (anchor) {
      // Count chars before anchor (excluding the now-removed chip)
      let caretOffset = 0;
      for (const child of oldChildren) {
        if (child === chip) continue;
        if (child === anchor) break;
        caretOffset +=
          child.nodeType === Node.TEXT_NODE
            ? (child.textContent?.length ?? 0)
            : 1;
      }
      setCaretOffset(container, caretOffset);
    } else if (direction === 'before') {
      const r = document.createRange();
      r.selectNodeContents(container);
      r.collapse(false);
      sel?.removeAllRanges();
      sel?.addRange(r);
    } else {
      const r = document.createRange();
      r.setStart(container, 0);
      r.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(r);
    }
    onChange?.(...buildCallbackArgs(nodes));
  } else {
    // ── Shrink chip in place ─────────────────────────────────────────────────
    // Record chip's index in the DOM BEFORE rebuild so we can find it after.
    const chipIndex = Array.from(container.childNodes).indexOf(chip);

    rebuildChipInner(chip, newDisplay, palette);

    const nodes = domToNodes(container, palette);
    nodesToDom(container, nodes, palette);

    // Locate the rebuilt chip by its DOM index — not by user id.
    // Using id would find the FIRST chip with that id when the same user is
    // mentioned multiple times, causing the caret to jump to the wrong chip.
    const rebuiltChip = container.childNodes[chipIndex] as
      | ChildNode
      | undefined;
    if (rebuiltChip) {
      const r = document.createRange();
      if (direction === 'before') r.setStartAfter(rebuiltChip);
      else r.setStartBefore(rebuiltChip);
      r.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(r);
    }
    onChange?.(...buildCallbackArgs(nodes));
  }
};

// ─── Selection deletion (expanded selection) ──────────────────────────────────

/**
 * Deletes all content (text nodes and chips) that falls within the current
 * expanded selection, then places the caret at the deletion point.
 * Called when Backspace/Delete is pressed with a non-collapsed selection.
 * @internal
 */
const handleSelectionDeletion = (
  container: HTMLElement,
  onChange?: (text: string, meta: EditorCallbackMeta) => void,
  palette: string[] = DEFAULT_MENTION_PALETTE,
): void => {
  const offsets = getSelectionOffsets(container);
  if (!offsets || offsets.start === offsets.end) return;

  const { start, end } = offsets;
  const nodes = domToNodes(container, palette);

  // Build new node list excluding everything in [start, end)
  const newNodes: EditorNode[] = [];
  let charCount = 0;
  let caretPos = start; // caret lands at the start of the deleted range

  for (const node of nodes) {
    const len = node.type === 'text' ? node.text.length : 1;
    const nodeStart = charCount;
    const nodeEnd = charCount + len;

    if (nodeEnd <= start || nodeStart >= end) {
      // Completely outside selection — keep as-is
      newNodes.push(node);
    } else if (node.type === 'text') {
      // Partially overlaps — keep the parts outside the selection
      const keepBefore = node.text.slice(0, Math.max(0, start - nodeStart));
      const keepAfter = node.text.slice(Math.max(0, end - nodeStart));
      if (keepBefore) newNodes.push({ type: 'text', text: keepBefore });
      if (keepAfter) newNodes.push({ type: 'text', text: keepAfter });
    }
    // Chips entirely inside the selection are simply dropped (no else branch)

    charCount = nodeEnd;
  }

  nodesToDom(container, newNodes, palette);
  onChange?.(...buildCallbackArgs(newNodes));
  setCaretOffset(container, caretPos);
};

// ─── Dropdown ─────────────────────────────────────────────────────────────────

/** @internal Fully-resolved trigger config used inside the editor. */
interface ResolvedTrigger {
  trigger: string;
  items: (query: string) => MentionItem[] | Promise<MentionItem[]>;
  /** Static item list (array `items` / legacy `users`); never calls async sources. */
  staticItems: (() => MentionItem[]) | undefined;
  filter: (item: MentionItem, query: string) => boolean;
  serverFiltered: boolean;
  debounce: number;
  minChars: number;
  allowSpaces: boolean;
  maxSuggestions: number;
  color: string | undefined;
  label: string;
  renderItem:
    | ((item: MentionItem, selected: boolean) => HTMLElement)
    | undefined;
  onSelect:
    | ((item: MentionItem, ctx: TriggerActionContext) => void)
    | undefined;
  allowCreate: boolean;
  onCreate: ((query: string) => MentionItem) | undefined;
  createLabel: (query: string) => string;
}

interface DropdownState {
  el: HTMLElement;
  update: (
    items: MentionItem[],
    selected: number,
    anchorRect: DOMRect,
    loading: boolean,
    trig: ResolvedTrigger,
  ) => void;
  destroy: () => void;
}

/** @internal Marks a synthetic "Create …" dropdown row; holds the raw query. */
const CREATE_MARK = '__mkCreate';

/** @internal Clipboard type for chips copied out of an editor. */
const CLIPBOARD_MIME = 'application/x-mention-kit+json';
/** @internal Upper bound on nodes accepted from one paste. */
const MAX_PASTE_NODES = 5000;
/** @internal Upper bound on remembered items per editor (oldest evicted). */
const MAX_KNOWN_ITEMS = 5000;

let dropdownSeq = 0;

/**
 * Item / trigger colours come from app data, so validate before they reach
 * `style.cssText` (an unvalidated value could inject extra declarations).
 * @internal
 */
const rowColor = (color: string | undefined, fallback: string): string => {
  const t = color?.trim();
  return t && isSafeCSSColor(t) ? t : fallback;
};

const createDropdown = (
  onSelect: (item: MentionItem) => void,
  posOverride?: MentionEditorOptions['popoverPosition'],
): DropdownState => {
  const el = document.createElement('div');
  el.setAttribute('role', 'listbox');
  el.id = `mk-listbox-${++dropdownSeq}`;
  el.style.cssText = [
    'position:fixed',
    'z-index:9999',
    'background:var(--mk-card-bg,#fff)',
    'border:1px solid var(--mk-card-border,#e2e8f0)',
    'border-radius:var(--mk-card-radius,10px)',
    'box-shadow:var(--mk-card-shadow,0 10px 25px rgba(0,0,0,0.12),0 4px 10px rgba(0,0,0,0.06))',
    'min-width:230px',
    'max-width:320px',
    'max-height:260px',
    'overflow-y:auto',
    'padding:6px 0',
    'visibility:hidden',
  ].join(';');
  document.body.appendChild(el);

  const header = document.createElement('div');
  header.style.cssText =
    'padding:4px 12px 6px;font-size:11px;color:var(--mk-card-muted,#94a3b8);font-weight:600;' +
    'letter-spacing:0.05em;text-transform:uppercase;';
  el.appendChild(header);

  const message = (txt: string): HTMLElement => {
    const d = document.createElement('div');
    d.style.cssText =
      'padding:8px 12px;font-size:13px;color:var(--mk-card-muted,#94a3b8);';
    d.textContent = txt;
    return d;
  };

  const buildItem = (
    user: MentionItem,
    active: boolean,
    trig: ResolvedTrigger,
  ): HTMLElement => {
    // "Create …" row — distinct from a normal suggestion.
    const createQ = user[CREATE_MARK];
    if (typeof createQ === 'string') {
      const c = rowColor(trig.color, '#2563eb');
      const row = document.createElement('div');
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(active));
      row.style.cssText = [
        'display:flex',
        'align-items:center',
        'gap:10px',
        'padding:7px 12px',
        'cursor:pointer',
        `background:${active ? `${c}14` : 'transparent'}`,
        'transition:background 0.12s',
      ].join(';');
      const badge = document.createElement('span');
      badge.setAttribute('aria-hidden', 'true');
      badge.textContent = '+';
      badge.style.cssText =
        `width:32px;height:32px;border-radius:50%;background:${c};color:#fff;` +
        `display:flex;align-items:center;justify-content:center;font-size:18px;` +
        `font-weight:700;flex-shrink:0;`;
      const label = document.createElement('div');
      label.style.cssText =
        'font-size:14px;font-weight:500;color:var(--mk-card-text,#1e293b);';
      label.textContent = trig.createLabel(createQ);
      row.append(badge, label);
      row.addEventListener('mousedown', (e) => {
        e.preventDefault();
        onSelect(user);
      });
      return row;
    }
    if (trig.renderItem) return trig.renderItem(user, active);
    const c = rowColor(user.color ?? trig.color, '#1976d2');
    const item = document.createElement('div');
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', String(active));
    item.style.cssText = [
      'display:flex',
      'align-items:center',
      'gap:10px',
      'padding:7px 12px',
      'cursor:pointer',
      `background:${active ? `${c}14` : 'transparent'}`,
      'transition:background 0.12s',
    ].join(';');

    const av = document.createElement('span');
    av.style.cssText =
      `width:32px;height:32px;border-radius:50%;background:${c};color:#fff;` +
      `display:flex;align-items:center;justify-content:center;font-size:12px;` +
      `font-weight:700;flex-shrink:0;overflow:hidden;`;
    const avatarSrc = safeImageSrc(user.avatar);
    if (avatarSrc) {
      const img = document.createElement('img');
      img.src = avatarSrc;
      img.alt = '';
      img.style.cssText = 'width:100%;height:100%;object-fit:cover;';
      av.appendChild(img);
    } else {
      av.textContent = initials(user.name);
    }

    const text = document.createElement('span');
    const name = document.createElement('div');
    name.style.cssText = 'font-size:14px;font-weight:500;color:#1e293b;';
    name.textContent = user.name;
    text.appendChild(name);
    if (user.meta) {
      const meta = document.createElement('div');
      meta.style.cssText = 'font-size:11px;color:#94a3b8;margin-top:1px;';
      meta.textContent = user.meta;
      text.appendChild(meta);
    }
    item.appendChild(av);
    item.appendChild(text);
    if (active) {
      const hint = document.createElement('span');
      hint.style.cssText = 'margin-left:auto;font-size:10px;color:#94a3b8;';
      hint.textContent = '↵';
      item.appendChild(hint);
    }
    item.addEventListener('mousedown', (e) => {
      e.preventDefault();
      onSelect(user);
    });
    return item;
  };

  const position = (anchorRect: DOMRect): void => {
    if (posOverride) {
      Object.assign(el.style, posOverride);
      el.style.visibility = 'visible';
      return;
    }
    el.style.visibility = 'hidden';
    el.style.display = 'block';
    const popH = el.offsetHeight || 240;
    const vpH = window.innerHeight;
    const spaceBelow = vpH - anchorRect.bottom;
    const openUp = spaceBelow < popH && anchorRect.top > spaceBelow;
    el.style.left = `${Math.min(anchorRect.left, window.innerWidth - 260)}px`;
    if (openUp) {
      el.style.top = '';
      el.style.bottom = `${vpH - anchorRect.top + 4}px`;
    } else {
      el.style.bottom = '';
      el.style.top = `${anchorRect.bottom + 4}px`;
    }
    el.style.visibility = 'visible';
  };

  const update = (
    items: MentionItem[],
    selected: number,
    anchorRect: DOMRect,
    loading: boolean,
    trig: ResolvedTrigger,
  ): void => {
    header.textContent = trig.label;
    while (el.children.length > 1) el.removeChild(el.lastChild!);

    if (!items.length && !loading) {
      el.style.visibility = 'hidden';
      return;
    }
    if (loading && !items.length) {
      el.appendChild(message('Loading…'));
    } else {
      items.forEach((item, i) => {
        const node = buildItem(item, i === selected, trig);
        node.id = `${el.id}-opt-${i}`; // for aria-activedescendant
        el.appendChild(node);
      });
      (el.children[selected + 1] as HTMLElement)?.scrollIntoView({
        block: 'nearest',
      });
    }
    position(anchorRect);
  };

  const destroy = (): void => {
    el.parentNode?.removeChild(el);
  };
  return { el, update, destroy };
};

// ─── Factory ──────────────────────────────────────────────────────────────────

/**
 * Mounts a mention editor inside `opts.container` (vanilla JS core; the React
 * and Vue bindings wrap this). Call `destroy()` when the container goes away.
 *
 * Paste and drop insert plain text. Chips copied from an editor are restored
 * on paste only for items this editor already knows.
 *
 * @example
 * const editor = createMentionEditor({
 *   container: document.getElementById('comment')!,
 *   get users() { return users; },
 *   onSubmit: (text, { nodes }) => {
 *     save(serializeToPersist(nodes));
 *     editor.clear();
 *   },
 * });
 * // later
 * editor.destroy();
 */
export const createMentionEditor = (
  opts: MentionEditorOptions,
): MentionEditorInstance => {
  const {
    container,
    placeholder = 'Type @ to mention someone…',
    maxSuggestions = 8,
    disabled = false,
    onChange,
    onSubmit,
    onFocus,
    onBlur,
    popoverPosition,
    renderUser,
    palette = DEFAULT_MENTION_PALETTE,
    theme,
  } = opts;

  // ── Trigger normalization ─────────────────────────────────────────────────────

  const defaultFilter = (item: MentionItem, q: string): boolean =>
    item.name.toLowerCase().includes(q.toLowerCase());

  const normalizeTrigger = (t: MentionTrigger): ResolvedTrigger => ({
    trigger: t.trigger,
    items: Array.isArray(t.items) ? () => t.items as MentionItem[] : t.items,
    staticItems: Array.isArray(t.items)
      ? () => t.items as MentionItem[]
      : undefined,
    filter: t.filter ?? defaultFilter,
    serverFiltered: t.serverFiltered ?? false,
    debounce: t.debounce ?? 0,
    minChars: t.minChars ?? 0,
    allowSpaces: t.allowSpaces ?? false,
    maxSuggestions: t.maxSuggestions ?? maxSuggestions,
    color: t.color,
    label:
      t.label ??
      (t.trigger === '@' ? 'Mention someone' : `Insert ${t.trigger}`),
    renderItem: t.renderItem,
    onSelect: t.onSelect,
    allowCreate: t.allowCreate ?? !!t.onCreate,
    onCreate: t.onCreate,
    createLabel: t.createLabel ?? ((q) => `Create “${q}”`),
  });

  // Legacy: `users` + optional `renderUser` become the default `@` trigger.
  const triggers: ResolvedTrigger[] = (
    opts.triggers ?? [
      {
        trigger: '@',
        items: () => opts.users,
        ...(renderUser ? { renderItem: renderUser } : {}),
      },
    ]
  ).map(normalizeTrigger);
  if (!opts.triggers) triggers[0]!.staticItems = () => opts.users;

  const triggerChars = new Set(triggers.map((t) => t.trigger));
  const triggerFor = (ch: string): ResolvedTrigger | undefined =>
    triggers.find((t) => t.trigger === ch);

  // ── Known items (paste allow-list) ────────────────────────────────────────────
  // A pasted chip is restored only for an item this editor has already seen:
  // a suggestion it showed, an item it inserted, nodes the app set, or a static
  // item list. Its name / colour / avatar come from here, never the clipboard,
  // so clipboard data cannot forge a mention of an arbitrary id.

  const known = new Map<string, MentionItem>();
  const knownKey = (trigger: string, id: string): string =>
    `${trigger}\u0000${id}`;
  const remember = (trigger: string, item: MentionItem): void => {
    if (!item.id || typeof item[CREATE_MARK] === 'string') return;
    const key = knownKey(trigger, item.id);
    known.delete(key); // re-insert so the newest entry is evicted last
    known.set(key, item);
    if (known.size > MAX_KNOWN_ITEMS) {
      known.delete(known.keys().next().value as string);
    }
  };
  const lookupKnown = (trigger: string, id: string): MentionItem | undefined =>
    known.get(knownKey(trigger, id)) ??
    triggerFor(trigger)
      ?.staticItems?.()
      ?.find((it) => it.id === id);

  if (theme) applyTheme(container, theme);

  // ── DOM ───────────────────────────────────────────────────────────────────────

  const placeholderEl = document.createElement('div');
  placeholderEl.setAttribute('aria-hidden', 'true');
  placeholderEl.style.cssText = [
    'position:absolute',
    'top:0',
    'left:0',
    'color:#94a3b8',
    'pointer-events:none',
    'user-select:none',
    'white-space:pre-wrap',
    'font-size:inherit',
    'line-height:inherit',
  ].join(';');
  placeholderEl.textContent = placeholder;
  container.appendChild(placeholderEl);

  const editable = document.createElement('div');
  editable.contentEditable = disabled ? 'false' : 'true';
  editable.setAttribute('role', 'textbox');
  editable.setAttribute('aria-multiline', 'true');
  editable.setAttribute('aria-label', placeholder);
  editable.setAttribute('aria-autocomplete', 'list');
  editable.setAttribute('aria-expanded', 'false');
  editable.style.cssText = [
    'outline:none',
    'min-height:1.4em',
    'white-space:pre-wrap',
    'word-break:break-word',
    'caret-color:#1976d2',
    'text-align:left',
  ].join(';');
  container.appendChild(editable);

  // ── State ─────────────────────────────────────────────────────────────────────

  let mentionQuery: string | null = null;
  let mentionStart: number = -1;
  let selectedIndex: number = 0;
  let dropdown: DropdownState | null = null;
  let activeTrigger: ResolvedTrigger | null = null;
  let currentItems: MentionItem[] = [];
  let reqSeq = 0;
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;

  // ── Placeholder ───────────────────────────────────────────────────────────────

  const updatePlaceholder = (): void => {
    const nodes = domToNodes(editable, palette);
    const isEmpty =
      nodes.length === 0 ||
      (nodes.length === 1 &&
        nodes[0]!.type === 'text' &&
        (nodes[0] as TextNode).text === '');
    placeholderEl.style.display = isEmpty ? 'block' : 'none';
  };

  // ── Caret ─────────────────────────────────────────────────────────────────────

  const getCaretRect = (): DOMRect | null => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const r = sel.getRangeAt(0).cloneRange();
    r.collapse(true);
    const rect = r.getBoundingClientRect();
    if (!rect.width && !rect.height) return editable.getBoundingClientRect();
    return rect;
  };

  const placeCaretAtEnd = (): void => {
    const sel = window.getSelection();
    if (!sel) return;
    const r = document.createRange();
    r.selectNodeContents(editable);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
  };

  const rescueCaretFromChip = (): void => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    let node: Node | null = sel.getRangeAt(0).startContainer;
    while (node && node !== editable) {
      if (isChip(node as HTMLElement)) {
        placeCaretAtEnd();
        return;
      }
      node = node.parentNode;
    }
  };

  // ── Dropdown ──────────────────────────────────────────────────────────────────

  /** Syncs the combobox ARIA state on the editable to the dropdown. */
  const setCombobox = (open: boolean): void => {
    editable.setAttribute('aria-expanded', String(open));
    if (open && dropdown) {
      editable.setAttribute('aria-controls', dropdown.el.id);
      if (currentItems.length) {
        editable.setAttribute(
          'aria-activedescendant',
          `${dropdown.el.id}-opt-${selectedIndex}`,
        );
      } else {
        editable.removeAttribute('aria-activedescendant');
      }
    } else {
      editable.removeAttribute('aria-controls');
      editable.removeAttribute('aria-activedescendant');
    }
  };

  const showItems = (
    items: MentionItem[],
    anchorRect: DOMRect,
    loading: boolean,
  ): void => {
    if (!dropdown || !activeTrigger) return;
    for (const it of items) remember(activeTrigger.trigger, it);
    currentItems = items;
    if (selectedIndex >= items.length)
      selectedIndex = Math.max(0, items.length - 1);
    dropdown.update(items, selectedIndex, anchorRect, loading, activeTrigger);
    setCombobox(true);
  };

  const runResolve = (
    trig: ResolvedTrigger,
    query: string,
    anchorRect: DOMRect,
  ): void => {
    const raw = trig.items(query);
    const isPromise =
      !!raw && typeof (raw as PromiseLike<MentionItem[]>).then === 'function';
    const finalize = (list: MentionItem[]): MentionItem[] => {
      const filtered = trig.serverFiltered
        ? list
        : list.filter((it) => trig.filter(it, query));
      const out = filtered.slice(0, trig.maxSuggestions);
      const q = query.trim();
      // Offer a "Create …" row when nothing matches the query exactly.
      if (
        trig.allowCreate &&
        q !== '' &&
        !filtered.some((it) => it.name.toLowerCase() === q.toLowerCase())
      ) {
        out.push({ id: '', name: q, [CREATE_MARK]: q });
      }
      return out;
    };

    if (isPromise) {
      const seq = ++reqSeq;
      showItems([], anchorRect, true); // loading state
      Promise.resolve(raw as Promise<MentionItem[]>).then(
        (list) => {
          if (seq !== reqSeq || activeTrigger !== trig) return; // stale
          showItems(finalize(list ?? []), anchorRect, false);
        },
        () => {
          if (seq === reqSeq && activeTrigger === trig)
            showItems([], anchorRect, false);
        },
      );
    } else {
      reqSeq++; // invalidate any in-flight async
      showItems(finalize(raw as MentionItem[]), anchorRect, false);
    }
  };

  const resolveSuggestions = (
    trig: ResolvedTrigger,
    query: string,
    anchorRect: DOMRect,
  ): void => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = undefined;
    }
    if (trig.debounce > 0) {
      debounceTimer = setTimeout(
        () => runResolve(trig, query, anchorRect),
        trig.debounce,
      );
    } else {
      runResolve(trig, query, anchorRect);
    }
  };

  const openDropdown = (query: string, anchorRect: DOMRect): void => {
    if (!dropdown) dropdown = createDropdown(selectItem, popoverPosition);
    if (activeTrigger) resolveSuggestions(activeTrigger, query, anchorRect);
  };

  const refreshDropdown = (): void => {
    if (!dropdown || !activeTrigger) return;
    const rect = getCaretRect();
    if (rect)
      dropdown.update(currentItems, selectedIndex, rect, false, activeTrigger);
    setCombobox(true);
  };

  const closeDropdown = (): void => {
    dropdown?.destroy();
    dropdown = null;
    mentionQuery = null;
    selectedIndex = 0;
    activeTrigger = null;
    currentItems = [];
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = undefined;
    }
    reqSeq++; // invalidate in-flight async
    setCombobox(false);
  };

  // ── Select item ───────────────────────────────────────────────────────────────

  /**
   * Replaces the selection (or inserts at the caret) with `nodes`, then
   * re-normalizes + emits change. Falls back to appending when the selection
   * is outside the editor.
   */
  const insertNodesAtCaret = (insert: EditorNode[]): void => {
    const frag = document.createDocumentFragment();
    for (const n of insert) {
      frag.appendChild(
        n.type === 'text'
          ? document.createTextNode(n.text)
          : buildChip(n.user, n.displayName, palette, n.trigger),
      );
    }
    const last = frag.lastChild;
    const sel = window.getSelection();
    const range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
    if (sel && range && editable.contains(range.commonAncestorContainer)) {
      range.deleteContents();
      range.insertNode(frag);
      if (last) range.setStartAfter(last);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    } else {
      editable.appendChild(frag);
      placeCaretAtEnd();
    }
    const caret = getCaretOffset(editable);
    const nodes = mergeTextNodes(domToNodes(editable, palette));
    nodesToDom(editable, nodes, palette);
    setCaretOffset(editable, caret);
    onChange?.(...buildCallbackArgs(nodes));
    updatePlaceholder();
  };

  /** Inserts plain text at the caret (slash-command `ctx.insertText`). */
  const insertTextAtCaret = (text: string): void =>
    insertNodesAtCaret([{ type: 'text', text }]);

  const selectItem = (selected: MentionItem): void => {
    const trig = activeTrigger;
    if (!trig) return;
    // "Create …" row → mint the real item (onCreate, or default {id,name}).
    const createQ = selected[CREATE_MARK];
    const item: MentionItem =
      typeof createQ === 'string'
        ? (trig.onCreate?.(createQ) ?? { id: createQ, name: createQ })
        : selected;
    const nodes = domToNodes(editable, palette);
    const endOffset = mentionStart + 1 + (mentionQuery?.length ?? 0);
    // Apply the trigger's default color when the item has none of its own.
    const chipUser: MentionItem =
      item.color || !trig.color ? item : { ...item, color: trig.color };
    remember(trig.trigger, chipUser);

    let charCount = 0,
      tni = -1,
      tci = -1,
      eni = -1,
      eci = -1;
    for (let ni = 0; ni < nodes.length; ni++) {
      const node = nodes[ni]!;
      const len = node.type === 'text' ? node.text.length : 1;
      if (tni < 0 && charCount + len > mentionStart && node.type === 'text') {
        tni = ni;
        tci = mentionStart - charCount;
      }
      if (eni < 0 && charCount + len >= endOffset && node.type === 'text') {
        eni = ni;
        eci = endOffset - charCount;
      }
      charCount += len;
      if (tni >= 0 && eni >= 0) break;
    }
    if (tni < 0) return;

    const newNodes: EditorNode[] = [];
    let insertedAt = -1;
    for (let ni = 0; ni < nodes.length; ni++) {
      if (ni < tni || ni > eni) {
        newNodes.push(nodes[ni]!);
        continue;
      }
      if (ni === tni) {
        const tn = nodes[ni] as TextNode;
        const before = tn.text.slice(0, tci);
        const after = ni === eni ? tn.text.slice(eci) : '';
        if (trig.onSelect) {
          // Slash-command: drop the trigger text, keep surrounding text.
          const merged = before + after;
          if (merged) newNodes.push({ type: 'text', text: merged });
        } else {
          if (before) newNodes.push({ type: 'text', text: before });
          insertedAt = newNodes.length;
          newNodes.push({
            type: 'mention',
            user: chipUser,
            displayName: chipUser.name,
            ...(trig.trigger !== '@' ? { trigger: trig.trigger } : {}),
          });
          newNodes.push({ type: 'text', text: ' ' + after });
        }
      }
    }

    nodesToDom(editable, newNodes, palette);
    onChange?.(...buildCallbackArgs(newNodes));

    // ── Slash-command action: run the callback instead of inserting a chip ──
    if (trig.onSelect) {
      editable.focus();
      setCaretOffset(editable, mentionStart); // caret where the trigger text was
      closeDropdown();
      updatePlaceholder();
      trig.onSelect(item, {
        trigger: trig.trigger,
        insertText: insertTextAtCaret,
      });
      return;
    }

    // Locate chip by index, not by id — fixes duplicate-mention caret jump
    const chipDomNode = editable.childNodes[insertedAt] as
      | HTMLElement
      | undefined;
    if (chipDomNode) {
      const textAfter = chipDomNode.nextSibling;
      const sel = window.getSelection();
      if (sel && textAfter?.nodeType === Node.TEXT_NODE) {
        const r = document.createRange();
        r.setStart(textAfter, 1);
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
      }
    }

    closeDropdown();
    updatePlaceholder();
    editable.focus();
  };

  // ── Input ─────────────────────────────────────────────────────────────────────

  // ── IME composition ───────────────────────────────────────────────────────────
  // While an input method (Chinese, Japanese, Korean, …) is composing, the
  // browser owns the text node being edited. Re-rendering it mid-composition
  // cancels or garbles the candidate, so input handling waits for the end.

  let composing = false;
  let compositionFlush: ReturnType<typeof setTimeout> | undefined;

  const onCompositionStart = (): void => {
    composing = true;
    if (compositionFlush) clearTimeout(compositionFlush);
    compositionFlush = undefined;
  };

  const onCompositionEnd = (): void => {
    composing = false;
    // Firefox sends one more `input` after `compositionend`; Chrome sent its
    // last one before. Process once: whichever comes first clears the timer.
    compositionFlush = setTimeout(() => {
      compositionFlush = undefined;
      onInput();
    }, 0);
  };

  const onInput = (e?: Event): void => {
    if (composing || (e as InputEvent | undefined)?.isComposing) return;
    if (compositionFlush) {
      clearTimeout(compositionFlush);
      compositionFlush = undefined;
    }
    const caret = getCaretOffset(editable);
    const nodes = domToNodes(editable, palette);
    nodesToDom(editable, nodes, palette);
    setCaretOffset(editable, caret);
    onChange?.(...buildCallbackArgs(nodes));
    updatePlaceholder();

    const flat = nodes
      .map((n) => (n.type === 'text' ? n.text : '\x00'))
      .join('');

    // Scan back to the nearest trigger char, stopping at a newline / chip.
    let triggerOffset = -1;
    let triggerChar = '';
    for (let i = caret - 1; i >= 0; i--) {
      const ch = flat[i]!;
      if (ch === '\n' || ch === '\x00') break;
      if (triggerChars.has(ch)) {
        triggerOffset = i;
        triggerChar = ch;
        break;
      }
    }

    const trig = triggerOffset >= 0 ? triggerFor(triggerChar) : undefined;
    const query = trig ? flat.slice(triggerOffset + 1, caret) : '';
    const valid =
      !!trig &&
      (trig.allowSpaces || !/\s/.test(query)) &&
      query.length >= trig.minChars;

    if (trig && valid) {
      activeTrigger = trig;
      mentionStart = triggerOffset;
      mentionQuery = query;
      selectedIndex = 0;
      const rect = getCaretRect();
      if (rect) openDropdown(query, rect);
    } else {
      closeDropdown();
    }
  };

  // ── Keydown ───────────────────────────────────────────────────────────────────

  const onKeyDown = (e: KeyboardEvent): void => {
    // Keys that confirm or edit an IME candidate (Enter, arrows, Backspace)
    // belong to the input method. Safari reports keyCode 229 for the Enter
    // that ends a composition, after `compositionend`.
    if (composing || e.isComposing || e.keyCode === 229) return;
    // Dropdown navigation — over the currently displayed (possibly async) items
    if (mentionQuery !== null && dropdown && activeTrigger) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        selectedIndex = Math.min(selectedIndex + 1, currentItems.length - 1);
        refreshDropdown();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        selectedIndex = Math.max(selectedIndex - 1, 0);
        refreshDropdown();
        return;
      }
      if ((e.key === 'Enter' || e.key === 'Tab') && currentItems.length) {
        e.preventDefault();
        selectItem(currentItems[selectedIndex]!);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        closeDropdown();
        return;
      }
    }

    const sel = window.getSelection();

    // ── Handle Backspace / Delete ─────────────────────────────────────────────

    if (e.key === 'Backspace' || e.key === 'Delete') {
      const direction = e.key === 'Backspace' ? 'before' : 'after';

      // Case 1 — expanded selection: delete everything in the range,
      // including any chips that fall partially or fully inside it.
      if (sel && !sel.isCollapsed) {
        e.preventDefault();
        handleSelectionDeletion(
          editable,
          (text, meta) => {
            onChange?.(text, meta);
            updatePlaceholder();
          },
          palette,
        );
        return;
      }

      // Case 2 — collapsed caret adjacent to a chip: shrink or remove chip.
      const chip = getAdjacentChip(editable, direction);
      if (chip) {
        e.preventDefault();
        handleChipDeletion(
          editable,
          chip,
          direction,
          (text, meta) => {
            onChange?.(text, meta);
            updatePlaceholder();
          },
          palette,
        );
        return;
      }

      // Case 3 — everything else: let the browser handle it normally.
    }

    // Shift+Enter — newline
    if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        const nl = document.createTextNode('\n');
        range.insertNode(nl);
        range.setStartAfter(nl);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        const caret = getCaretOffset(editable);
        const nodes = domToNodes(editable, palette);
        nodesToDom(editable, nodes, palette);
        setCaretOffset(editable, caret);
        onChange?.(...buildCallbackArgs(nodes));
        updatePlaceholder();
      }
      return;
    }

    // Enter — submit if handler provided, otherwise insert newline
    if (e.key === 'Enter' && !e.shiftKey) {
      if (onSubmit) {
        e.preventDefault();
        onSubmit(...buildCallbackArgs(domToNodes(editable, palette)));
      }
      // No onSubmit — let the browser insert a newline naturally
    }
  };

  // ── Outside click ─────────────────────────────────────────────────────────────

  const onDocClick = (e: MouseEvent): void => {
    if (
      dropdown &&
      !dropdown.el.contains(e.target as Node) &&
      !editable.contains(e.target as Node)
    ) {
      closeDropdown();
    }
  };

  // ── Focus / blur ──────────────────────────────────────────────────────────────

  const handleFocus = (): void => {
    rescueCaretFromChip();
    onFocus?.();
  };

  const handleBlur = (): void => {
    onBlur?.();
  };

  // ── Clipboard / drag-and-drop ─────────────────────────────────────────────────
  // The browser's default paste/drop inserts foreign HTML into the editor. That
  // HTML could carry forged chip attributes (a mention of any id under any
  // name) or `<img>` tags that make network requests. So we handle the events
  // ourselves: plain text in, plus our own chip format for allow-listed items.

  /** Nodes inside the current selection, or `null` when none in the editor. */
  const selectedNodes = (): EditorNode[] | null => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    if (!editable.contains(range.commonAncestorContainer)) return null;
    const holder = document.createElement('div');
    holder.appendChild(range.cloneContents());
    return domToNodes(holder, palette);
  };

  const writeClipboard = (e: ClipboardEvent): boolean => {
    const nodes = selectedNodes();
    if (!nodes || !e.clipboardData) return false;
    e.preventDefault();
    e.clipboardData.setData('text/plain', serializeToText(nodes));
    e.clipboardData.setData(
      CLIPBOARD_MIME,
      JSON.stringify({
        v: 1,
        nodes: nodes.map((n) =>
          n.type === 'text'
            ? { text: n.text }
            : {
                trigger: n.trigger ?? '@',
                id: n.user.id,
                displayName: n.displayName,
              },
        ),
      }),
    );
    return true;
  };

  /** Parses our clipboard format, resolving every chip via the allow-list. */
  const parseClipboardNodes = (raw: string): EditorNode[] | null => {
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
    const list = (data as { nodes?: unknown } | null)?.nodes;
    if (!Array.isArray(list) || list.length > MAX_PASTE_NODES) return null;
    const out: EditorNode[] = [];
    for (const entry of list as unknown[]) {
      if (!entry || typeof entry !== 'object') return null;
      const e = entry as Record<string, unknown>;
      if (typeof e.text === 'string') {
        out.push({ type: 'text', text: e.text });
        continue;
      }
      if (typeof e.trigger !== 'string' || typeof e.id !== 'string') {
        return null;
      }
      const shown = typeof e.displayName === 'string' ? e.displayName : '';
      const item = lookupKnown(e.trigger, e.id);
      if (!item) {
        // Unknown id: keep what the user saw, as plain text.
        out.push({ type: 'text', text: `${e.trigger}${shown}` });
        continue;
      }
      out.push({
        type: 'mention',
        user: item,
        // A shortened chip ("Alice" of "Alice Johnson") keeps its short name;
        // anything that is not part of the real name is replaced by it.
        displayName:
          shown.trim() && item.name.includes(shown) ? shown : item.name,
        ...(e.trigger !== '@' ? { trigger: e.trigger } : {}),
      });
    }
    return out;
  };

  /** Our chip format when present, else plain text; never HTML. */
  const readTransfer = (dt: DataTransfer | null): EditorNode[] => {
    if (!dt) return [];
    const ours = dt.getData(CLIPBOARD_MIME);
    const parsed = ours ? parseClipboardNodes(ours) : null;
    if (parsed) return parsed;
    const text = dt.getData('text/plain').replace(/\r\n?/g, '\n');
    return text ? [{ type: 'text', text }] : [];
  };

  const onCopy = (e: ClipboardEvent): void => {
    writeClipboard(e);
  };

  const onCut = (e: ClipboardEvent): void => {
    if (!writeClipboard(e)) return;
    handleSelectionDeletion(
      editable,
      (text, meta) => {
        onChange?.(text, meta);
        updatePlaceholder();
      },
      palette,
    );
  };

  const onPaste = (e: ClipboardEvent): void => {
    e.preventDefault();
    if (editable.contentEditable !== 'true') return;
    const nodes = readTransfer(e.clipboardData);
    closeDropdown();
    if (nodes.length) insertNodesAtCaret(nodes);
  };

  const onDrop = (e: DragEvent): void => {
    e.preventDefault();
    if (editable.contentEditable !== 'true') return;
    const nodes = readTransfer(e.dataTransfer);
    if (!nodes.length) return;
    // Move the caret to the drop point when the browser can tell us where.
    const doc = document as Document & {
      caretPositionFromPoint?: (
        x: number,
        y: number,
      ) => { offsetNode: Node; offset: number } | null;
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
    };
    const pos = doc.caretPositionFromPoint?.(e.clientX, e.clientY);
    const range = pos
      ? document.createRange()
      : doc.caretRangeFromPoint?.(e.clientX, e.clientY);
    if (pos && range) range.setStart(pos.offsetNode, pos.offset);
    const sel = window.getSelection();
    if (range && sel && editable.contains(range.startContainer)) {
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    }
    closeDropdown();
    editable.focus();
    insertNodesAtCaret(nodes);
  };

  // Dragging a selection would move live chip markup through the browser's
  // HTML drop path; copy/cut + paste covers the same need safely.
  const onDragStart = (e: DragEvent): void => e.preventDefault();

  // ── Wire events ───────────────────────────────────────────────────────────────

  editable.addEventListener('copy', onCopy);
  editable.addEventListener('cut', onCut);
  editable.addEventListener('paste', onPaste);
  editable.addEventListener('drop', onDrop);
  editable.addEventListener('dragstart', onDragStart);
  editable.addEventListener('compositionstart', onCompositionStart);
  editable.addEventListener('compositionend', onCompositionEnd);
  editable.addEventListener('input', onInput);
  editable.addEventListener('keydown', onKeyDown);
  editable.addEventListener('focus', handleFocus);
  editable.addEventListener('blur', handleBlur);
  editable.addEventListener('click', rescueCaretFromChip);
  document.addEventListener('click', onDocClick);

  updatePlaceholder();

  // ── Public API ────────────────────────────────────────────────────────────────

  const getNodes = (): EditorNode[] => domToNodes(editable, palette);

  const setNodes = (nodes: EditorNode[], emit = false): void => {
    for (const n of nodes) {
      if (n.type === 'mention') remember(n.trigger ?? '@', n.user);
    }
    nodesToDom(editable, nodes, palette);
    updatePlaceholder();
    placeCaretAtEnd();
    if (emit) onChange?.(...buildCallbackArgs(nodes));
  };

  const setPlaceholder = (text: string): void => {
    placeholderEl.textContent = text;
    editable.setAttribute('aria-label', text);
    updatePlaceholder();
  };

  const focus = (): void => {
    editable.focus();
    placeCaretAtEnd();
  };

  const clear = (): void => {
    editable.innerHTML = '';
    closeDropdown();
    updatePlaceholder();
    onChange?.(...buildCallbackArgs([]));
  };

  const setDisabled = (value: boolean): void => {
    editable.contentEditable = value ? 'false' : 'true';
  };

  const destroy = (): void => {
    editable.removeEventListener('copy', onCopy);
    editable.removeEventListener('cut', onCut);
    editable.removeEventListener('paste', onPaste);
    editable.removeEventListener('drop', onDrop);
    editable.removeEventListener('dragstart', onDragStart);
    editable.removeEventListener('compositionstart', onCompositionStart);
    editable.removeEventListener('compositionend', onCompositionEnd);
    if (compositionFlush) clearTimeout(compositionFlush);
    editable.removeEventListener('input', onInput);
    editable.removeEventListener('keydown', onKeyDown);
    editable.removeEventListener('focus', handleFocus);
    editable.removeEventListener('blur', handleBlur);
    editable.removeEventListener('click', rescueCaretFromChip);
    document.removeEventListener('click', onDocClick);
    closeDropdown();
    container.innerHTML = '';
  };

  return {
    getNodes,
    setNodes,
    focus,
    clear,
    destroy,
    setPlaceholder,
    setDisabled,
    el: editable,
  };
};
