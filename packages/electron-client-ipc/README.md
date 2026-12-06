# @lobechat/electron-client-ipc

Shared IPC protocol types, client accessors and broadcast hooks used by Evidentia
runtime modules. The package exports its main API from `src/index.ts` and protocol
types from `src/types`.

`getElectronIpc()` reads an available renderer bridge and returns `null` when no
bridge is present. `ensureElectronIpc()` requires a bridge and throws when it is
unavailable. `useWatchBroadcast` subscribes to bridge events with cleanup.

Keep method names and serialized payloads compatible with existing clients.
The package is private and consumed through workspace dependencies.
