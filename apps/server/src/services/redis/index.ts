import { agentAvailability } from './agentAvailability';
import { agentDocumentIndex } from './agentDocumentIndex';
import { agentIdentity } from './agentIdentity';
import { agentRunSlots } from './agentRunSlots';
import { agentRuntimeSweep } from './agentRuntimeSweep';
import { agentSignal } from './agentSignal';
import { agentToolResults } from './agentToolResults';
import { aiGeneration } from './aiGeneration';
import { botDeferred } from './botDeferred';
import { botReply } from './botReply';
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
import { mcpDeviceRelay } from './mcpDeviceRelay';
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
import { taskRunDelivery } from './taskRunDelivery';
import { threadStartFence } from './threadStartFence';
import { understandingSource } from './understandingSource';
import { vent } from './vent';
import { videoLatency } from './videoLatency';
import { workflowRunGuard } from './workflowRunGuard';
import { workspaceRescan } from './workspaceRescan';

/** Business Redis API. Providers, keys and expiry policy stay inside each domain. */
export const redisService = {
  agentAvailability,
  agentDocumentIndex,
  agentIdentity,
  agentRunSlots,
  agentRuntimeSweep,
  agentToolResults,
  agentSignal,
  aiGeneration,
  botDeferred,
  botReply,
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
  mcpDeviceRelay,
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
  taskRunDelivery,
  threadStartFence,
  understandingSource,
  vent,
  videoLatency,
  workflowRunGuard,
  workspaceRescan,
};
