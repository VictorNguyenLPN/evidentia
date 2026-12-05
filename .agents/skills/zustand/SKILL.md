---
name: zustand
description: Change Evidentia Zustand stores, action classes, selectors, replica views and optimistic state.
---

# Evidentia Zustand state

Inspect the owning store and its callers before changing its public API. Keep shared store types in `@lobechat/types`; avoid importing database types into client state.

## Current layout

- `initialState.ts`: state values and defaults.
- `store.ts`: state-only store; no action methods in its state.
- `privateAction.ts`: private replica slices, linked entities and shared write helpers when needed.
- `action.ts`: public action class and exported action singleton.
- `selectors.ts`: domain selectors; components subscribe narrowly.
- `projection.ts`: replica resource definitions when the domain has server data.

Reuse existing constructors/helpers rather than generating unused files. Components read through `useXStore(selector)` and invoke `xActions.method()` directly. Public actions call each other through `this`; do not add `internal_*` methods to state for new code. Preserve an existing legacy slice organization in a focused fix unless migrating it is part of the task.

Key list/detail views by identity, including parent/scope where required. Do not replace an ID-keyed cache with one global current-detail object. Keep list row types lightweight. Label writes with the existing action namespace and register resets with the existing user-data reset registry.

Replica data uses `createReplicaSlice`, `createReplicaState` and the existing view lens. Its slice owns persistence, optimistic rollback and bookkeeping. Link list/detail replicas for the same entity when required; do not seed or replace views through ad hoc service callbacks. Read sync flags from the slice and data through selectors. See `data-fetching-architecture` for request and refresh behavior.

Test actions by invoking the public action API and asserting observable store state, including rejected writes, ID switches and scope/reset behavior when affected. Do not subscribe a component to an entire store or duplicate the same selector logic across call sites.
