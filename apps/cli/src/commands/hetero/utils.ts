import {
  HETEROGENEOUS_AGENT_CONFIGS,
  LOCAL_HETEROGENEOUS_AGENT_TYPES,
  type LocalHeterogeneousAgentType,
} from '@lobechat/heterogeneous-agents';
import {
  createPiRpcAgentHandle,
  type PiRpcStartupControl,
  preparePiRpcInput,
} from '@lobechat/heterogeneous-agents/rpc';
import {
  classifyHeteroProcessFailure,
  createCodexAgentHandle,
  spawnAgent,
} from '@lobechat/heterogeneous-agents/spawn';

import { cliVersion } from '../../pkg';
import type { HeteroCliArgumentOptions } from './buildExtraArgs';

export const DSH_AGENT_TYPE = 'deepseek-harness';

export const SUPPORTED_AGENT_TYPES = new Set<string>([
  ...LOCAL_HETEROGENEOUS_AGENT_TYPES,
  DSH_AGENT_TYPE,
]);

export const SUPPORTED_AGENT_TITLES = [
  ...HETEROGENEOUS_AGENT_CONFIGS.map(({ title }) => title),
  'DeepSeek Harness',
].join(' / ');

export const SUPPORTED_AGENT_COMMANDS = HETEROGENEOUS_AGENT_CONFIGS.map(
  ({ defaultCommand }) => `\`${defaultCommand}\``,
).join(', ');

/**
 * Extra env for the spawned agent process.
 *
 * In server-ingest mode the run's operation and conversation arrive as CLI
 * arguments, not env, so the agent's own shell could not name them. Commands it
 * runs on behalf of this conversation — `lh goal create --conversation` for
 * `/goal`, evidence ingests — read `LOBEHUB_OPERATION_ID` / `LOBEHUB_TOPIC_ID`,
 * so they are echoed into the child. A standalone run has no server identity
 * and passes none.
 */
export const buildAgentProcessEnv = ({
  operationId,
  pathEnv,
  topicId,
}: {
  operationId?: string;
  pathEnv?: string;
  topicId?: string;
}): Record<string, string> | undefined => {
  const env: Record<string, string> = {
    ...(pathEnv ? { PATH: pathEnv } : {}),
    ...(operationId ? { LOBEHUB_OPERATION_ID: operationId } : {}),
    ...(topicId ? { LOBEHUB_TOPIC_ID: topicId } : {}),
  };
  return Object.keys(env).length > 0 ? env : undefined;
};

export interface ExecOptions extends HeteroCliArgumentOptions {
  /** Explicit device protocol capability; unsupported native options fail closed. */
  codexAppServer?: boolean;
  command?: string;
  cwd?: string;
  image?: string[];
  inputJson?: string;
  operationId?: string;
  prompt?: string;
  /**
   * When set, persist the agent process's RAW stdout/stderr (pre-adapter
   * stream-json) under `<rawDump>/<timestamp>-<operationId>/` for debugging.
   * Independent of `--render` and the server ingest path.
   */
  rawDump?: string;
  /**
   * Output rendering mode.
   *   jsonl — emit each `AgentStreamEvent` as a JSONL line on stdout (default
   *            when no --topic is set, or when explicitly requested).
   *   none  — suppress JSONL stdout; only server-ingest mode is active.
   *           Default when --topic is set and running non-interactively.
   */
  render?: 'jsonl' | 'none';
  resume?: string;
  /**
   * Server topic id.  When set, enables server-ingest mode: events are
   * batch-POSTed to `aiAgent.heteroIngest` in addition to (or instead of)
   * being written to stdout.  Requires `--operation-id` to be a valid
   * server-allocated operation id.
   */
  topic?: string;
}

export const collectImage = (value: string, previous: string[] = []): string[] => [
  ...previous,
  value,
];
export const collectAgentArg = (value: string, previous: string[] = []): string[] => [
  ...previous,
  value,
];

