import { agentAvailability } from './agentAvailability';
import { agentDocumentIndex } from './agentDocumentIndex';
import { agentIdentity } from './agentIdentity';
import { agentRunSlots } from './agentRunSlots';
import { agentRuntime } from './agentRuntime';
import { agentRuntimeState } from './agentRuntimeState';
import { agentRuntimeStream } from './agentRuntimeStream';
import { agentRuntimeSweep } from './agentRuntimeSweep';
import { agentSignal } from './agentSignal';
import { agentSignalStore } from './agentSignalStore';
import { agentToolResults } from './agentToolResults';
import { aiGeneration } from './aiGeneration';
import { botChatComposition } from './botChatComposition';
import { botChatState } from './botChatState';
import { botConnectQueue } from './botConnectQueue';
import { botDeferred } from './botDeferred';
import { botPairing } from './botPairing';
import { botReaction } from './botReaction';
import { botReply } from './botReply';
import { botRuntimeStatus } from './botRuntimeStatus';
import { botWake } from './botWake';
import { channelWatch } from './channelWatch';
import { connectorOAuth } from './connectorOAuth';
import { deviceSystemInfo } from './deviceSystemInfo';
import { editLock } from './editLock';
import { gitHubRefs } from './gitHubRefs';
import { heteroControl } from './heteroControl';
import { inboundWebhook } from './inboundWebhook';
import { linear } from './linear';
import { linqWebhook } from './linqWebhook';
import { llmRelay } from './llmRelay';
import { mcpDeviceRelay } from './mcpDeviceRelay';
import { messengerLinkToken } from './messengerLinkToken';
import { messengerOAuth } from './messengerOAuth';
import { onboardingProgress } from './onboardingProgress';
import { openapi } from './openapi';
import { pageCollab } from './pageCollab';
import { qqPassive } from './qqPassive';
import { runtimeConfig } from './runtimeConfig';
import { s3PreviewUrl } from './s3PreviewUrl';
import { scm } from './scm';
import { skillIndex } from './skillIndex';
import { skillTools } from './skillTools';
import { steerQueue } from './steerQueue';
import { taskResultCallback } from './taskResultCallback';
import { taskRunDelivery } from './taskRunDelivery';
import { telegramGuest } from './telegramGuest';
import { threadStartFence } from './threadStartFence';
import { understandingSource } from './understandingSource';
import { vent } from './vent';
import { videoLatency } from './videoLatency';
import { wechatQrSession } from './wechatQrSession';
import { wechatWindow } from './wechatWindow';
import { workflowRunGuard } from './workflowRunGuard';
import { workspaceRescan } from './workspaceRescan';

/** Business Redis API. Providers, keys and expiry policy stay inside each domain. */
export const redisService = {
  agentAvailability,
  agentDocumentIndex,
  agentIdentity,
  agentRunSlots,
  agentRuntime,
  agentRuntimeState,
  agentRuntimeStream,
  agentRuntimeSweep,
  agentSignal,
  agentSignalStore,
  agentToolResults,
  aiGeneration,
  botChatComposition,
  botChatState,
  botConnectQueue,
  botDeferred,
  botPairing,
  botReaction,
  botReply,
  botRuntimeStatus,
  botWake,
  channelWatch,
  connectorOAuth,
  deviceSystemInfo,
  editLock,
  gitHubRefs,
  heteroControl,
  inboundWebhook,
  linear,
  linqWebhook,
  llmRelay,
  mcpDeviceRelay,
  messengerLinkToken,
  messengerOAuth,
  onboardingProgress,
  openapi,
  pageCollab,
  qqPassive,
  runtimeConfig,
  s3PreviewUrl,
  scm,
  skillIndex,
  skillTools,
  steerQueue,
  taskResultCallback,
  taskRunDelivery,
  telegramGuest,
  threadStartFence,
  understandingSource,
  vent,
  videoLatency,
  wechatQrSession,
  wechatWindow,
  workflowRunGuard,
  workspaceRescan,
};
