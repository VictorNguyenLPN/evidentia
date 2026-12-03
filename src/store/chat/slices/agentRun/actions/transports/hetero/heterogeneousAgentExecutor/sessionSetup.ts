import {
  isHeterogeneousProviderBindingSupported,
  isServerDefaultHeterogeneousAgentType,
  resolveHeterogeneousAgentCommand,
  usesHeterogeneousSessionInitialModel,
} from '@lobechat/heterogeneous-agents';
import {
  buildHeteroSpawnArgs,
  HETEROGENEOUS_AGENT_DEFAULT_SELECTION,
  type HeterogeneousProviderApiConfig,
  type HeterogeneousServerDefaultApiConfig,
  type UIChatMessage,
} from '@lobechat/types';
import { t } from 'i18next';

import { createPayloadWithKeyVaults } from '@/services/_auth';
import { heterogeneousAgentService } from '@/services/electron/heterogeneousAgent';
import { messageService } from '@/services/message';
import { hydrateProjectedToolMessages } from '@/services/message/hydrateProjectedTools';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';
import { useUserStore } from '@/store/user';
import { labPreferSelectors } from '@/store/user/selectors';

import { withHeteroContext } from '../../viewedTaskPrompt';
import { toHeterogeneousAgentMessageError } from '../heteroMessageError';
import { getNativeHeteroSessionBindingKey } from '../heteroResume';
import { registerLocalRunControls } from '../localRunControls';
import { startLocalSteer } from '../localSteer';
import { buildLocalHeterogeneousSystemContext } from '../localSystemContext';
import { resolveQuotaAccountSpawnPlan } from '../resolveQuotaAccountEnv';
import {
  buildEditedTopicPreviousConversation,
  buildResumeReplayMessages,
  shouldHydrateResumeReplay,
} from '../resumeReplay';
import { buildLobeHubSessionEnv } from '../sessionEnv';
import type { HeterogeneousAgentExecutorParams, HeteroRunContext, HeteroRunState } from './types';
import { getTopicMetadataById, type HeteroRunHelpers } from './utils';

export type ProviderBindingValidation =
  | {
      invalid: false;
      providerApiConfig: HeterogeneousProviderApiConfig | undefined;
      providerBindingActive: boolean;
      serverDefaultApiConfig: HeterogeneousServerDefaultApiConfig | undefined;
      serverDefaultBindingActive: boolean;
      userProviderBindingActive: boolean;
    }
  | { invalid: true };

export const validateProviderBinding = async (
  ctx: HeteroRunContext,
  helpers: HeteroRunHelpers,
): Promise<ProviderBindingValidation> => {
  const { adapterType, heterogeneousProvider } = ctx;
  const providerBindingActive = heterogeneousProvider.authMode === 'api';
  const serverDefaultApiConfig =
    providerBindingActive && heterogeneousProvider.apiConfig?.source === 'server-default'
      ? heterogeneousProvider.apiConfig
      : undefined;
  const providerApiConfig =
    providerBindingActive &&
    heterogeneousProvider.apiConfig &&
    heterogeneousProvider.apiConfig.source !== 'server-default'
      ? heterogeneousProvider.apiConfig
      : undefined;
  const serverDefaultBindingActive = !!serverDefaultApiConfig;
  const userProviderBindingActive = !!providerApiConfig;

  if (providerBindingActive && !serverDefaultBindingActive && !userProviderBindingActive) {
    await helpers.persistTerminalError(
      toHeterogeneousAgentMessageError(
        new Error(t('heteroAgent.apiMode.configMissing', { ns: 'chat' })),
        adapterType,
      ),
    );
    return { invalid: true };
  }

  if (
    userProviderBindingActive &&
    (!isHeterogeneousProviderBindingSupported(adapterType) ||
      !providerApiConfig.providerId ||
      !providerApiConfig.model.trim())
  ) {
    const message = !isHeterogeneousProviderBindingSupported(adapterType)
      ? t('heteroAgent.apiMode.agentUnsupported', { name: adapterType, ns: 'chat' })
      : t('heteroAgent.apiMode.configMissing', { ns: 'chat' });
    await helpers.persistTerminalError(
      toHeterogeneousAgentMessageError(new Error(message), adapterType),
    );
    return { invalid: true };
  }

  if (
    serverDefaultBindingActive &&
    (!serverDefaultApiConfig.model.trim() || !isServerDefaultHeterogeneousAgentType(adapterType))
  ) {
    await helpers.persistTerminalError(
      toHeterogeneousAgentMessageError(
        new Error(t('heteroAgent.apiMode.defaultProviderConfigMissing', { ns: 'chat' })),
        adapterType,
      ),
    );
    return { invalid: true };
  }

  return {
    invalid: false,
    providerApiConfig,
    providerBindingActive,
    serverDefaultApiConfig,
    serverDefaultBindingActive,
    userProviderBindingActive,
  };
};

