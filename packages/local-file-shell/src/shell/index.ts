export type {
  ShellBackend,
  ShellBackendCapabilities,
  ShellHandle,
  ShellLaunchCommand,
  ShellOutputChunk,
  ShellOutputFile,
  ShellOutputFiles,
  ShellSpawnOptions,
} from './backend';
export { ChildProcessBackend } from './childProcessBackend';
export { decodeClixml } from './clixml';
export { executeDeviceOperation } from './deviceOperation';
export type { ShellProcess } from './processManager';
export { ShellProcessManager } from './processManager';
export type { RunCommandOptions } from './runner';
export { runCommand } from './runner';
export {
  buildOutputPreview,
  detectWindowsShell,
  findGitBash,
  getShellConfig,
  getShellInfo,
  getWindowsShellPreference,
  INLINE_OUTPUT_MAX_BYTES,
  normalizeEnvVarRefs,
  resetShellDetectionCache,
  setWindowsShellPreference,
  type ShellInfo,
  type WindowsShellPreference,
  type WindowsShellType,
} from './utils';
