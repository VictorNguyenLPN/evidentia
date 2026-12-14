# Evidentia UI

Make the next action easy to find. Reuse the layout, component sizes, and typography of nearby screens.

## Components and theme

- Prefer project components, then `@lobehub/ui/base-ui`, then the root `@lobehub/ui` exports. Check which components already exist.
- Use StyleX, the existing media tokens, and semantic tokens from `@lobehub/ui/stylex/cssVar.stylex` for new SPA styles.
- Use `colorText`, `colorTextSecondary`, and `colorTextTertiary` for hierarchy. Use `colorBgLayout`, `colorBgContainer`, and `colorBgElevated` for surfaces. Reserve status colors for actual status.

## Interaction and feedback

- Give each view one clear primary action. Edit directly in the existing view when possible.
- Show distinct loading, empty, error, and ready states. Preserve useful data during a refresh failure and offer a retry where recovery is possible.
- Use short labels. Error copy should say what happened and how to recover.
- Support keyboard navigation, visible focus, accessible names, sufficient contrast, and essential actions on touch.

## Verify in the app

Check the affected Web view at narrow widths and in both themes. Use prototypes for requested work or substantial interaction decisions. [Dark-theme checks](DESIGN.dark.md) · [React implementation guide](.agents/skills/react/SKILL.md)
