import { AgentRuntimeErrorType } from '@lobechat/types';

import type { ErrorPattern } from './types';
import { sub } from './utils';

export const DATABASE_PERSIST_PATTERNS: ErrorPattern[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // DatabasePersistError — MUST stay first. Drizzle stringifies failed queries
  // as `Failed query: <sql> params: <values>`, embedding arbitrary parameter
  // text (model names, user messages, error_log rows) that otherwise trips
  // unrelated provider patterns below. First-match-wins, so claim it up front.
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.DatabasePersistError,
    match: sub('Failed query:'),
    note: 'Drizzle wrapper around a failed Postgres query / transaction.',
  },
];

export const UPSTREAM_FALLBACK_PATTERNS: ErrorPattern[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // UpstreamGatewayError — proxy / gateway-layer failure (openresty, litellm,
  // HTML error bodies, Cloudflare 525). Distinct from the provider's own
  // service; usually transient. Split out of the ProviderBizError catch-all.
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.UpstreamGatewayError,
    match: sub('<center>openresty</center>'),
    note: 'user-configured proxy returning HTML',
  },
  { code: AgentRuntimeErrorType.UpstreamGatewayError, match: sub('litellm.') },
  { code: AgentRuntimeErrorType.UpstreamGatewayError, match: sub('403 <!DOCTYPE html>') },
  { code: AgentRuntimeErrorType.UpstreamGatewayError, match: sub('404 <!DOCTYPE html>') },
  {
    code: AgentRuntimeErrorType.UpstreamGatewayError,
    match: sub('525 <!DOCTYPE html>'),
    note: 'Cloudflare 525 SSL handshake',
  },
  {
    code: AgentRuntimeErrorType.UpstreamGatewayError,
    match: sub('<!doctype html', { caseInsensitive: true }),
    note: 'bare HTML error body from a proxy/gateway (no status prefix)',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // UpstreamMalformedResponse — provider returned a malformed / unparseable
  // payload (Go re-marshal failure, bad tool-call JSON, upstream Python
  // TypeError). Not retryable. Split out of ProviderBizError.
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.UpstreamMalformedResponse,
    match: sub('failed to marshal request body to JSON'),
    note: 'upstream Go gateway re-marshal failure on non-UTF-8 / lone-surrogate bytes',
  },
  {
    code: AgentRuntimeErrorType.UpstreamMalformedResponse,
    match: sub('lone leading surrogate'),
    note: 'invalid conversation JSON: lone surrogate in tool-call output',
  },
  {
    code: AgentRuntimeErrorType.UpstreamMalformedResponse,
    match: sub("Internal server error: unhashable type: '"),
    note: 'nvidia / nvidia_custom upstream Python TypeError',
  },
  {
    code: AgentRuntimeErrorType.UpstreamMalformedResponse,
    match: sub('Failed to parse fc related info to json format'),
    note: 'internlm tool-call parser failure',
  },
  {
    code: AgentRuntimeErrorType.UpstreamMalformedResponse,
    match: sub('codewhisperer#ValidationException'),
    note: 'kiro / AWS CodeWhisperer proxy malformed payload',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // UpstreamHttpError — bare upstream HTTP error with no further context.
  // Split out of ProviderBizError. (400 / 422 here are candidates for a future
  // `request`-category split; tracked separately.)
  // ─────────────────────────────────────────────────────────────────────────
  { code: AgentRuntimeErrorType.UpstreamHttpError, match: sub('400 status code') },
  { code: AgentRuntimeErrorType.UpstreamHttpError, match: sub('403 status code') },
  { code: AgentRuntimeErrorType.UpstreamHttpError, match: sub('404 status code') },

  // ─────────────────────────────────────────────────────────────────────────
  // ProviderBizError — generic upstream wrappers that don't fit elsewhere. The
  // final provider catch-all; `refineErrorCode` + the HTTP-status fallback try
  // to reclassify these into a more specific code before this bucket is kept.
  // ─────────────────────────────────────────────────────────────────────────
  { code: AgentRuntimeErrorType.ProviderBizError, match: sub('Upstream request failed') },
  { code: AgentRuntimeErrorType.ProviderBizError, match: sub('Provider returned error') },
  { code: AgentRuntimeErrorType.ProviderBizError, match: sub('bad_response_status_code') },
  { code: AgentRuntimeErrorType.ProviderBizError, match: sub('bad response status code') },
  { code: AgentRuntimeErrorType.ProviderBizError, match: sub('convert_request_failed') },
  { code: AgentRuntimeErrorType.ProviderBizError, match: sub('failed to parse request') },
  { code: AgentRuntimeErrorType.ProviderBizError, match: sub('upstream error: do request failed') },
  { code: AgentRuntimeErrorType.ProviderBizError, match: sub('Internal Server Error (ref:') },
  { code: AgentRuntimeErrorType.ProviderBizError, match: sub('410 status code (no body)') },
  { code: AgentRuntimeErrorType.ProviderBizError, match: sub('402 status code') },
  {
    code: AgentRuntimeErrorType.ProviderBizError,
    match: sub('[upstream:/v1/messages] Upstream returned HTTP'),
  },
  { code: AgentRuntimeErrorType.ProviderBizError, match: sub('上游请求参数无效') },
];

export const HARNESS_RUNTIME_PATTERNS: ErrorPattern[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // ContextEnginePipelineError — a context-engine pipeline processor crashed.
  // Sits before the generic JS-crash fallbacks so "Processor [X] execution
  // failed: Cannot read properties …" is attributed to the pipeline, not the
  // raw TypeError below.
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.ContextEnginePipelineError,
    match: sub('Processor ['),
    note: 'context-engine PipelineError: `Processor [<name>] execution failed`.',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // HarnessJsonParseError — a `JSON.parse` inside the harness threw. Sits after
  // every provider section so an upstream body that merely quotes a JSON parse
  // failure is claimed by its provider pattern first, and before the
  // AgentRuntimeError fallbacks so this class keeps its own code instead of
  // dissolving into the generic crash bucket.
  //
  // V8 phrases every JSON.parse failure one of two ways, so these two patterns
  // cover the whole family: "Bad escaped character in JSON at position N",
  // "Unterminated string in JSON at position N", "Unexpected token 'x', … is
  // not valid JSON", "Expected ',' or '}' after property value in JSON at
  // position N" — and the position-less "Unexpected end of JSON input".
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.HarnessJsonParseError,
    match: sub(' in JSON at position '),
    note: 'V8 JSON.parse SyntaxError carrying a byte offset.',
  },
  {
    code: AgentRuntimeErrorType.HarnessJsonParseError,
    match: sub('Unexpected end of JSON input'),
    note: 'V8 JSON.parse SyntaxError on a truncated payload (no offset).',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // AgentRuntimeError — harness-side JS runtime crashes (V8 TypeError /
  // RangeError). Our bugs, not upstream provider errors, so they stay LAST: a
  // more specific provider/harness pattern above wins first, and only genuine
  // bare crashes fall through to here.
  // ─────────────────────────────────────────────────────────────────────────
  { code: AgentRuntimeErrorType.AgentRuntimeError, match: sub('is not a function') },
  { code: AgentRuntimeErrorType.AgentRuntimeError, match: sub('Cannot read properties of') },
  { code: AgentRuntimeErrorType.AgentRuntimeError, match: sub('Maximum call stack size exceeded') },
  {
    code: AgentRuntimeErrorType.AgentRuntimeError,
    match: sub('[object Object]'),
    note: 'harness stringified an error object instead of extracting its message',
  },
];
