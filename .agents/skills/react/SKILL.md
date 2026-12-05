---
name: react
description: Build or change Evidentia React UI, StyleX styles, route segments, dialogs and accessible interactions.
---

# Evidentia React UI

## Components and styles

- Read `DESIGN.md` and the affected component/callers. Reuse project wrappers whose behavior matters; otherwise prefer `@lobehub/ui/base-ui` primitives, then `@lobehub/ui` root exports. Do not rebuild an available component.
- New SPA styles use `stylex.create` and the installed `@lobehub/ui/stylex/cssVar.stylex` / media tokens. Use `stylex.props` for DOM or the existing `sx` utility when combining classes. Inspect nearby migrated files for the exact API.
- Do not add Emotion helpers (`createStyles`, `createStaticStyles`, `css`, `keyframes`) or new plain CSS imports. Preserve unmigrated styles unless the task migrates the whole file. Migration allowlists under `scripts/stylexMigration` only shrink.
- Keep runtime values in CSS variables/inline style where needed. Use props for library slots and existing CSS-module/structural fallbacks where StyleX cannot express a selector; preserve selector behavior when migrating.
- Layout uses existing `Flexbox`, `Center` and surface components. Use semantic tokens in both themes. Do not assume unsupported component props; inspect installed types.

## State and interaction

Keep transient state with its smallest owner. Split only for state, reuse, render-update or mountable-capability boundaries. Do not add `memo`, `useMemo` or `useCallback` without an identified boundary or measured need. Server data belongs in the existing service/store path, not component effects.

Use base-ui `createModal` / `confirmModal` with the existing `ModalHost`; inspect neighboring content components for context and lifecycle handling. Close a popover before a navigation or modal handoff. Async actions show pending state, prevent duplicate submission where needed, and surface recoverable errors.

Use semantic controls, accessible names, keyboard/focus behavior and touch-friendly targets. Essential actions must remain available without hover. Use existing locale namespaces for visible strings.

## Routes

`src/routes` contains thin page/layout segments composing `src/features`; no nested `features` folders. Register wide-screen Web content in `src/spa/router/desktopRouter.shared.tsx` or its existing subtree modules. Keep `desktopRouter.config.tsx` thin. These filenames do not imply an Electron build.

Preserve route metadata, lazy loaders, `preloadId`, skeleton/loading behavior, redirects and affected mobile parity tests. Reuse mobile subtrees rather than copying them. Do not enable excluded preset routes or add an unused platform variant as part of a Web fix.

Verify visible changes through `acceptance`; use `testing` for logic and existing component-test coverage.