export const startHeteroSession = async (params: {
  binding: Extract<ProviderBindingValidation, { invalid: false }>;
  ctx: HeteroRunContext;
  helpers: HeteroRunHelpers;
  resumeBindingKey?: string;
  resumeSessionId?: string;
  state: HeteroRunState;
}): Promise<string> => {
  const { binding, ctx, helpers, resumeBindingKey, resumeSessionId, state } = params;
  const {
    adapterType,
    context,
    get,
    heterogeneousProvider,
    operationId,
    workingDirectory,
    workspaceId,
  } = ctx;

  // Account routing: realize the pinned/balanced account choice as spawn env
  // (CLAUDE_CONFIG_DIR profile). Unbound agents get {} and spawn exactly as
  // before; a quota-service failure must never block the run.
  const quotaAccountPlan = binding.providerBindingActive
    ? { env: {}, externalAccountId: undefined }
    : await resolveQuotaAccountSpawnPlan(context.agentId, adapterType, heterogeneousProvider.env);

  const sessionEnv = {
    // Tell the CLI which LobeHub conversation and workspace it runs inside.
    // Every subprocess it spawns (e.g. `lh`) inherits these, so its output
    // lands in this topic and workspace without ids the agent can't see.
    // User-configured env wins — provenance, never an inescapable override.
    ...buildLobeHubSessionEnv({
      agentId: context.agentId,
      operationId,
      topicId: context.topicId,
      workspaceId,
    }),
    ...quotaAccountPlan.env,
    // The agent's own env is the most specific choice and keeps winning —
    // over both provenance and account routing.
    ...heterogeneousProvider.env,
  };
  if (adapterType === 'deepseek-harness' && !sessionEnv.DEEPSEEK_API_KEY) {
    const deepSeekAuth = createPayloadWithKeyVaults('deepseek');
    if (deepSeekAuth.apiKey) sessionEnv.DEEPSEEK_API_KEY = deepSeekAuth.apiKey;
  }

  const spawnArgs = buildHeteroSpawnArgs(heterogeneousProvider);
  const providerBinding = binding.serverDefaultBindingActive
    ? {
        apiConfig: binding.serverDefaultApiConfig!,
        kind: 'server-default' as const,
        resumeBindingKey,
      }
    : binding.userProviderBindingActive
      ? {
          apiConfig: binding.providerApiConfig!,
          kind: 'provider' as const,
          resumeBindingKey,
        }
      : undefined;

  const useClaudeCodeSdk = labPreferSelectors.enableClaudeCodeSdk(useUserStore.getState());
  const result = await heterogeneousAgentService.startSession({
    agentType: adapterType,
    args: spawnArgs,
    command:
      adapterType === 'deepseek-harness'
        ? heterogeneousProvider.command?.trim() || ''
        : resolveHeterogeneousAgentCommand(adapterType, heterogeneousProvider.command),
    cwd: workingDirectory,
    env: sessionEnv,
    initialModel:
      usesHeterogeneousSessionInitialModel(adapterType) &&
      !binding.providerBindingActive &&
      heterogeneousProvider.model &&
      heterogeneousProvider.model !== HETEROGENEOUS_AGENT_DEFAULT_SELECTION
        ? heterogeneousProvider.model
        : undefined,
    providerBinding,
    resumeSessionId,
    useClaudeCodeSdk,
    useCodexAppServer: labPreferSelectors.enableCodexAppServer(useUserStore.getState()),
  });
  state.activeSessionBindingKey =
    result.providerBindingKey ?? getNativeHeteroSessionBindingKey(adapterType);
  if (
    binding.providerBindingActive &&
    resumeSessionId &&
    resumeBindingKey !== state.activeSessionBindingKey
  ) {
    await helpers.clearStaleResumeMetadata();
  }

  // Attribute the run to the login the FINAL env actually resolves to (an
  // agent-env CLAUDE_CONFIG_DIR beats routing, and unbound agents use the
  // default login). Falls back to the routed choice when the file read fails.
  if (adapterType === 'claude-code' && !binding.providerBindingActive) {
    state.runIdentitySettled = heterogeneousAgentService
      .getClaudeCodeIdentity({ env: sessionEnv })
      .then((identity) => {
        state.runExternalAccountId =
          identity?.externalAccountId ?? quotaAccountPlan.externalAccountId;
      })
      .catch(() => {
        state.runExternalAccountId = quotaAccountPlan.externalAccountId;
      });
  }
  if (adapterType === 'codex' && !binding.providerBindingActive) {
    // Same attribution contract as Claude, but Codex has no per-account spawn
    // mapping (resolveQuotaAccountSpawnPlan returns NO_ROUTING), so the live
    // sampler identity is the only source. A sampler failure leaves the run
    // unattributed rather than misattributed.
    state.runIdentitySettled = heterogeneousAgentService
      .getCodexQuota({
        command: resolveHeterogeneousAgentCommand(adapterType, heterogeneousProvider.command),
        env: sessionEnv,
      })
      .then((snapshot) => {
        state.runExternalAccountId = snapshot?.identity?.externalAccountId ?? undefined;
      })
      .catch(() => {});
  }

  state.ipcRunSessionId = result.sessionId;
  if (!state.ipcRunSessionId) throw new Error('Agent session returned no sessionId');

  helpers.writeTopicStatus('running');

  // Register cancel hook on the operation — when the user hits Stop, the op
  // framework calls this; we SIGINT the CC process via the main-process IPC
  // so the CLI exits instead of running to completion off-screen.
  const sidForCancel = state.ipcRunSessionId;
  get().onOperationCancel?.(operationId, async () => {
    try {
      await heterogeneousAgentService.cancelSession(sidForCancel);
    } catch (error) {
      // Let the operation layer report an unconfirmed cancellation so a
      // replacement turn cannot start while the native writer may still live.
      console.error('[HeterogeneousAgent] IPC session cancellation failed:', error);
      throw error;
    }
  });

  return sidForCancel;
};

