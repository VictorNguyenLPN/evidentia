import { once } from 'node:events';

import type { LocalHeterogeneousAgentType } from '@lobechat/heterogeneous-agents';
import type { AskUserBridge } from '@lobechat/heterogeneous-agents/askUser';
import { HETERO_EXEC_INHERIT_PROCESS_GROUP_ENV } from '@lobechat/heterogeneous-agents/protocol';
import type { PiRpcStartupControl } from '@lobechat/heterogeneous-agents/rpc';
import {
  isHeteroStatusGuideErrorData,
  type spawnAgent,
} from '@lobechat/heterogeneous-agents/spawn';

import { getTrpcClient } from '../../api/client';
import type { CoalescingBatchIngester } from '../../utils/CoalescingBatchIngester';
import { withHeteroSteer } from '../../utils/heteroSteer';
import type { HeteroTraceRecorder } from '../../utils/HeteroTraceRecorder';
import { log } from '../../utils/logger';
import type { OperationHeartbeat } from '../../utils/OperationHeartbeat';
import type { TrpcIngestSink } from '../../utils/TrpcIngestSink';
import type { RawStreamDump } from './rawStreamDump';
import { isMissingGrokResumeSession, looksLikeNeedsRetryWithoutResume } from './resumeRetry';
import { buildFinishErrorPayload, type ExecOptions, spawnAgentOrRuntime } from './utils';

export interface RunOneAgentResult {
  cancelled: boolean;
  code: number | null;
  ingestError: boolean;
  resumeNotFound: boolean;
  sawTerminalError: boolean;
  sessionId: string | undefined;
  signal: NodeJS.Signals | null;
  stderrContent: string;
  terminalErrorData: Record<string, unknown> | undefined;
  terminalErrorMessage: string | undefined;
}

export interface RunAgentAttemptControl {
  agentType: LocalHeterogeneousAgentType;
  askBridge: AskUserBridge | undefined;
  emitJsonl: boolean;
  getCredentialStopReason: () => string | undefined;
  operationHeartbeat: OperationHeartbeat | undefined;
  operationId: string;
  options: ExecOptions;
  rawDump: RawStreamDump | undefined;
  serverIngester: CoalescingBatchIngester | undefined;
  setAbortForCredentialStop: (handler: (() => void) | undefined) => void;
  setAbortForIngestLoss: (handler: ((error: Error) => void) | undefined) => void;
  setProcessGroup: (pgid: number, running: boolean) => void;
  sink: TrpcIngestSink | undefined;
  traceRecorder: HeteroTraceRecorder;
}

/**
 * Spawn one agent process and stream all its events into the server ingester.
 */
