# Command menu

Open the command menu with **⌘K** on macOS or **Ctrl+K** on Windows and Linux. Search local content, run actions for the current view, or send a message to an agent.

## How it works

1. The menu reads the current route and keeps the query, active page, and selected agent in context.
2. A non-empty query goes to the search API after a short debounce. The default result list groups local results. Use the typed search entries for dedicated marketplace searches.
3. Selecting a result opens it in the active workspace. Enter can also send the current query to the selected agent.
4. Escape backs out of the current menu state or closes the overlay. The arrow keys move through available entries.

## Where to change it

| Area                                          | File                                                                          |
| --------------------------------------------- | ----------------------------------------------------------------------------- |
| Overlay, keyboard input, selection, and focus | [index.tsx](index.tsx)                                                        |
| Route context and menu state                  | [CommandMenuContext.tsx](CommandMenuContext.tsx)                              |
| Search API, navigation, and shared actions    | [useCommandMenu.ts](useCommandMenu.ts)                                        |
| Global and context-specific actions           | [MainMenu.tsx](MainMenu.tsx) · [ContextCommands.tsx](ContextCommands.tsx)     |
| Search groups and result rendering            | [SearchResults.tsx](SearchResults.tsx)                                        |
| Sending a query to an agent or group          | [AskAIMenu.tsx](AskAIMenu.tsx) · [AskAgentCommands.tsx](AskAgentCommands.tsx) |
| Search analytics                              | [analytics.ts](analytics.ts)                                                  |

When changing this flow, check keyboard navigation, search loading and failure states, and scope on the affected route. [Context tests](CommandMenuContext.test.tsx) · [Analytics tests](analytics.test.ts)
