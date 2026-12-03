import { randomUUID } from 'node:crypto';

import { trackAgentCredentialRun } from '@lobechat/device-control/agent-credentials';
import {
  isLocalHeterogeneousType,
  usesHeterogeneousSessionInitialModel,
} from '@lobechat/heterogeneous-agents';
import { HETERO_EXEC_INHERIT_PROCESS_GROUP_ENV } from '@lobechat/heterogeneous-agents/protocol';
import { resolveHeteroSpawnCommand } from '@lobechat/heterogeneous-agents/resolveCliCommand';
import {
  createFileStoreImageUploader,
  type UploadHeterogeneousImage,
} from '@lobechat/heterogeneous-agents/spawn';

import { getTrpcClient } from '../../api/client';
import { CoalescingBatchIngester } from '../../utils/CoalescingBatchIngester';
import { HeteroTraceRecorder } from '../../utils/HeteroTraceRecorder';
import { log } from '../../utils/logger';
import { createOperationHeartbeat } from '../../utils/OperationHeartbeat';
import { createOperationTokenRenewal } from '../../utils/OperationTokenRenewal';
import { createLocalTraceStore } from '../../utils/traceStore';
import { TrpcIngestSink } from '../../utils/TrpcIngestSink';
import { setupAskUserBridge } from './askUserMcp';
import { buildExtraArgs } from './buildExtraArgs';
import { dispatchedModeSpawnOptions } from './dispatchedModes';
import { execDshAgent } from './dsh';
import { type ResolvedPrompt, resolvePrompt } from './prompt';
import { RawStreamDump } from './rawStreamDump';
import { runOneAgentAttempt } from './runAgentAttempt';
import {
  buildAgentProcessEnv,
  buildFinishErrorPayload,
  DSH_AGENT_TYPE,
  type ExecOptions,
  SUPPORTED_AGENT_TYPES,
} from './utils';

