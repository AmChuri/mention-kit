/**
 * Security regression tests (0.6.0): clipboard / drop handling, colour and
 * avatar validation, and the linear-time colour check.
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  createMentionEditor,
  deriveColor,
  isSafeCSSColor,
  renderCommentMessageToHTML,
  safeCSSColor,
  safeImageSrc,
  type EditorNode,
  type MentionEditorOptions,
  type MentionUser,
} from '../mention-editor';
import { alice, bob, ALL_USERS, text, mention } from './helpers';

const MIME = 'application/x-mention-kit+json';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function createEditor(overrides: Partial<MentionEditorOptions> = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const onChange = vi.fn();
  const editor = createMentionEditor({
    container,
    users: ALL_USERS,
    onChange,
    ...overrides,
  });
  const editable = container.querySelector(
    '[contenteditable]',
  ) as HTMLDivElement;
  return { editor, editable, onChange };
}

/** Minimal DataTransfer stand-in: happy-dom's clipboard support is partial. */
function fakeTransfer(data: Record<string, string> = {}) {
  const store = { ...data };
  return {
    store,
    getData: (type: string) => store[type] ?? '',
    setData: (type: string, value: string) => {
      store[type] = value;
    },
  };
}

function fire(
  el: HTMLElement,
  type: 'paste' | 'copy' | 'cut' | 'drop' | 'dragstart',
  transfer: ReturnType<typeof fakeTransfer> | null,
): Event {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  const key =
    type === 'drop' || type === 'dragstart' ? 'dataTransfer' : 'clipboardData';
  Object.defineProperty(ev, key, { value: transfer });
  el.dispatchEvent(ev);
  return ev;
}

function placeCaretAtEnd(el: HTMLElement): void {
  const sel = window.getSelection()!;
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(false);
  sel.removeAllRanges();
  sel.addRange(r);
}

function selectAll(el: HTMLElement): void {
  const sel = window.getSelection()!;
  const r = document.createRange();
  r.selectNodeContents(el);
  sel.removeAllRanges();
  sel.addRange(r);
}

const mentions = (nodes: EditorNode[]) =>
  nodes.filter((n) => n.type === 'mention');

afterEach(() => {
  document.body.innerHTML = '';
});

// ─── Colour validation ────────────────────────────────────────────────────────

