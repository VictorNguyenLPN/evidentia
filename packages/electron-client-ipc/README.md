# @lobechat/electron-client-ipc

Shared Electron IPC types and renderer helpers. This is a private workspace package.

| API                   | When to use it                                                        |
| --------------------- | --------------------------------------------------------------------- |
| `getElectronIpc()`    | Access an optional renderer bridge and handle `null` when unavailable |
| `ensureElectronIpc()` | Require the renderer bridge                                           |
| `useWatchBroadcast`   | Subscribe to bridge events with cleanup                               |

Keep method names and serialized payloads compatible with existing clients. [Package entry point](src/index.ts)
