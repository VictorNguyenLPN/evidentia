import { AgentRuntimeErrorType } from '@lobechat/types';

import type { ErrorPattern } from './types';
import { sub } from './utils';

export const PROVIDER_SERVICE_UNAVAILABLE_PATTERNS: ErrorPattern[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // ProviderServiceUnavailable — 503 / overload (transient)
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('Service temporarily unavailable'),
  },
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('Upstream service temporarily unavailable'),
  },
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('This model is currently experiencing high demand'),
  },
  { code: AgentRuntimeErrorType.ProviderServiceUnavailable, match: sub('服务暂时不可用') },
  { code: AgentRuntimeErrorType.ProviderServiceUnavailable, match: sub('所有供应商暂时不可用') },
  { code: AgentRuntimeErrorType.ProviderServiceUnavailable, match: sub('当前分组上游负载已饱和') },
  { code: AgentRuntimeErrorType.ProviderServiceUnavailable, match: sub('当前服务集群负载较高') },
  { code: AgentRuntimeErrorType.ProviderServiceUnavailable, match: sub('该模型当前访问量过大') },
  { code: AgentRuntimeErrorType.ProviderServiceUnavailable, match: sub('当前为整点高峰时段') },
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('System is too busy now. Please try again later.'),
  },
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('are cooling down via provider'),
  },
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('The service may be temporarily overloaded, please try again later'),
  },
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('All credentials for model'),
  },
  { code: AgentRuntimeErrorType.ProviderServiceUnavailable, match: sub('没有可用的内网节点') },
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('<title>503 Service Temporarily Unavailable</title>'),
  },
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('<title>502 Bad Gateway</title>'),
  },
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('503 status code (no body)'),
  },
  { code: AgentRuntimeErrorType.ProviderServiceUnavailable, match: sub('526 <!DOCTYPE html>') },
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('Our servers are currently overloaded'),
  },
  { code: AgentRuntimeErrorType.ProviderServiceUnavailable, match: sub('system cpu overloaded') },
  { code: AgentRuntimeErrorType.ProviderServiceUnavailable, match: sub('system disk overloaded') },
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('unknown error in the model inference server'),
    note: 'ppio opaque inference error',
  },
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('已被所有启用端点禁用'),
    note: 'lconai model disabled on every endpoint',
  },
  { code: AgentRuntimeErrorType.ProviderServiceUnavailable, match: sub('502 status code') },
  { code: AgentRuntimeErrorType.ProviderServiceUnavailable, match: sub('502: Bad gateway') },
  { code: AgentRuntimeErrorType.ProviderServiceUnavailable, match: sub('502 <!DOCTYPE html>') },
  { code: AgentRuntimeErrorType.ProviderServiceUnavailable, match: sub('503 Gateway Error') },
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('503 "Service Unavailable"'),
  },
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('Hệ thống đang bận'),
    note: 'Vietnamese proxy: system busy, retry shortly',
  },
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('Vision is temporarily unavailable. Send text-only requests for now.'),
  },
  { code: AgentRuntimeErrorType.ProviderServiceUnavailable, match: sub('服务器问题调试中') },
  { code: AgentRuntimeErrorType.ProviderServiceUnavailable, match: sub('undergoing an upgrade') },

  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('provider temporarily unavailable. Error id:'),
    note: 'Aggregator proxies wrap a transient upstream outage in a bare 500.',
  },

  // Harvested from the 2026-09 production residue.
  {
    code: AgentRuntimeErrorType.ProviderServiceUnavailable,
    match: sub('is temporarily at capacity'),
  },
];

export const REMOTE_MEDIA_DOWNLOAD_TIMEOUT_PATTERNS: ErrorPattern[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // RemoteMediaDownloadTimeout — provider-side remote media fetch
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.RemoteMediaDownloadTimeout,
    match: sub('Unable to download content from the provided URL before the timeout', {
      caseInsensitive: true,
    }),
    note: 'OpenAI-compatible remote media fetch timed out before inference.',
  },
];