describe('isSafeCSSColor', () => {
  it.each([
    '#fff',
    '#7c3aed',
    '#7c3aed80',
    'rgb(1, 2, 3)',
    'rgba(1,2,3,0.5)',
    'rgb(1 2 3 / 50%)',
    'hsl(120, 50%, 40%)',
    'rebeccapurple',
    'var(--brand-500)',
  ])('accepts %s', (c) => {
    expect(isSafeCSSColor(c)).toBe(true);
  });

  it.each([
    'red;background:url(https://evil.test/x)',
    'red" onmouseover="alert(1)',
    'url(https://evil.test/x)',
    'expression(alert(1))',
    'var(--x);color:red',
    '#12345',
    'rgb(1,2,3);x:y',
    `#${'a'.repeat(70)}`,
  ])('rejects %s', (c) => {
    expect(isSafeCSSColor(c)).toBe(false);
  });

  it('runs in linear time on adversarial input (ReDoS regression)', () => {
    const evil = `rgb(${' '.repeat(100_000)}x`;
    const start = performance.now();
    expect(safeCSSColor(evil, 'u1')).toMatch(/^#/);
    expect(performance.now() - start).toBeLessThan(50);
  });
});

describe('palette validation', () => {
  it('replaces an unsafe palette entry with a default colour', () => {
    const evil = ['red;background:url(https://evil.test/x)'];
    expect(deriveColor('u1', evil)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('never lets a palette entry break out of the HTML style attribute', () => {
    const html = renderCommentMessageToHTML(
      'hi @{zz}',
      [],
      ['"><img src=x onerror=alert(1)>'],
    );
    expect(html).not.toContain('<img');
    expect(html).not.toContain('onerror');
  });

  it('keeps CSS variables usable as palette entries', () => {
    expect(deriveColor('u1', ['var(--brand)'])).toBe('var(--brand)');
  });
});

describe('suggestion dropdown colours', () => {
  it('ignores an injected item colour', async () => {
    const evilUser: MentionUser = {
      id: 'e1',
      name: 'Eve',
      color: 'red;background-image:url(https://evil.test/track)',
    };
    const { editable } = createEditor({ users: [evilUser] });
    editable.textContent = '@';
    placeCaretAtEnd(editable);
    editable.dispatchEvent(new Event('input', { bubbles: true }));
    const listbox = document.querySelector('[role="listbox"]') as HTMLElement;
    expect(listbox).toBeTruthy();
    expect(listbox.innerHTML).not.toContain('evil.test');
  });
});

// ─── Avatar URLs ──────────────────────────────────────────────────────────────

describe('safeImageSrc', () => {
  it.each([
    'https://cdn.test/a.png',
    'http://cdn.test/a.png',
    '/avatars/a.png',
    'a.png',
    '//cdn.test/a.png',
    'data:image/png;base64,AAAA',
    'blob:https://app.test/1234',
  ])('allows %s', (src) => {
    expect(safeImageSrc(src)).toBe(src);
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'file:///etc/passwd',
    'vbscript:msgbox',
  ])('blocks %s', (src) => {
    expect(safeImageSrc(src)).toBeUndefined();
  });

  it('chips fall back to initials for a blocked avatar', () => {
    const { editor, editable } = createEditor();
    editor.setNodes([
      mention({ ...alice, avatar: 'javascript:alert(1)' }) as EditorNode,
    ]);
    expect(editable.querySelector('img')).toBeNull();
    expect(editable.textContent).toContain('AJ');
  });
});

// ─── Paste ────────────────────────────────────────────────────────────────────

describe('paste', () => {
  it('inserts plain text and ignores HTML (no forged chips)', () => {
    const { editor, editable, onChange } = createEditor();
    editor.setNodes([text('Hi ')]);
    placeCaretAtEnd(editable);
    const ev = fire(
      editable,
      'paste',
      fakeTransfer({
        'text/html':
          '<span data-mention-id="ceo" data-mention-name="Bob" data-mention-display="Bob">Bob</span><img src="https://evil.test/pixel">',
        'text/plain': 'Bob',
      }),
    );
    expect(ev.defaultPrevented).toBe(true);
    expect(editor.getNodes()).toEqual([text('Hi Bob')]);
    expect(editable.querySelector('img')).toBeNull();
    expect(onChange).toHaveBeenLastCalledWith(
      'Hi Bob',
      expect.objectContaining({ mentionedUserIds: [] }),
    );
  });

  it('normalises Windows line endings', () => {
    const { editor, editable } = createEditor();
    placeCaretAtEnd(editable);
    fire(editable, 'paste', fakeTransfer({ 'text/plain': 'a\r\nb\rc' }));
    expect(editor.getNodes()).toEqual([text('a\nb\nc')]);
  });

  it('turns a chip for an unknown id into plain text', () => {
    const { editor, editable } = createEditor();
    placeCaretAtEnd(editable);
    fire(
      editable,
      'paste',
      fakeTransfer({
        [MIME]: JSON.stringify({
          v: 1,
          nodes: [{ trigger: '@', id: 'ceo', displayName: 'Bob Smith' }],
        }),
        'text/plain': '@Bob Smith',
      }),
    );
    expect(mentions(editor.getNodes())).toHaveLength(0);
    expect(editor.getNodes()).toEqual([text('@Bob Smith')]);
  });

  it('restores a known chip with its real name, not the clipboard name', () => {
    const { editor, editable } = createEditor();
    placeCaretAtEnd(editable);
    fire(
      editable,
      'paste',
      fakeTransfer({
        [MIME]: JSON.stringify({
          v: 1,
          nodes: [{ trigger: '@', id: alice.id, displayName: 'Bob Smith' }],
        }),
      }),
    );
    const [chip] = mentions(editor.getNodes());
    expect(chip).toMatchObject({
      user: { id: alice.id, name: alice.name },
      displayName: alice.name,
    });
  });

  it('keeps a shortened display name that is part of the real name', () => {
    const { editor, editable } = createEditor();
    placeCaretAtEnd(editable);
    fire(
      editable,
      'paste',
      fakeTransfer({
        [MIME]: JSON.stringify({
          v: 1,
          nodes: [{ trigger: '@', id: alice.id, displayName: 'Alice' }],
        }),
      }),
    );
    expect(mentions(editor.getNodes())[0]).toMatchObject({
      displayName: 'Alice',
    });
  });

  it('falls back to text/plain when the chip payload is malformed', () => {
    const { editor, editable } = createEditor();
    placeCaretAtEnd(editable);
    fire(
      editable,
      'paste',
      fakeTransfer({ [MIME]: '{not json', 'text/plain': 'hello' }),
    );
    expect(editor.getNodes()).toEqual([text('hello')]);
  });

  it('restores items for non-@ triggers from their static list', () => {
    const tags = [{ id: 't1', name: 'bug' }];
    const { editor, editable } = createEditor({
      triggers: [{ trigger: '#', items: tags }],
    });
    placeCaretAtEnd(editable);
    fire(
      editable,
      'paste',
      fakeTransfer({
        [MIME]: JSON.stringify({
          v: 1,
          nodes: [
            { trigger: '#', id: 't1', displayName: 'bug' },
            { trigger: '#', id: 'nope', displayName: 'nope' },
          ],
        }),
      }),
    );
    const nodes = editor.getNodes();
    expect(mentions(nodes)).toHaveLength(1);
    expect(mentions(nodes)[0]).toMatchObject({
      trigger: '#',
      user: { id: 't1' },
    });
    expect(nodes.at(-1)).toEqual(text('#nope'));
  });
});

// ─── Copy / cut ───────────────────────────────────────────────────────────────

describe('copy and cut', () => {
  it('copy writes plain text plus the chip format, and round-trips', () => {
    const a = createEditor();
    a.editor.setNodes([
      text('Hey '),
      mention(alice),
      text(' and '),
      mention(bob),
    ]);
    selectAll(a.editable);
    const dt = fakeTransfer();
    const ev = fire(a.editable, 'copy', dt);
    expect(ev.defaultPrevented).toBe(true);
    expect(dt.store['text/plain']).toBe('Hey @Alice Johnson and @Bob Smith');
    expect(JSON.parse(dt.store[MIME]!).nodes).toHaveLength(4);

    const b = createEditor();
    placeCaretAtEnd(b.editable);
    fire(b.editable, 'paste', dt);
    expect(b.editor.getNodes()).toEqual(a.editor.getNodes());
  });

  it('copy with no selection leaves the browser default alone', () => {
    const { editable } = createEditor();
    placeCaretAtEnd(editable);
    const ev = fire(editable, 'copy', fakeTransfer());
    expect(ev.defaultPrevented).toBe(false);
  });

  it('cut copies and removes the selection', () => {
    const { editor, editable, onChange } = createEditor();
    editor.setNodes([text('Hi '), mention(alice)]);
    selectAll(editable);
    const dt = fakeTransfer();
    fire(editable, 'cut', dt);
    expect(dt.store['text/plain']).toBe('Hi @Alice Johnson');
    expect(editor.getNodes()).toEqual([]);
    expect(onChange).toHaveBeenCalled();
  });
});

// ─── Drag and drop ────────────────────────────────────────────────────────────

describe('drag and drop', () => {
  it('drop inserts plain text only', () => {
    const { editor, editable } = createEditor();
    placeCaretAtEnd(editable);
    const ev = fire(
      editable,
      'drop',
      fakeTransfer({
        'text/html': '<img src="https://evil.test/pixel">',
        'text/plain': 'dropped',
      }),
    );
    expect(ev.defaultPrevented).toBe(true);
    expect(editor.getNodes()).toEqual([text('dropped')]);
    expect(editable.querySelector('img')).toBeNull();
  });

  it('dragging content out of the editor is disabled', () => {
    const { editable } = createEditor();
    const ev = fire(editable, 'dragstart', fakeTransfer());
    expect(ev.defaultPrevented).toBe(true);
  });

  it('removes its listeners on destroy', () => {
    const { editor, editable } = createEditor();
    editor.destroy();
    const ev = fire(editable, 'paste', fakeTransfer({ 'text/plain': 'x' }));
    expect(ev.defaultPrevented).toBe(false);
  });
});
