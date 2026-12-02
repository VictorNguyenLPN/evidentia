import { AgentRuntimeErrorType } from '@lobechat/types';

import type { ErrorPattern } from './types';
import { sub } from './utils';

export const CAPABILITY_NOT_SUPPORTED_PATTERNS: ErrorPattern[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // CapabilityNotSupported
  // ─────────────────────────────────────────────────────────────────────────
  { code: AgentRuntimeErrorType.CapabilityNotSupported, match: sub('not implemented') },
  {
    code: AgentRuntimeErrorType.CapabilityNotSupported,
    match: sub('Image inference is not supported on this endpoint'),
  },
  { code: AgentRuntimeErrorType.CapabilityNotSupported, match: sub('不支持SSE调用方式') },
  { code: AgentRuntimeErrorType.CapabilityNotSupported, match: sub('The model is not a VLM') },
  { code: AgentRuntimeErrorType.CapabilityNotSupported, match: sub('is not a multimodal model') },
  {
    code: AgentRuntimeErrorType.CapabilityNotSupported,
    match: sub('Function call is not supported for this model'),
  },
  {
    code: AgentRuntimeErrorType.CapabilityNotSupported,
    match: sub('`tool calling` is not supported with this model'),
  },
  {
    code: AgentRuntimeErrorType.CapabilityNotSupported,
    match: sub('This model does not support assistant message prefill'),
  },
  {
    code: AgentRuntimeErrorType.CapabilityNotSupported,
    match: sub('Tools are only supported on chat models'),
  },
  {
    code: AgentRuntimeErrorType.CapabilityNotSupported,
    match: sub('Only google search tool and maps imagery grounding tool is supported'),
  },
  {
    code: AgentRuntimeErrorType.CapabilityNotSupported,
    match: sub('--enable-auto-tool-choice and --tool-call-parser to be set'),
    note: 'self-hosted vLLM missing tool-call flags',
  },
  {
    code: AgentRuntimeErrorType.CapabilityNotSupported,
    match: sub('does not support tool calling.'),
  },
  {
    code: AgentRuntimeErrorType.CapabilityNotSupported,
    match: sub('The model rejected this request. It may not support the input you sent'),
  },

  {
    code: AgentRuntimeErrorType.CapabilityNotSupported,
    match: sub('only available through the Batch API'),
  },
  {
    code: AgentRuntimeErrorType.CapabilityNotSupported,
    match: sub('不支持请求中的能力'),
    note: 'Chinese aggregators reject unsupported image / PDF / tools / thinking capabilities.',
  },

  // Harvested from the 2026-09 production residue.
  {
    code: AgentRuntimeErrorType.CapabilityNotSupported,
    match: sub('does not support tools'),
  },
  {
    code: AgentRuntimeErrorType.CapabilityNotSupported,
    match: sub('does not support the coding plan feature'),
    note: 'volcengine coding-plan model mismatch',
  },
  {
    code: AgentRuntimeErrorType.CapabilityNotSupported,
    match: sub('Reasoning is mandatory for this endpoint'),
    note: 'OpenRouter reasoning-only endpoint',
  },
];

export const CONTENT_MODERATION_PATTERNS: ErrorPattern[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // ContentModeration
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.ContentModeration,
    match: sub('violation of provider Terms Of Service'),
  },
  {
    code: AgentRuntimeErrorType.ContentModeration,
    match: sub('Content violates usage guidelines'),
  },
  { code: AgentRuntimeErrorType.ContentModeration, match: sub('Attention Required! | Cloudflare') },
  { code: AgentRuntimeErrorType.ContentModeration, match: sub('Sorry, you have been blocked') },
  { code: AgentRuntimeErrorType.ContentModeration, match: sub('抱歉，您所输入的内容含有违规信息') },
  {
    code: AgentRuntimeErrorType.ContentModeration,
    match: sub('Content Exists Risk'),
    note: 'DeepSeek',
  },
  {
    code: AgentRuntimeErrorType.ContentModeration,
    match: sub('Input data may contain inappropriate content'),
  },
  {
    code: AgentRuntimeErrorType.ContentModeration,
    match: sub('Your request contains prohibited content'),
    note: 'Anthropic',
  },
  {
    code: AgentRuntimeErrorType.ContentModeration,
    match: sub('DataInspectionFailed: Input text data may contain inappropriate content'),
    note: 'Aliyun',
  },
  {
    code: AgentRuntimeErrorType.ContentModeration,
    match: sub('This content was flagged for possible cybersecurity risk'),
    note: 'OpenAI Trusted Access',
  },
  {
    code: AgentRuntimeErrorType.ContentModeration,
    match: sub('output new_sensitive (1027)'),
    note: 'MiniMax',
  },
  { code: AgentRuntimeErrorType.ContentModeration, match: sub('sensitive_words_detected') },
  { code: AgentRuntimeErrorType.ContentModeration, match: sub('sensitive words detected') },
  { code: AgentRuntimeErrorType.ContentModeration, match: sub('请勿发送探测请求') },
  {
    code: AgentRuntimeErrorType.ContentModeration,
    match: sub('Output data may contain inappropriate content'),
    note: 'sensenova output-side',
  },

  {
    code: AgentRuntimeErrorType.ContentModeration,
    match: sub('data_inspection_failed'),
    note: 'Alibaba/Qwen content-safety rejection, delivered as a JSON error code.',
  },

  // Harvested from the 2026-09 production residue.
  {
    code: AgentRuntimeErrorType.ContentModeration,
    match: sub('rejected by content moderation'),
  },
];

