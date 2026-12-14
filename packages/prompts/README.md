# @lobechat/prompts

Shared prompt builders and chains for translation, titles, emoji suggestions, and other agent tasks.

- Use the package exports for the builders, tool-result formatting, and prompt helpers. [Package exports](package.json)
- Keep task instructions and response format close to the chain that uses them. [Chain sources](src/chains)
- Run the package tests from this directory with `bun run test --run`. Related tests can also run through the root `bun run check --test <path>`.

Prompt quality evaluations that were part of the upstream cloud setup require that separate environment.