export const runOneAgentAttempt = async (
  control: RunAgentAttemptControl,
  spawnOpts: Parameters<typeof spawnAgent>[0],
  interceptResumeErrors: boolean,
  runLabel: string,
): Promise<RunOneAgentResult> => {
  const {
    agentType,
    askBridge,
    emitJsonl,
    getCredentialStopReason,
    operationHeartbeat,
    operationId,
    options,
    rawDump,
    serverIngester,
    setAbortForCredentialStop,
    setAbortForIngestLoss,
    setProcessGroup,
    sink,
    traceRecorder,
  } = control;

  const buildFinishError = (message: string, type: string, errnoCode?: string) =>
    buildFinishErrorPayload(agentType, options.command, message, type, errnoCode);

  const inheritsWrapperProcessGroup =
    process.platform !== 'win32' && process.env[HETERO_EXEC_INHERIT_PROCESS_GROUP_ENV] === '1';
  let interrupted = false;
  let cancellationSignal: NodeJS.Signals | undefined;
  let handle: Awaited<ReturnType<typeof spawnAgent>> | undefined;
  let startupControl: PiRpcStartupControl | undefined;
  const cancellations: Promise<void>[] = [];
  let cancellationError: unknown;
  const cancelStartup = (ctrl: PiRpcStartupControl, signal: NodeJS.Signals) => {
    cancellations.push(
      ctrl.cancel(signal).catch((error) => {
        cancellationError ??= error;
        log.error(
          'Failed to cancel agent:',
          error instanceof Error ? error.message : String(error),
        );
      }),
    );
  };
  const drainCancellation = async () => {
    await Promise.all(cancellations);
    if (cancellationError) throw cancellationError;
  };
  let ingestLoss: Error | undefined;
  const ownsSignalDelivery = () =>
    options.codexAppServer ||
    !inheritsWrapperProcessGroup ||
    ingestLoss !== undefined ||
    getCredentialStopReason() !== undefined;
  const signalAgent = (signal: NodeJS.Signals) => {
    if (startupControl) cancelStartup(startupControl, signal);
    else handle?.kill(signal);
  };
  const applyCancellation = (signal: NodeJS.Signals) => {
    cancellationSignal = signal;
    if (!ownsSignalDelivery()) {
      if (startupControl) cancelStartup(startupControl, signal);
      else handle?.interrupt?.(signal);
      return;
    }
    signalAgent(signal);
  };
  const onSigint = () => {
    const signal = interrupted ? 'SIGKILL' : 'SIGINT';
    interrupted = true;
    applyCancellation(signal);
  };
  const onSigterm = () => {
    interrupted = true;
    applyCancellation('SIGTERM');
  };
  const removeSignalListeners = () => {
    process.off('SIGINT', onSigint);
    process.off('SIGTERM', onSigterm);
    setAbortForIngestLoss(undefined);
    setAbortForCredentialStop(undefined);
  };
  process.on('SIGINT', onSigint);
  process.on('SIGTERM', onSigterm);

  setAbortForIngestLoss((error) => {
    if (ingestLoss) return;
    ingestLoss = error;
    log.error('Server is discarding this run output, stopping the agent:', error.message);
    applyCancellation('SIGTERM');
  });
  const abortForCredentialStop = () => applyCancellation('SIGTERM');
  setAbortForCredentialStop(abortForCredentialStop);
  if (getCredentialStopReason()) abortForCredentialStop();

  const dumpAttempt = rawDump?.openAttempt(runLabel);

  try {
    handle = await spawnAgentOrRuntime(
      spawnOpts,
      dumpAttempt?.writeStdout,
      (ctrl) => {
        startupControl = ctrl;
        if (cancellationSignal) cancelStartup(ctrl, cancellationSignal);
      },
      options.codexAppServer && { onProcessGroupChange: setProcessGroup },
    );
    if (cancellationSignal && !startupControl) {
      if (ownsSignalDelivery()) handle.kill(cancellationSignal);
      else handle.interrupt?.(cancellationSignal);
    }
  } catch (err) {
    try {
      await drainCancellation();
      await dumpAttempt?.close();
    } finally {
      removeSignalListeners();
    }
    if (cancellationSignal) {
      return {
        cancelled: !ingestLoss && !getCredentialStopReason(),
        code: null,
        ingestError: ingestLoss !== undefined,
        resumeNotFound: false,
        sawTerminalError: false,
        sessionId: undefined,
        signal: cancellationSignal,
        stderrContent: '',
        terminalErrorData: undefined,
        terminalErrorMessage: undefined,
      };
    }
    const message = err instanceof Error ? err.message : String(err);
    const errnoCode =
      typeof err === 'object' && err && 'code' in err && typeof err.code === 'string'
        ? err.code
        : undefined;
    log.error('Failed to start agent:', message);
    await traceRecorder.finalize({
      error: buildFinishError(message, 'AgentRuntimeError', errnoCode),
      result: 'error',
    });
    if (serverIngester && sink) {
      try {
        await serverIngester.drain();
        await sink.finish({
          error: buildFinishError(message, 'AgentRuntimeError', errnoCode),
          result: 'error',
        });
      } catch {
        // best-effort; process is exiting anyway
      }
    }
    process.exit(1);
  }

  const STDERR_CAP = 8 * 1024;
  let stderrContent = '';
  const stderrEnded = once(handle.stderr, 'end').then(() => undefined);
  handle.stderr.on('data', (chunk: Buffer) => {
    if (stderrContent.length < STDERR_CAP) {
      stderrContent += chunk.toString();
    }
    dumpAttempt?.writeStderr(chunk);
  });
  handle.stderr.pipe(process.stderr);
  const exit = handle.exit.catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    if (stderrContent.length < STDERR_CAP) {
      stderrContent += `${stderrContent ? '\n' : ''}${message}`;
    }
    return { code: 1, signal: null as NodeJS.Signals | null };
  });

  let resumeNotFound = false;
  let sawTerminalError = false;
  let terminalErrorMessage: string | undefined;
  let terminalErrorData: Record<string, unknown> | undefined;
  try {
    const steerContext = !!sink && {
      getTrpcClient,
      isWaitingForUser: () => (askBridge?.pendingCount ?? 0) > 0,
      operationId,
    };
    for await (const event of withHeteroSteer(handle, steerContext)) {
      if (interceptResumeErrors && event.type === 'error') {
        const data = event.data as Record<string, unknown> | undefined;
        const msg = String(data?.message ?? data?.error ?? '');
        if (looksLikeNeedsRetryWithoutResume(msg) || isMissingGrokResumeSession(data)) {
          resumeNotFound = true;
          if (emitJsonl) process.stdout.write(`${JSON.stringify(event)}\n`);
          traceRecorder.observe(event);
          continue;
        }
      }
      if (event.type === 'error') {
        sawTerminalError = true;
        const data = event.data as Record<string, unknown> | undefined;
        terminalErrorMessage = String(data?.message ?? data?.error ?? '') || undefined;
        terminalErrorData = isHeteroStatusGuideErrorData(data) ? data : undefined;
      }
      if (emitJsonl) process.stdout.write(`${JSON.stringify(event)}\n`);
      operationHeartbeat?.observe(event);
      traceRecorder.observe(event);
      serverIngester?.push(event);
    }
  } catch (err) {
    log.error('Stream error from agent process:', err instanceof Error ? err.message : String(err));
    await traceRecorder.finalize({
      error: buildFinishError(
        String(err),
        'stream_error',
        (err as NodeJS.ErrnoException | null)?.code,
      ),
      result: 'error',
    });
    if (serverIngester && sink) {
      try {
        await serverIngester.drain();
        await sink.finish({
          error: buildFinishError(
            String(err),
            'stream_error',
            (err as NodeJS.ErrnoException | null)?.code,
          ),
          result: 'error',
        });
      } catch {
        // best-effort
      }
    }
    await dumpAttempt?.close();
    try {
      await drainCancellation();
    } finally {
      removeSignalListeners();
    }
    process.exit(1);
  }

  const { code, signal } = await exit;
  await stderrEnded;
  await dumpAttempt?.close();
  try {
    await drainCancellation();
  } finally {
    removeSignalListeners();
  }

  if (
    interceptResumeErrors &&
    !resumeNotFound &&
    code !== 0 &&
    looksLikeNeedsRetryWithoutResume(stderrContent)
  ) {
    resumeNotFound = true;
  }

  return {
    cancelled: interrupted,
    code,
    ingestError: ingestLoss !== undefined,
    resumeNotFound,
    sawTerminalError,
    sessionId: handle.sessionId,
    signal,
    stderrContent,
    terminalErrorData,
    terminalErrorMessage,
  };
};
