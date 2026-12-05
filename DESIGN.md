# Evidentia UI

Build a clear, consistent workspace with the existing component library. Small improvements should solve the user's task without a separate design pipeline.

- Use existing project components first, then `@lobehub/ui/base-ui`, then root `@lobehub/ui` components where no base-ui counterpart exists. Inspect current exports before adding UI.
- New SPA styles use StyleX with `@lobehub/ui/stylex/cssVar.stylex` and the existing media tokens. Use semantic colors, spacing, radius and type tokens; do not copy a static palette into components.
- Use `colorText`, `colorTextSecondary` and `colorTextTertiary` for hierarchy; `colorBgLayout`, `colorBgContainer` and `colorBgElevated` for surfaces. Reserve success/warning/error colors for actual status. Theme values come from the runtime provider.
- Reuse layout, typography and button sizing from adjacent screens. Keep one clear primary action, concise labels and visible pending/error feedback.
- Keep loading, empty, failed and settled states distinct. Preserve useful data during background refresh failures and offer a retry where the user can recover.
- Support keyboard navigation, visible focus, meaningful accessible names and adequate contrast. Essential actions must not depend on hover. Verify narrow layouts for the affected Web surface.
- Use plain, task-oriented copy: name what happened and how to recover. Avoid implementation details in user-facing flows.
- Prefer direct editing in the existing screen. Create a prototype only when requested or needed to settle a substantial interaction decision.
- Inspect affected light/dark states on the actual app for visual changes. Do not infer visual correctness from a build or stylesheet assertions.

Read `.agents/skills/react/SKILL.md` for implementation details. The companion [dark-theme note](DESIGN.dark.md) uses the same rules and token names.