export const REQUEST_LIMIT_PATTERNS: ErrorPattern[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // RequestBodyTooLarge — serialized request exceeded an upstream body limit
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.RequestBodyTooLarge,
    match: { kind: 'regex', value: /failed to buffer (?:the )?request body/i },
    note: 'Observed from DeepSeek Anthropic-compatible HTTP 413 responses.',
  },
  {
    code: AgentRuntimeErrorType.RequestBodyTooLarge,
    match: sub('Request body too large for', { caseInsensitive: true }),
  },
  {
    code: AgentRuntimeErrorType.RequestBodyTooLarge,
    match: sub('413 Request Entity Too Large', { caseInsensitive: true }),
  },

  // ─────────────────────────────────────────────────────────────────────────
  // ExceededImageLimit — per-request image count limit of a channel.
  // Match only the fixed wording, never the count: the cap differs by model
  // and has changed over time, so the number in the message is not stable.
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.ExceededImageLimit,
    match: sub('Exceeded maximum number of images', { caseInsensitive: true }),
    note: 'Azure OpenAI Responses API: "Exceeded maximum number of images (<limit>) allowed in the request."',
  },
  {
    code: AgentRuntimeErrorType.ExceededImageLimit,
    match: sub('Too many images in request', { caseInsensitive: true }),
    note: 'Azure OpenAI Chat Completions: "Too many images in request: <count>, maximum allowed: <limit>."',
  },
];