export const prepareSendPromptInputs = async (options: {
  ctx: HeteroRunContext;
  ipcRunSessionId: string;
  params: HeterogeneousAgentExecutorParams;
  sidForCancel: string;
  state: HeteroRunState;
}) => {
  const { ctx, ipcRunSessionId, params, sidForCancel, state } = options;
  const { adapterType, assistantMessageId, context, get, heterogeneousProvider, operationId } = ctx;
  const { contextSelections, message, pageSelections, replayTranscript, resumeSessionId } = params;

  // Raw rows first: the display map collapses history into virtual
  // `assistantGroup` rows, which carry no replayable turn.
  const replaySource = (get().dbMessagesMap?.[messageMapKey(context)] ??
    get().messagesMap?.[messageMapKey(context)]) as UIChatMessage[] | undefined;

  const systemContext = buildLocalHeterogeneousSystemContext({
    // `/goal` and the viewed Tasks page reach a hetero agent as instructions.
    agentSystemContext: withHeteroContext(heterogeneousProvider.systemContext, message, context),
    contextSelections,
    pageSelections,
    // Only a topic created by Codex edit-and-resend starts with copied
    // history but no native session. Every other fresh session (a new
    // topic, a cwd-change reset) keeps starting without replay.
    previousConversation:
      !resumeSessionId &&
      !replayTranscript &&
      getTopicMetadataById(get(), context.topicId ?? undefined)?.editedFrom
        ? buildEditedTopicPreviousConversation(replaySource, assistantMessageId)
        : undefined,
  });

  // When resuming, hand main the prior turns so it can rebuild a Claude Code
  // transcript the CLI already garbage-collected (default 30 days) — without
  // it, `--resume <staleId>` dies with "No conversation found with session ID".
  //
  // Tool bodies the read path projected away are restored first: this
  // transcript is written to disk and resumed from, so an emptied tool result
  // would persist as "this tool returned nothing" for every later turn.
  //
  // Only for Claude Code. Main consumes `resumeReplayMessages` in exactly one
  // place (`HeterogeneousAgentImpl`'s `ensureClaudeCodeResumeTranscript`),
  // which is gated on `agentType === 'claude-code'` and no-ops when the
  // transcript is still on disk. Restoring for the other adapters would spend
  // one authenticated round trip per historical tool, every turn, on a
  // payload nothing reads.
  const resumeReplayMessages = resumeSessionId
    ? buildResumeReplayMessages(
        shouldHydrateResumeReplay(heterogeneousProvider.type)
          ? // A degraded transcript still resumes; a thrown error would lose
            // the prompt, so `missing` is deliberately not acted on here.
            (await hydrateProjectedToolMessages(replaySource, messageService.getToolResultPayloads))
              .messages
          : replaySource,
        message,
      )
    : undefined;

  state.localSteer = startLocalSteer({
    agentType: adapterType,
    codexAppServer: labPreferSelectors.enableCodexAppServer(useUserStore.getState()),
    context,
    contextKey: messageMapKey(context),
    get,
    ipcSessionId: ipcRunSessionId,
    isReady: () => state.sawStreamedEvent,
    isWaitingForUser: () =>
      [...state.mainState.interventionsByCallId.values()].some((i) => i.transition === 'pending'),
    operationId,
    rows: ctx.pendingCreateLedger,
    spine: {
      get: () => state.mainState.lastSpineMessageId,
      set: (id) => void (state.mainState = { ...state.mainState, lastSpineMessageId: id }),
    },
  });
  state.unregisterTaskStopper = registerLocalRunControls({
    adapterType,
    operationId,
    sessionId: sidForCancel,
    topicId: context.topicId,
  });

  return { resumeReplayMessages, systemContext };
};