/**
 * Runtime factories for `lh hetero exec`. Pi uses RPC; other agents fall
 * through to the generic one-shot `spawnAgent`.
 */
const spawnRuntimeRegistry: Partial<
  Record<
    LocalHeterogeneousAgentType,
    (
      spawnOpts: Parameters<typeof spawnAgent>[0],
      lifecycle?: {
        onRawStdout?: (chunk: Buffer) => void;
        onStartupControl?: (control: PiRpcStartupControl) => void;
      },
    ) => Promise<Awaited<ReturnType<typeof spawnAgent>>>
  >
> = {
  pi: async (spawnOpts, lifecycle) =>
    createPiRpcAgentHandle({
      ...(await preparePiRpcInput(spawnOpts.prompt, {
        args: spawnOpts.extraArgs ?? [],
        lobeHubContext: !!spawnOpts.env?.LOBEHUB_TOPIC_ID,
      })),
      commandPath: spawnOpts.command!,
      cwd: spawnOpts.cwd ?? process.cwd(),
      detached: spawnOpts.detached,
      env: { ...process.env, ...spawnOpts.env },
      onRawStdout: lifecycle?.onRawStdout,
      onStartupControl: lifecycle?.onStartupControl,
      operationId: spawnOpts.operationId,
      resumeSessionId: spawnOpts.resumeSessionId,
      uploadImage: spawnOpts.uploadImage,
    }),
};

/**
 * Spawn native Codex, a registered runtime factory, or the generic one-shot spawn.
 * `onRawStdout` (raw-dump tee) reaches all; RPC runtimes install it pre-handshake.
 */
export const spawnAgentOrRuntime = (
  spawnOpts: Parameters<typeof spawnAgent>[0],
  onRawStdout?: (chunk: Buffer) => void,
  onStartupControl?: (control: PiRpcStartupControl) => void,
  nativeCodex?: false | { onProcessGroupChange: (pgid: number, running: boolean) => void },
): Promise<Awaited<ReturnType<typeof spawnAgent>>> => {
  if (nativeCodex)
    return createCodexAgentHandle({
      args: spawnOpts.extraArgs ?? [],
      askUserBridge: spawnOpts.askUserBridge,
      clientVersion: cliVersion,
      collaborationMode: spawnOpts.collaborationMode,
      commandPath: spawnOpts.command!,
      cwd: spawnOpts.cwd ?? process.cwd(),
      env: { ...process.env, ...spawnOpts.env },
      onProcessGroupChange: nativeCodex.onProcessGroupChange,
      onRawStdout,
      onStartupControl,
      operationId: spawnOpts.operationId,
      prompt: spawnOpts.prompt,
      resumeSessionId: spawnOpts.resumeSessionId,
    });
  const runtimeFactory = spawnRuntimeRegistry[spawnOpts.agentType as LocalHeterogeneousAgentType];
  if (runtimeFactory) return runtimeFactory(spawnOpts, { onRawStdout, onStartupControl });
  return spawnAgent({ ...spawnOpts, onRawStdout });
};

/**
 * Build the `finish` error payload. Process-level failures the agent CLI
 * never got to report in-stream (spawn ENOENT because the CLI isn't
 * installed, an auth failure printed straight to stderr) are classified into
 * the structured status-guide shape and attached as `body`, so the client
 * renders the dedicated install/sign-in guide instead of the generic error
 * card. Unclassifiable failures keep the flat `{ message, type }` everything
 * downstream already handles.
 */
export const buildFinishErrorPayload = (
  agentType: LocalHeterogeneousAgentType,
  command: string | undefined,
  message: string,
  type: string,
  errnoCode?: string,
): { body?: Record<string, unknown>; message: string; type: string } => {
  const classified = classifyHeteroProcessFailure({
    agentType,
    command,
    detail: message,
    errnoCode,
  });
  if (!classified) return { message, type };
  return { body: { ...classified }, message: classified.message, type: 'AgentRuntimeError' };
};
