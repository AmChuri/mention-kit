# AGENTS.md

Guidance for AI coding agents working on this repository. For using the
library (not changing it), read [`llms-full.txt`](./llms-full.txt).

## What this is

`@cursortag/mention-kit`: a headless, zero-dependency TypeScript @mention editor
built on a plain `contentEditable` div, with React and Vue 3 bindings. Published
to npm as ESM + CJS with type declarations. Versions are 0.x (minor bump for
features or behavior changes, patch for fixes).

## Layout

| Path                        | Role                                                                    |
| --------------------------- | ----------------------------------------------------------------------- |
| `src/mention-editor.ts`     | Core: types, editor factory, serialization, rendering, color/URL guards |
| `src/hovercard.ts`          | `attachHovercards` for rendered messages                                |
| `src/theme.ts`              | `MentionTheme`, `resolveThemeVars`, `applyTheme` (`--mk-*` vars)        |
| `src/react.tsx`             | `MentionInput`, `useMentionEditor`, `RenderedMessage`                   |
| `src/vue.ts`                | `MentionInput`, `useMentionEditor`                                      |
| `src/_build-opts.ts`        | Builds editor options for the bindings without `undefined` values       |
| `src/index.ts`              | Root entry: public exports only                                         |
| `src/__tests__/`            | Vitest suites (happy-dom)                                               |
| `examples/`                 | Copy-paste usage examples (not built, not tested)                       |
| `demo/`                     | Vite app deployed to GitHub Pages; aliases the package to `../src`      |
| `demo/public/blog/`         | Static blog pages served with the demo                                  |
| `llms.txt`, `llms-full.txt` | LLM-facing docs; shipped in the npm package and on the demo site        |

## Commands

```bash
yarn install
yarn typecheck      # tsc --noEmit
yarn test           # vitest run
yarn build          # tsup → dist/
yarn format:check   # prettier --check .  (the CI formatting gate)
yarn format         # prettier --write .
```

`yarn lint` does not work: it calls eslint, which is not installed. Use
`yarn format:check` as the lint gate. Git hooks: pre-commit runs lint-staged
(prettier); pre-push runs `yarn typecheck && yarn test`.

Before you finish a change, run `yarn typecheck`, `yarn test`, `yarn build`,
and `yarn format:check`.

## Conventions

- Zero runtime dependencies. Never import React or Vue from the core files;
  they are optional peer dependencies used only in `react.tsx` / `vue.ts`.
- `tsconfig` sets `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess`.
  Do not pass `undefined` to optional option fields; copy defined values only,
  as `_build-opts.ts` does. A new editor option must be added there and to the
  Vue component props if the component should accept it.
- Security:
  - Never assign untrusted strings to `innerHTML`, `outerHTML`, or
    `insertAdjacentHTML`. Build DOM with `createElement` + `textContent`.
    `innerHTML = ''` (clearing) is the only allowed use.
  - In HTML strings (`renderCommentMessageToHTML`), escape every interpolated
    value, including colors and ids.
  - Route every color that reaches CSS through the color validator in
    `mention-editor.ts`, and every image URL through the avatar URL guard.
    Link hrefs must pass the `http(s):` / `mailto:` / `tel:` check in
    `hovercard.ts`.
  - Keep regexes linear: no nested or overlapping quantifiers on user input,
    and cap input length before matching.
  - Paste and drop must stay plain-text; mentions from the clipboard resolve
    only against items the editor already knows.
- The editor rebuilds the DOM from the node model on every input
  (`domToNodes` → `nodesToDom`). Chips are `span.mk-chip[data-mention-id]`
  with `contentEditable=false`.
- Styling is inline `cssText` with `var(--mk-*, fallback)`; the library ships
  no CSS file. Keep it headless.
- Tests run in happy-dom. Add tests for new behavior in `src/__tests__/`;
  coverage thresholds apply to `src/mention-editor.ts`.
- Code style: Prettier config in `.prettierrc`; minimal comments; no emoji in
  code.

## Release

1. Bump `version` in `package.json` and add a `CHANGELOG.md` entry.
2. Update `llms-full.txt` / `llms.txt` and the README if the public API or
   behavior changed.
3. Merge to `main`, then publish a GitHub release whose tag is `v<version>`.
   That runs `.github/workflows/publish.yml`: it checks the tag matches
   `package.json`, runs typecheck, tests, and build, and publishes with npm
   trusted publishing (OIDC, no token) and provenance. A pre-release publishes
   under the `next` dist-tag. A version already on npm is skipped.
4. Pushing to `main` redeploys the demo and blog via `.github/workflows/pages.yml`.

Do not publish to npm or push tags unless the maintainer asks.