export const execHetero = async (options: ExecOptions): Promise<void> => {
  if (!SUPPORTED_AGENT_TYPES.has(options.type)) {
    log.error(
      `Unsupported --type "${options.type}". Supported: ${[...SUPPORTED_AGENT_TYPES].join(', ')}`,
    );
    process.exit(2);
  }

  if (options.codexAppServer && options.type !== 'codex') {
    throw new Error('Native Codex options require --type codex');
  }
  let resolved: ResolvedPrompt;
  try {
    resolved = await resolvePrompt(options);
  } catch (err) {
    log.error(err instanceof Error ? err.message : String(err));
    process.exit(2);
  }

  if (!resolved.describe()) {
    log.error(
      'Empty prompt. Pass --prompt <text>, --image <path>, --input-json <file|->, or pipe content via stdin.',
    );
    process.exit(2);
  }

  const serverIngest = !!options.topic;
  if (serverIngest && !options.operationId) {
    log.error('--operation-id is required when --topic is set (server-ingest mode).');
    process.exit(2);
  }

  const operationId = options.operationId || randomUUID();

  let rawDump: RawStreamDump | undefined;
  if (options.rawDump) {
    rawDump = await RawStreamDump.create(options.rawDump, operationId, {
      agentType: options.type,
      cwd: options.cwd || process.cwd(),
      resume: options.resume ?? null,
      topicId: options.topic ?? null,
    });
  }

  const traceRecorder = new HeteroTraceRecorder({
    agentType: options.type,
    operationId,
    onError: (message) => log.warn(`Trace: ${message}`),
    store: createLocalTraceStore(),
    topicId: options.topic,
  });

  const emitJsonl = options.render === 'jsonl' || (options.render === undefined && !serverIngest);

  const agentType = options.type;
  let sink: TrpcIngestSink | undefined;
  let serverIngester: CoalescingBatchIngester | undefined;
  let abortForIngestLoss: ((error: Error) => void) | undefined;
  let credentialStopReason: string | undefined;
  let abortForCredentialStop: (() => void) | undefined;
  let uploadImage: UploadHeterogeneousImage | undefined;
  if (serverIngest) {
    const client = await getTrpcClient();
    sink = new TrpcIngestSink(
      client,
      agentType,
      operationId,
      options.topic!,
      process.env.LOBEHUB_ASSISTANT_MESSAGE_ID,
    );
    serverIngester = new CoalescingBatchIngester(sink, undefined, (error) => {
      abortForIngestLoss?.(error);
    });

    uploadImage = createFileStoreImageUploader(async () => {
      const lambda = await getTrpcClient();
      return {
        abortS3Upload: (input) => lambda.upload.abortS3Upload.mutate(input),
        checkFileHash: (input) => lambda.file.checkFileHash.mutate(input),
        createFile: (input) => lambda.file.createFile.mutate(input),
        createS3PreSignedUrl: (input) => lambda.upload.createS3PreSignedUrl.mutate(input),
      };
    });
  }

  const operationHeartbeat =
    serverIngester && operationId
      ? createOperationHeartbeat({
          operationId,
          push: (event) => serverIngester.push(event),
        })
      : undefined;

  const operationTokenRenewal =
    serverIngester && operationId
      ? createOperationTokenRenewal({
          operationId,
          renew: async (id) =>
            (await getTrpcClient()).aiAgent.refreshHeteroOperationToken.mutate({ operationId: id }),
        })
      : undefined;

  if (agentType === DSH_AGENT_TYPE) {
    return execDshAgent({
      emitJsonl,
      operationHeartbeat,
      operationId,
      operationTokenRenewal,
      options,
      resolved,
      serverIngest,
      serverIngester,
      setAbortForIngestLoss: (handler) => {
        abortForIngestLoss = handler;
      },
      sink,
      traceRecorder,
    });
  }

  if (!isLocalHeterogeneousType(agentType)) {
    throw new TypeError(`Unsupported CLI-backed heterogeneous agent type: ${agentType}`);
  }

  const askBridgeHandle = await setupAskUserBridge({
    agentType,
    codexAppServer: options.codexAppServer,
    operationId,
    serverIngest,
    serverIngester,
  });

  const buildFinishError = (message: string, type: string, errnoCode?: string) =>
    buildFinishErrorPayload(agentType, options.command, message, type, errnoCode);

  const interceptResume = !!options.resume;
  const extraArgs = [
    ...(buildExtraArgs(options) ?? []),
    ...(askBridgeHandle.askMcpConfigPath ? ['--mcp-config', askBridgeHandle.askMcpConfigPath] : []),
  ];
  const resolvedCommand = await resolveHeteroSpawnCommand(agentType, options.command);
  const commandEnv = buildAgentProcessEnv({
    operationId: serverIngest ? operationId : undefined,
    pathEnv: resolvedCommand.pathEnv,
    topicId: options.topic,
  });
  const spawnOptions = {
    agentType: options.type,
    askUserBridge: askBridgeHandle.askBridge,
    command: resolvedCommand.command,
    commandVersion: resolvedCommand.version,
    cwd: options.cwd || process.cwd(),
    detached: process.env[HETERO_EXEC_INHERIT_PROCESS_GROUP_ENV] !== '1',
    env: commandEnv,
    extraArgs,
    includePartialMessages: options.type === 'claude-code',
    initialModel: usesHeterogeneousSessionInitialModel(options.type) ? options.model : undefined,
    liveInput: options.type === 'claude-code',
    operationId,
    ...dispatchedModeSpawnOptions(options.type, resolved),
    uploadImage,
  };

  const credentialRun = trackAgentCredentialRun({
    env: process.env,
    onStop: (reason) => {
      credentialStopReason ??= reason;
      log.error('Installed credential replaced, stopping the agent:', reason);
      abortForCredentialStop?.();
    },
  });
  const admissionError = await credentialRun.admitted.then(
    () => undefined,
    (error: Error) => buildFinishError(error.message, 'AgentRuntimeError'),
  );
  if (admissionError) {
    log.error('Failed to start agent:', admissionError.message);
    await traceRecorder.finalize({ error: admissionError, result: 'error' });
    await sink?.finish({ error: admissionError, result: 'error' }).catch(() => {});
    process.exit(1);
  }

  const attemptControl = {
    agentType,
    askBridge: askBridgeHandle.askBridge,
    emitJsonl,
    getCredentialStopReason: () => credentialStopReason,
    operationHeartbeat,
    operationId,
    options,
    rawDump,
    serverIngester,
    setAbortForCredentialStop: (handler: (() => void) | undefined) => {
      abortForCredentialStop = handler;
    },
    setAbortForIngestLoss: (handler: ((error: Error) => void) | undefined) => {
      abortForIngestLoss = handler;
    },
    setProcessGroup: credentialRun.setProcessGroup,
    sink,
    traceRecorder,
  };

  const first = await runOneAgentAttempt(
    attemptControl,
    { ...spawnOptions, prompt: resolved.prompt, resumeSessionId: options.resume },
    interceptResume,
    'attempt-1',
  );

  let result = first;
  if (!first.cancelled && !first.ingestError && !credentialStopReason && first.resumeNotFound) {
    log.info('Resume failed (session not found or context overflow) — retrying without --resume');
    result = await runOneAgentAttempt(
      attemptControl,
      { ...spawnOptions, prompt: resolved.resumeFallbackPrompt ?? resolved.prompt },
      false,
      'attempt-2-noresume',
    );
  }

  await credentialRun.releaseAfterProcessGroups();

  const { code, signal, sessionId } = result;
  let ingestErrorMessage: string | undefined;

  if (serverIngester && sink) {
    operationHeartbeat?.stop();
    try {
      await serverIngester.drain();
    } catch (err) {
      ingestErrorMessage = err instanceof Error ? err.message : String(err);
      log.error('Failed to flush events to server:', ingestErrorMessage);
      result = { ...result, ingestError: true };
    }
  }

  const exitedClean =
    !result.cancelled &&
    !result.ingestError &&
    !credentialStopReason &&
    !result.sawTerminalError &&
    (code === 0 || signal === 'SIGTERM');

  const stderrTail = result.stderrContent.trim();
  const errorDetail =
    credentialStopReason || result.terminalErrorMessage || ingestErrorMessage || stderrTail;
  const finishError =
    result.cancelled || exitedClean
      ? undefined
      : result.terminalErrorData && !credentialStopReason
        ? {
            body: { ...result.terminalErrorData },
            message: String(result.terminalErrorData.message ?? errorDetail ?? ''),
            type: 'AgentRuntimeError',
          }
        : errorDetail
          ? buildFinishError(errorDetail.slice(-1024), 'AgentRuntimeError')
          : undefined;

  const runResult = result.cancelled ? 'cancelled' : exitedClean ? 'success' : 'error';

  await traceRecorder.finalize({ error: finishError, result: runResult });
  let finishDeliveryFailed = false;

  if (serverIngester && sink) {
    try {
      await sink.finish({
        error: finishError,
        resumeSessionInvalidated: first.resumeNotFound || undefined,
        result: runResult,
        sessionId,
      });
    } catch (err) {
      finishDeliveryFailed = true;
      log.error('Failed to send heteroFinish:', err instanceof Error ? err.message : String(err));
    }
  }
  operationTokenRenewal?.stop();

  await askBridgeHandle.cleanup();

  if (code !== null) {
    const hasRunError =
      finishDeliveryFailed ||
      result.ingestError ||
      !!credentialStopReason ||
      (!result.cancelled && result.sawTerminalError);
    process.exit(hasRunError ? 1 : code);
  }
  if (signal === 'SIGINT') process.exit(130);
  if (signal === 'SIGTERM') process.exit(143);
  if (signal === 'SIGKILL') process.exit(137);
  process.exit(1);
};
