# Evidentia store-action tests

Use the owning store's public action singleton and assert state through `useXStore.getState()`. Reset shared state and restore spies between tests.

Mock the service boundary when testing state transitions; use real infrastructure only in integration tests. Cover the observable result, relevant pending flags, failed writes and rollback. Check that switching entity/user/workspace scope does not expose stale data when those boundaries change.

Replica-owned views must be changed through the slice/entity API, including test seeding where possible. Await the action and required refresh before asserting. Follow the current neighboring tests and owning Vitest configuration rather than copying an obsolete store layout.
