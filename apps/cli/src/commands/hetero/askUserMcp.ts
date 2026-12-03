import { unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import type { LocalHeterogeneousAgentType } from '@lobechat/heterogeneous-agents';
import { AskUserBridge } from '@lobechat/heterogeneous-agents/askUser';
import { LobeBuiltinMcpServer } from '@lobechat/heterogeneous-agents/builtinMcp';
import type { AgentStreamEvent } from '@lobechat/heterogeneous-agents/spawn';

import { getTrpcClient } from '../../api/client';
import type { CoalescingBatchIngester } from '../../utils/CoalescingBatchIngester';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface AskUserBridgeHandle {
  askBridge: AskUserBridge | undefined;
  askMcpConfigPath: string | undefined;
  cleanup: () => Promise<void>;
}

export const setupAskUserBridge = async (params: {
  agentType: LocalHeterogeneousAgentType;
  codexAppServer?: boolean;
  operationId: string;
  serverIngest: boolean;
  serverIngester: CoalescingBatchIngester | undefined;
}): Promise<AskUserBridgeHandle> => {
  const { agentType, codexAppServer, operationId, serverIngest, serverIngester } = params;

  let askServer: LobeBuiltinMcpServer | undefined;
  let askBridge: AskUserBridge | undefined;
  let askMcpConfigPath: string | undefined;
  const askPollAbort = new AbortController();

  const mcpAskUserProvider =
    agentType === 'claude-code' || agentType === 'qoder' ? agentType : undefined;
  const nativeAskUserProvider =
    agentType === 'antigravity' ||
    (agentType === 'codex' && codexAppServer) ||
    agentType === 'copilot' ||
    agentType === 'cursor' ||
    agentType === 'devin' ||
    agentType === 'droid'
      ? agentType
      : undefined;

  if (serverIngest && serverIngester && (mcpAskUserProvider || nativeAskUserProvider)) {
    if (nativeAskUserProvider) {
      askBridge = new AskUserBridge(operationId, {
        identifier: nativeAskUserProvider === 'cursor' ? 'claude-code' : nativeAskUserProvider,
        provider: nativeAskUserProvider,
      });
    } else if (mcpAskUserProvider) {
      askServer = new LobeBuiltinMcpServer();
      await askServer.start();
      askBridge = askServer.registerOperation(
        operationId,
        new AskUserBridge(operationId, {
          identifier: mcpAskUserProvider,
          provider: mcpAskUserProvider,
        }),
      );
      askMcpConfigPath = path.join(os.tmpdir(), `lobe-cc-mcp-${operationId}.json`);
      await writeFile(
        askMcpConfigPath,
        JSON.stringify({
          mcpServers: {
            lobe_cc: {
              alwaysLoad: true,
              type: 'http',
              url: askServer.urlForOperation(operationId),
            },
          },
        }),
        'utf8',
      );
    }

    // (i) Forward every bridge event into the same ordered durable ingest path as CC's.
    void (async () => {
      for await (const event of askBridge!.events()) {
        serverIngester!.push(event as AgentStreamEvent);
      }
    })();

    // (ii) Long-poll the server for the user's answer — only while a question is
    // actually pending, so an idle run holds no server invocation.
    void (async () => {
      const client = await getTrpcClient();
      let lastEventId = '0-0';
      while (!askPollAbort.signal.aborted) {
        if (askBridge!.pendingCount === 0) {
          await sleep(200);
          continue;
        }
        try {
          const res = await client.aiAgent.waitInterventionResponse.query({
            lastEventId,
            operationId,
          });
          lastEventId = res.lastEventId;
          for (const event of res.events) {
            const data = event.data as {
              cancelReason?: 'session_ended' | 'timeout' | 'user_cancelled';
              cancelled?: boolean;
              resolutionRequestId?: string;
              result?: unknown;
              toolCallId: string;
            };
            askBridge!.resolve(data.toolCallId, {
              cancelReason: data.cancelReason,
              cancelled: data.cancelled,
              resolutionRequestId: data.resolutionRequestId,
              result: data.result,
            });
          }
        } catch {
          // Transient (server hiccup / token refresh) — back off and retry.
          await sleep(1000);
        }
      }
    })();
  }

  return {
    askBridge,
    askMcpConfigPath,
    cleanup: async () => {
      askPollAbort.abort();
      if (askServer) {
        askServer.unregisterOperation(operationId);
        await askServer.stop().catch(() => {});
      } else askBridge?.cancelAll('session_ended');
      if (askMcpConfigPath) await unlink(askMcpConfigPath).catch(() => {});
    },
  };
};
