---
name: design-taste-frontend
description: Apply layout and interaction principles from Taste Skill to Evidentia workspaces, chat, and artifact panels.
license: MIT
---

# Taste Skill for Evidentia

Follow the repository's [Override Rules](../../../AGENTS.md#override-rules) and [UI principles](../../../DESIGN.md). This project adapts the design guidance from [Taste Skill 2.6](https://github.com/Leonxlnx/taste-skill/blob/bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb/skills/taste-skill/SKILL.md) and its [workspace guide](https://github.com/Leonxlnx/taste-skill/blob/bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb/skills/taste-skill/subskills/workspace/SKILL.md).

- Organize the workspace around the current conversation or artifact. Put frequent controls beside the content they affect and make the active selection clear.
- Use spacing, typography, and existing surface tokens to establish hierarchy. Give each pane one clear primary action and remove decorative labels and metrics that compete with it.
- Keep the selected item and its actions identifiable on narrow screens, including when the keyboard is open. Preserve keyboard navigation and restore focus when closing a panel.
- Use motion to clarify a change in state or the relationship between panels. Keep the final state understandable with reduced motion.
- Use Evidentia's existing acceptance workflow to check the primary action, narrow layouts, keyboard focus, and affected empty or error states.
