---
name: data-fetching-architecture
description: Change Evidentia client API calls, replica-backed reads, cache invalidation and async UI states.
---

# Evidentia client data

The path is component → store action/sync hook → client service → backend. Services under `src/services` own API calls; components and stores do not call the tRPC client directly.

## Reads

New server-backed UI data uses the existing `@/libs/replica` layer. Define resources in the store's `projection.ts` with `defineReplica` / `definePagedReplica`, bind slices in the private action class, and expose a `useFetchXxx` hook through public actions. Read values through selectors. Consult the installed types and a neighboring resource before adding wiring.

Include every response-changing parameter: user/workspace scope, parent/entity ID, filters, sorting and pagination. Disable reads when required IDs are absent; this is not evidence of a missing record. Clear or isolate cached data when scope changes.

Replica `useSync` returns flags and refresh methods, not data. The store owns the view. Preserve existing SWR paths only when editing legacy hooks; do not add keys to the frozen `src/libs/swr/keys.ts` list. Do not fetch in `useEffect` or duplicate server data in component `useState`.

## Writes and refresh

Use the service, then invalidate/refresh the affected views with the same parameters used to read them. Await refresh if subsequent UI depends on it. Replica optimistic writes use slice/entity optimistic helpers so failures roll back; do not mutate a replica view through a plain store `set`.

Use per-ID pending state for row operations. Clear pending state in `finally` and let failures reach the user-facing error path. On legacy optimistic updates, restore or revalidate after rejection; avoid deleting a legacy row before server success when no rollback exists.

## UI outcomes

Distinguish no successful result (`undefined`), settled empty data (`[]`), initial failure and background refresh failure. Use `AsyncBoundary` / `AsyncError` where appropriate. Show initial errors before empty/not-found states, preserve settled content on refresh failure, and provide a retry with pending feedback. Infinite-scroll failure needs an explicit retry rather than an automatic retry loop.

For stale data, compare read/refresh parameters and scope first. For first-paint flicker, inspect existing persistence/prehydration loaders before adding a second cache. Verify failure → retry, empty results and switching IDs for the changed path.