export const PROVIDER_NETWORK_ERROR_PATTERNS: ErrorPattern[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // ProviderNetworkError — connection / timeout
  // ─────────────────────────────────────────────────────────────────────────
  { code: AgentRuntimeErrorType.ProviderNetworkError, match: sub('ETIMEDOUT') },
  { code: AgentRuntimeErrorType.ProviderNetworkError, match: sub('Request timed out') },
  { code: AgentRuntimeErrorType.ProviderNetworkError, match: sub('request to http://') },
  { code: AgentRuntimeErrorType.ProviderNetworkError, match: sub('request to https://') },
  { code: AgentRuntimeErrorType.ProviderNetworkError, match: sub('self-signed certificate') },
  { code: AgentRuntimeErrorType.ProviderNetworkError, match: sub('Network connection lost') },
  {
    code: AgentRuntimeErrorType.ProviderNetworkError,
    // OpenAI/Anthropic SDK APIConnectionError wrapper — the underlying
    // ECONNREFUSED / socket failure is buried in the nested cause, only the
    // generic "Connection error." surfaces on the top-level message.
    match: sub('Connection error.'),
  },
  { code: AgentRuntimeErrorType.ProviderNetworkError, match: sub('fetch failed') },
];

export const STATE_STORE_PATTERNS: ErrorPattern[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // StateStoreReadError — a state-store READ failed: either a blocking read
  // (XREAD / BLPOP) aborted because the caller disconnected, or the operation's
  // agent state could not be loaded. Must precede StateStorePersistError so the
  // write-side bucket doesn't claim it.
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.StateStoreReadError,
    match: sub('ERR caller gone'),
    note: 'Upstash aborts the in-flight blocking read (XREAD/BLPOP) when the originating request is already gone.',
  },
  {
    code: AgentRuntimeErrorType.StateStoreReadError,
    match: sub('Agent state not found for operation'),
    note: 'coordinator.loadAgentState() returned null — the operation state was evicted/cleaned up before this read.',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // StateStorePersistError — Redis / Upstash agent-state store (NOT the LLM
  // provider). ioredis aborts, request-size cap, suspended DB, readonly upgrade
  // window. Write / connection-level drops.
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.StateStorePersistError,
    match: sub('Command aborted due to connection close'),
    note: 'ioredis aborts queued commands when the Upstash connection drops.',
  },
  {
    code: AgentRuntimeErrorType.StateStorePersistError,
    match: sub('max request size exceeded'),
  },
  {
    code: AgentRuntimeErrorType.StateStorePersistError,
    match: sub('database has been suspended'),
  },
  {
    code: AgentRuntimeErrorType.StateStorePersistError,
    match: sub('READONLY Writes are temporarily rejected'),
    note: 'Upstash rejects writes against the read-only replica during a server upgrade.',
  },
];

export const NO_AVAILABLE_CHANNEL_PATTERNS: ErrorPattern[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // NoAvailableChannel — router / proxy has no upstream
  // ─────────────────────────────────────────────────────────────────────────
  { code: AgentRuntimeErrorType.NoAvailableChannel, match: sub('No available accounts') },
  {
    code: AgentRuntimeErrorType.NoAvailableChannel,
    match: sub('All available accounts exhausted'),
  },
  { code: AgentRuntimeErrorType.NoAvailableChannel, match: sub('No endpoints found') },
  {
    code: AgentRuntimeErrorType.NoAvailableChannel,
    match: sub('No allowed providers are available'),
  },
  {
    code: AgentRuntimeErrorType.NoAvailableChannel,
    match: sub('No endpoints available matching your guardrail'),
  },
  { code: AgentRuntimeErrorType.NoAvailableChannel, match: sub('no available channels for model') },
  { code: AgentRuntimeErrorType.NoAvailableChannel, match: sub('No available channel for model') },
  { code: AgentRuntimeErrorType.NoAvailableChannel, match: sub('no channel available for model') },
  { code: AgentRuntimeErrorType.NoAvailableChannel, match: sub('无可用渠道') },
  {
    code: AgentRuntimeErrorType.NoAvailableChannel,
    match: sub('All upstream channels are currently unavailable'),
  },
  {
    code: AgentRuntimeErrorType.NoAvailableChannel,
    match: sub('No accounts in current group support model'),
  },
  {
    code: AgentRuntimeErrorType.NoAvailableChannel,
    match: sub('No available keys in pool'),
    note: 'newapi key pool exhausted',
  },
  { code: AgentRuntimeErrorType.NoAvailableChannel, match: sub('no_valid_channel_error') },
  {
    code: AgentRuntimeErrorType.NoAvailableChannel,
    match: sub('The channel selected by channel affinity has been disabled'),
  },
  {
    code: AgentRuntimeErrorType.NoAvailableChannel,
    match: sub('ratio or price is not configured'),
  },
  { code: AgentRuntimeErrorType.NoAvailableChannel, match: sub('倍率或价格未配置') },
  {
    code: AgentRuntimeErrorType.NoAvailableChannel,
    match: sub('upstream rejected the request payload'),
    note: 'freethe routing short-circuit',
  },
  {
    code: AgentRuntimeErrorType.NoAvailableChannel,
    match: sub('"code":"NOT_FOUND","msg":"route not found"'),
  },

  // Harvested from the 2026-09 production residue.
  {
    code: AgentRuntimeErrorType.NoAvailableChannel,
    match: sub('暂无可用凭证'),
    note: 'relay has no usable credential left',
  },
  {
    code: AgentRuntimeErrorType.NoAvailableChannel,
    match: sub('No available Gemini accounts'),
  },
];

