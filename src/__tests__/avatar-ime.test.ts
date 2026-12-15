/**
 * Regression tests: chips keep their full item (avatar, meta, custom fields)
 * across re-renders, and IME composition is not interrupted.
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  createMentionEditor,
  type EditorCallbackMeta,
  type MentionEditorOptions,
  type MentionNode,
  type MentionUser,
} from '../mention-editor';
import { ALL_USERS, alice, text, mention } from './helpers';

const AVATAR = 'https://cdn.example.com/alice.png';
const aliceFull: MentionUser = {
  ...alice,
  avatar: AVATAR,
  email: 'alice@example.com',
  team: 'Platform',
};

function createEditor(overrides: Partial<MentionEditorOptions> = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const onChange = vi.fn<(text: string, meta: EditorCallbackMeta) => void>();
  const onSubmit = vi.fn();
  const editor = createMentionEditor({
    container,
    users: [aliceFull, ...ALL_USERS.slice(1)],
    onChange,
    onSubmit,
    ...overrides,
  });
  const editable = container.querySelector(
    '[contenteditable]',
  ) as HTMLDivElement;
  return { editor, editable, onChange, onSubmit };
}

function placeCaretAtEnd(el: HTMLElement): void {
  const sel = window.getSelection()!;
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(false);
  sel.removeAllRanges();
  sel.addRange(r);
}

function fire(
  el: HTMLElement,
  type: string,
  props: Record<string, unknown> = {},
) {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  for (const [k, v] of Object.entries(props)) {
    Object.defineProperty(ev, k, { value: v });
  }
  el.dispatchEvent(ev);
  return ev;
}

function keydown(
  el: HTMLElement,
  key: string,
  props: Record<string, unknown> = {},
) {
  return fire(el, 'keydown', { key, shiftKey: false, ...props });
}

/** Simulates the browser typing `t` at the end of the editor. */
function typeAtEnd(el: HTMLElement, t: string): void {
  const last = el.lastChild;
  if (last?.nodeType === Node.TEXT_NODE) last.textContent += t;
  else el.appendChild(document.createTextNode(t));
  placeCaretAtEnd(el);
}

const flushTimers = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  document.body.innerHTML = '';
});

// ─── Avatar and full item survive re-renders ──────────────────────────────────