export const INVALID_REQUEST_FORMAT_PATTERNS: ErrorPattern[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // InvalidRequestFormat — provider rejected as malformed
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('text content blocks must be non-empty'),
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub("'tools' : maximum number of items"),
  },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('无效的请求') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('未正常接收到prompt参数') },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('image URLs are not currently supported'),
    note: 'Ollama cloud requires base64',
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('Expecting property name enclosed in double quotes'),
  },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('Expecting value:') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub("Expecting ',' delimiter:") },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('Unterminated string starting at'),
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('Expected string, received null'),
    note: 'Zod: model returned null in tool call',
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('parameter of the code model must be in JSON format'),
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub("Invalid value: ''. Supported values are: 'apply_patch_call'"),
    note: 'non-spec-compliant openai-compat proxy',
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub("'/required': got null, want array"),
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('Last message must be from user'),
    note: 'Jina embeddings chat-format mismatch',
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('function call turn comes immediately after a user turn'),
    note: 'Gemini tool-call ordering',
  },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('Invalid image URL: ') },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('model should be in provider/model format'),
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('AiError: AiError: Invalid input'),
    note: 'Cloudflare AI Workers opaque validation',
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('Unsupported parameter: safety_identifier'),
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('(type=extra_forbidden)'),
    note: 'strict pydantic proxies reject extra fields',
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('invalid function arguments json string'),
    note: 'MiniMax 2013',
  },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('fail to decode image config') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('图片输入格式/解析错误') },
  // Gemini schema bridge bugs from third-party openai-compat proxies that forward
  // `parameters` without converting JSON Schema → Google Schema. Upstream proxy
  // bugs, not harness bugs.
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('For schema with properties, schema type should be OBJECT'),
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('specified incorrect schema type field'),
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub("didn't specify the schema type field"),
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('Proto field is not repeating, cannot start list'),
  },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('Unknown name "definitions"') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub("function_response.response' (") },
  // Malformed-request rejections harvested from the UpstreamHttpError fallback
  // bucket. Mix of upstream-proxy quirks and request-shape rejections; a few may
  // also surface harness request-building bugs (negative max_tokens, illegal
  // content-block type) — classifying keeps them visible under a precise code
  // instead of the bare HTTP fallback.
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('参数非法，取值范围') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('参数错误超过') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('Param Incorrect') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('tokenization failed') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('invalid image detail') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub("invalid 'parameters' schema") },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub("can't find closing '}'") },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('Unsupported parameter(s):') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('messages parameter is illegal') },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('GenerateContentRequest proto is invalid'),
    note: 'Gemini: malformed function_response / content in request',
  },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('max_tokens must be at least') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('Yêu cầu không hợp lệ') },
  // More malformed/oversized-request rejections harvested from the
  // UpstreamHttpError residue — provider-side validation + custom-proxy schema
  // bridges, all upstream-side.
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('allowed: adaptive, disabled') },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('invalid thinking: only type=enabled'),
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('Request contains an invalid argument'),
  },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub("Input should be 'enabled'") },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('参数非法。请检查文档') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('"code":"BAD_REQUEST') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('Field required') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('invalid image detail') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('field MaxTokens invalid') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('field ReasoningEffort invalid') },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('request validation errors') },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('function_declarations'),
    note: 'custom gemini proxies mangle tool schema; lobehub-native schema bug fixed in #14740',
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('error getting file type: failed to download file'),
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('failed to download or process media content', { caseInsensitive: true }),
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub('Unable to download the file. Please verify the URL and try again.'),
  },
  {
    code: AgentRuntimeErrorType.InvalidRequestFormat,
    match: sub(
      'The request is invalid for this endpoint. Check your model name, messages, tools, and parameters.',
    ),
  },
  { code: AgentRuntimeErrorType.InvalidRequestFormat, match: sub('422 status code (no body)') },
];

export const USER_CONFIG_ERROR_PATTERNS: ErrorPattern[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // UserConfigError
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.UserConfigError,
    match: sub('OPENAI_API_VERSION environment variable is missing'),
    note: 'Azure OpenAI missing api-version',
  },
  {
    code: AgentRuntimeErrorType.UserConfigError,
    match: sub('All providers have been ignored. To change your default ignored providers'),
    note: 'OpenRouter privacy settings',
  },
  {
    code: AgentRuntimeErrorType.UserConfigError,
    match: sub('OpenAI API is only accessible over HTTPS'),
  },
  {
    code: AgentRuntimeErrorType.UserConfigError,
    match: sub("endpoint 'v1/responses' not provided"),
    note: 'proxy missing Responses API',
  },
  {
    code: AgentRuntimeErrorType.UserConfigError,
    match: sub('Invalid URL (POST /v1/v1beta'),
    note: 'user pasted /v1/ prefix into Gemini config',
  },
  {
    code: AgentRuntimeErrorType.UserConfigError,
    match: sub('is not allowed for this virtual key'),
  },
  // Endpoint / base-URL misconfiguration: upstream returns a routing 404 for a
  // path the user's proxy config never exposed.
  { code: AgentRuntimeErrorType.UserConfigError, match: sub('page not found') },
  { code: AgentRuntimeErrorType.UserConfigError, match: sub('No route for that URI') },
  { code: AgentRuntimeErrorType.UserConfigError, match: sub('url.not_found') },
  {
    code: AgentRuntimeErrorType.UserConfigError,
    match: sub('OpenAIException - {"detail":"Not Found"}'),
  },

  // Harvested from the 2026-09 production residue.
  {
    code: AgentRuntimeErrorType.UserConfigError,
    match: sub('anthropic-workspace-id is required'),
  },
  {
    code: AgentRuntimeErrorType.UserConfigError,
    match: sub('This host has been retired'),
    note: 'upstream moved; user must repoint baseURL',
  },
  {
    code: AgentRuntimeErrorType.UserConfigError,
    match: sub('Replit AI Integrations is not configured'),
  },
  {
    code: AgentRuntimeErrorType.UserConfigError,
    match: sub('The product is not activated'),
    note: 'qwen: product not activated on the account',
  },
];