export const MODEL_NOT_FOUND_PATTERNS: ErrorPattern[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // ModelNotFound
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.ModelNotFound,
    match: sub('does not exist or you do not have access to it'),
  },
  { code: AgentRuntimeErrorType.ModelNotFound, match: sub('does not exist') },
  {
    code: AgentRuntimeErrorType.ModelNotFound,
    match: sub('Model not found, inaccessible, and/or not deployed'),
  },
  { code: AgentRuntimeErrorType.ModelNotFound, match: sub('The requested model is not supported') },
  { code: AgentRuntimeErrorType.ModelNotFound, match: sub('已下线，请切换到') },
  {
    code: AgentRuntimeErrorType.ModelNotFound,
    match: sub('Not found the model'),
    note: 'moonshot',
  },
  {
    code: AgentRuntimeErrorType.ModelNotFound,
    match: sub('is no longer available as a free model'),
  },
  { code: AgentRuntimeErrorType.ModelNotFound, match: sub('is not a valid model ID') },
  {
    code: AgentRuntimeErrorType.ModelNotFound,
    match: sub('reached its end of life on'),
    note: 'newapi-style 410 Gone',
  },
  {
    code: AgentRuntimeErrorType.ModelNotFound,
    match: sub('is not allowed on this server'),
    note: 'ollama allow-list rejects the requested model',
  },
  {
    code: AgentRuntimeErrorType.ModelNotFound,
    match: sub('Publisher Model'),
    note: 'Vertex: publisher model path not found',
  },
  { code: AgentRuntimeErrorType.ModelNotFound, match: sub('你请求的模型') },
  { code: AgentRuntimeErrorType.ModelNotFound, match: sub('不存在或未上线') },
  { code: AgentRuntimeErrorType.ModelNotFound, match: sub('has no provider supported') },
  { code: AgentRuntimeErrorType.ModelNotFound, match: sub('model identifier is invalid') },
  { code: AgentRuntimeErrorType.ModelNotFound, match: sub('Incorrect model ID') },
  { code: AgentRuntimeErrorType.ModelNotFound, match: sub('not available for integrator') },
  { code: AgentRuntimeErrorType.ModelNotFound, match: sub('is not available. Please use') },
  { code: AgentRuntimeErrorType.ModelNotFound, match: sub('The requested model is not available') },
  { code: AgentRuntimeErrorType.ModelNotFound, match: sub('Requested model is not valid') },
  { code: AgentRuntimeErrorType.ModelNotFound, match: sub('invalid params, unknown model') },
  {
    code: AgentRuntimeErrorType.ModelNotFound,
    match: sub('Unknown Model, please check the model code'),
  },

  {
    code: AgentRuntimeErrorType.ModelNotFound,
    match: sub('is not supported by any configured account'),
    note: 'Router/aggregator has no account able to serve the requested model.',
  },
  {
    code: AgentRuntimeErrorType.ModelNotFound,
    match: sub('is no longer available to new users'),
    note: 'Gemini retires a model for accounts that never called it before.',
  },

  // Harvested from the 2026-09 production residue.
  {
    code: AgentRuntimeErrorType.ModelNotFound,
    match: sub('was not found or your project does not have access'),
    note: 'Vertex publisher model not enabled for the project',
  },
  {
    code: AgentRuntimeErrorType.ModelNotFound,
    match: sub('Invalid model. Please select a different model'),
  },
  {
    code: AgentRuntimeErrorType.ModelNotFound,
    match: sub("Unknown model '"),
    note: 'relay rejects an unknown model id',
  },
  {
    code: AgentRuntimeErrorType.ModelNotFound,
    match: sub('has been retired and is no longer available'),
  },
  {
    code: AgentRuntimeErrorType.ModelNotFound,
    match: { kind: 'regex', value: /Requested model .+ not supported/ },
    note: 'openai-compat relay: requested model not served. Keeps the `Requested model` discriminator so generic `... is not supported` parameter rejections in the same JSON envelope stay out.',
  },
];