describe('chip item persistence', () => {
  it('keeps the avatar after typing (input re-renders every chip)', () => {
    const { editor, editable } = createEditor();
    editor.setNodes([mention(aliceFull), text(' ')]);
    expect(editable.querySelector('img')?.getAttribute('src')).toBe(AVATAR);

    typeAtEnd(editable, 'hi');
    fire(editable, 'input');

    expect(editable.querySelector('img')?.getAttribute('src')).toBe(AVATAR);
  });

  it('keeps the avatar when Backspace shortens the chip', () => {
    const { editor, editable } = createEditor();
    editor.setNodes([mention(aliceFull)]);
    placeCaretAtEnd(editable);
    keydown(editable, 'Backspace');

    const chip = editable.querySelector('[data-mention-id]') as HTMLElement;
    expect(chip.getAttribute('data-mention-display')).toBe('Alice');
    expect(chip.querySelector('img')?.getAttribute('src')).toBe(AVATAR);
  });

  it('returns the full item from getNodes and in mentionedUsers', () => {
    const { editor, editable, onChange } = createEditor();
    editor.setNodes([mention(aliceFull), text(' ')]);
    typeAtEnd(editable, 'x');
    fire(editable, 'input');

    const node = editor.getNodes()[0] as MentionNode;
    expect(node.user).toMatchObject({
      id: 'u1',
      name: 'Alice Johnson',
      avatar: AVATAR,
      email: 'alice@example.com',
      team: 'Platform',
      meta: 'Engineering',
    });
    const meta = onChange.mock.lastCall![1];
    expect(meta.mentionedUsers[0]).toMatchObject({
      avatar: AVATAR,
      team: 'Platform',
    });
  });

  it('keeps the avatar for a chip inserted from the dropdown', () => {
    const { editable } = createEditor();
    editable.textContent = '@Ali';
    placeCaretAtEnd(editable);
    fire(editable, 'input');
    keydown(editable, 'Enter');
    expect(editable.querySelector('img')?.getAttribute('src')).toBe(AVATAR);

    typeAtEnd(editable, 'more');
    fire(editable, 'input');
    expect(editable.querySelector('img')?.getAttribute('src')).toBe(AVATAR);
  });

  it('still fills a derived colour for items without one', () => {
    const { editor, editable } = createEditor();
    editor.setNodes([mention(ALL_USERS[1]!), text(' ')]); // bob: no colour
    typeAtEnd(editable, 'x');
    fire(editable, 'input');
    const node = editor.getNodes()[0] as MentionNode;
    expect(node.user.color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(node.user.meta).toBe('Design');
  });
});

// ─── IME composition ──────────────────────────────────────────────────────────

describe('IME composition', () => {
  it('does not re-render or emit while composing', () => {
    const { editor, editable, onChange } = createEditor();
    editor.setNodes([text('a')]);
    const textNode = editable.firstChild;

    fire(editable, 'compositionstart');
    typeAtEnd(editable, 'に');
    fire(editable, 'input', { isComposing: true });

    expect(editable.firstChild).toBe(textNode); // same node: not rebuilt
    expect(onChange).not.toHaveBeenCalled();
  });

  it('processes the text once after compositionend (Chrome order)', async () => {
    const { editor, editable, onChange } = createEditor();
    editor.setNodes([text('a')]);
    fire(editable, 'compositionstart');
    typeAtEnd(editable, '日本');
    fire(editable, 'input', { isComposing: true });
    fire(editable, 'compositionend');
    await flushTimers();

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.lastCall![0]).toBe('a日本');
  });

  it('processes the text once when input follows compositionend (Firefox order)', async () => {
    const { editor, editable, onChange } = createEditor();
    editor.setNodes([text('a')]);
    fire(editable, 'compositionstart');
    typeAtEnd(editable, '日本');
    fire(editable, 'compositionend');
    fire(editable, 'input', { isComposing: false });
    await flushTimers();

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.lastCall![0]).toBe('a日本');
  });

  it('opens the mention dropdown for a query typed with an IME', async () => {
    const { editable } = createEditor();
    fire(editable, 'compositionstart');
    typeAtEnd(editable, '@Ali');
    fire(editable, 'input', { isComposing: true });
    expect(document.querySelector('[role="listbox"]')).toBeNull();

    fire(editable, 'compositionend');
    await flushTimers();
    expect(document.querySelector('[role="listbox"]')).not.toBeNull();
  });

  it('Enter that confirms a candidate does not submit', () => {
    const { editor, editable, onSubmit } = createEditor();
    editor.setNodes([text('hi')]);
    placeCaretAtEnd(editable);

    fire(editable, 'compositionstart');
    const during = keydown(editable, 'Enter', { isComposing: true });
    fire(editable, 'compositionend');
    // Safari: the confirming Enter arrives after compositionend with keyCode 229.
    const safari = keydown(editable, 'Enter', { keyCode: 229 });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(during.defaultPrevented).toBe(false);
    expect(safari.defaultPrevented).toBe(false);

    keydown(editable, 'Enter');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('Enter that confirms a candidate does not pick a dropdown item', async () => {
    const { editor, editable } = createEditor();
    editable.textContent = '@Ali';
    placeCaretAtEnd(editable);
    fire(editable, 'input');
    expect(document.querySelector('[role="listbox"]')).not.toBeNull();

    fire(editable, 'compositionstart');
    keydown(editable, 'Enter', { isComposing: true });
    fire(editable, 'compositionend');
    await flushTimers();

    expect(editor.getNodes().some((n) => n.type === 'mention')).toBe(false);
  });

  it('cancels a pending flush on destroy', async () => {
    const { editor, editable, onChange } = createEditor();
    fire(editable, 'compositionstart');
    typeAtEnd(editable, 'x');
    fire(editable, 'compositionend');
    editor.destroy();
    await flushTimers();
    expect(onChange).not.toHaveBeenCalled();
  });
});
