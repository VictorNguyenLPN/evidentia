import { resolveDshSpawnCommand, spawnDshAcpSession } from '@lobechat/heterogeneous-agents/spawn';

import type { CoalescingBatchIngester } from '../../utils/CoalescingBatchIngester';
import type { HeteroTraceRecorder } from '../../utils/HeteroTraceRecorder';
import { log } from '../../utils/logger';
import type { OperationHeartbeat } from '../../utils/OperationHeartbeat';
import type { OperationTokenRenewal } from '../../utils/OperationTokenRenewal';
import type { TrpcIngestSink } from '../../utils/TrpcIngestSink';
import type { ResolvedPrompt } from './prompt';
import { buildAgentProcessEnv, type ExecOptions } from './utils';

export const execDshAgent = async (params: {
  emitJsonl: boolean;
  operationHeartbeat: OperationHeartbeat | undefined;
  operationId: string;
  operationTokenRenewal: OperationTokenRenewal | undefined;
  options: ExecOptions;
  resolved: ResolvedPrompt;
  serverIngest: boolean;
  serverIngester: CoalescingBatchIngester | undefined;
  setAbortForIngestLoss: (handler: ((error: Error) => void) | undefined) => void;
  sink: TrpcIngestSink | undefined;
  traceRecorder: HeteroTraceRecorder;
}): Promise<never> => {
  const {
    emitJsonl,
    operationHeartbeat,
    operationId,
    operationTokenRenewal,
    options,
    resolved,
    serverIngest,
    serverIngester,
    setAbortForIngestLoss,
    sink,
    traceRecorder,
  } = params;

  const hasImages =
    typeof resolved.prompt !== 'string' && resolved.prompt.some((block) => block.type === 'image');
  if (hasImages) {
    log.error('DeepSeek Harness currently accepts text prompts only.');
    process.exit(2);
  }

  const prompt =
    typeof resolved.prompt === 'string'
      ? resolved.prompt
      : resolved.prompt
          .map((block) => (block.type === 'text' ? block.text : ''))
          .filter(Boolean)
          .join('\n');
  let session: ReturnType<typeof spawnDshAcpSession> | undefined;
  let exitCode = 0;
  let ingestLoss: Error | undefined;
  setAbortForIngestLoss((error) => {
    if (ingestLoss) return;
    ingestLoss = error;
    log.error('Server is discarding this run output, stopping the agent:', error.message);
    void session?.dispose().catch(() => {});
  });

  try {
    const dshCommand = await resolveDshSpawnCommand(options.command);
    session = spawnDshAcpSession({
      args: options.agentArg,
      clientVersion: 'lobehub-cli',
      command: dshCommand.command,
      cwd: options.cwd || process.cwd(),
      env: buildAgentProcessEnv({
        operationId: serverIngest ? operationId : undefined,
        pathEnv: dshCommand.pathEnv,
        topicId: options.topic,
      }),
      model: options.model,
      operationId,
      // `--resume` continues the persisted harness session.
      resumeSessionId: options.resume,
    });
    // The loss may have landed (via the heartbeat) before the turn started.
    if (ingestLoss) throw ingestLoss;

    let terminalError: string | undefined;
    for await (const event of session.prompt(prompt)) {
      if (event.type === 'error') {
        const data = event.data as Record<string, unknown> | undefined;
        terminalError = String(data?.message ?? data?.error ?? '') || 'DSH execution failed';
      }
      if (emitJsonl) process.stdout.write(`${JSON.stringify(event)}\n`);
      operationHeartbeat?.observe(event);
      traceRecorder.observe(event);
      serverIngester?.push(event);
      if (ingestLoss) break;
    }
    if (ingestLoss) throw ingestLoss;

    operationHeartbeat?.stop();
    await serverIngester?.drain();
    const finishError = terminalError
      ? { message: terminalError, type: 'AgentRuntimeError' }
      : undefined;
    // Before the sink, so a failing server call still leaves a snapshot.
    await traceRecorder.finalize({
      error: finishError,
      result: terminalError ? 'error' : 'success',
    });
    if (sink) {
      await sink.finish({
        error: finishError,
        result: terminalError ? 'error' : 'success',
        sessionId: session.sessionId,
      });
    }
    if (terminalError) exitCode = 1;
  } catch (caught) {
    exitCode = 1;
    // A killed runtime reports its own exit; the ingest loss is the real cause.
    const error = ingestLoss ?? caught;
    const message = error instanceof Error ? error.message : String(error);
    log.error('DeepSeek Harness execution failed:', message);
    operationHeartbeat?.stop();
    await traceRecorder.finalize({
      error: { message, type: 'AgentRuntimeError' },
      result: 'error',
    });
    if (sink) {
      await serverIngester?.drain().catch(() => {});
      await sink
        .finish({
          error: { message, type: 'AgentRuntimeError' },
          result: 'error',
          sessionId: session?.sessionId ?? options.resume,
        })
        .catch(() => {});
    }
  } finally {
    setAbortForIngestLoss(undefined);
    operationTokenRenewal?.stop();
    await session?.dispose().catch(() => {});
  }

  return process.exit(exitCode);
};
