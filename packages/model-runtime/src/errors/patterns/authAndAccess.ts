import { AgentRuntimeErrorType } from '@lobechat/types';

import type { ErrorPattern } from './types';
import { sub } from './utils';

export const INVALID_CREDENTIALS_PATTERNS: ErrorPattern[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // InvalidVertexCredentials
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.InvalidVertexCredentials,
    match: sub('Authentication is not set up. Please provide either a project and location'),
    note: '@google/genai Vertex setup error: missing project/location or ADC credentials.',
    provider: 'vertexai',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // InvalidProviderAPIKey
  // ─────────────────────────────────────────────────────────────────────────
  { code: AgentRuntimeErrorType.InvalidProviderAPIKey, match: sub('Invalid token (request id:') },
  { code: AgentRuntimeErrorType.InvalidProviderAPIKey, match: sub('您多次使用无效令牌') },
  {
    code: AgentRuntimeErrorType.InvalidProviderAPIKey,
    match: sub('You have used invalid tokens multiple times, please wait'),
  },
  {
    code: AgentRuntimeErrorType.InvalidProviderAPIKey,
    match: sub('auth_unavailable: no auth available'),
    note: 'cliproxyapi credential removed',
  },
  {
    code: AgentRuntimeErrorType.InvalidProviderAPIKey,
    match: sub('API key was reported as leaked'),
  },
  {
    code: AgentRuntimeErrorType.InvalidProviderAPIKey,
    match: sub('API key expired. Please renew the API key'),
  },
  { code: AgentRuntimeErrorType.InvalidProviderAPIKey, match: sub('API key is disabled.') },
  {
    code: AgentRuntimeErrorType.InvalidProviderAPIKey,
    match: sub('This API key has been suspended.'),
  },
  {
    code: AgentRuntimeErrorType.InvalidProviderAPIKey,
    match: sub('API Key not found. Please pass a valid API key'),
  },
  { code: AgentRuntimeErrorType.InvalidProviderAPIKey, match: sub('this key is not enabled') },
  {
    code: AgentRuntimeErrorType.InvalidProviderAPIKey,
    match: sub('invalid_api_key', { caseInsensitive: true }),
  },
  {
    code: AgentRuntimeErrorType.InvalidProviderAPIKey,
    match: sub('invalidapikey', { caseInsensitive: true }),
  },
  {
    code: AgentRuntimeErrorType.InvalidProviderAPIKey,
    match: sub('No active credentials for provider'),
  },

  {
    code: AgentRuntimeErrorType.InvalidProviderAPIKey,
    match: sub('bound service account is deleted or disabled'),
  },

  // Harvested from the 2026-09 production residue.
  {
    code: AgentRuntimeErrorType.InvalidProviderAPIKey,
    match: sub('Request had invalid authentication credentials'),
    note: 'Google: expected OAuth2 token / valid key',
  },
  {
    code: AgentRuntimeErrorType.InvalidProviderAPIKey,
    match: sub('API key 已过期'),
    note: 'relay: key expired (Chinese)',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // InvalidGithubToken / InvalidGithubCopilotToken
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.InvalidGithubToken,
    match: sub('Invalid GitHub Personal Access Token'),
  },
  {
    code: AgentRuntimeErrorType.InvalidGithubCopilotToken,
    match: sub('No GitHub Copilot subscription or access denied'),
  },

  // ─────────────────────────────────────────────────────────────────────────
  // InvalidBedrockCredentials
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.InvalidBedrockCredentials,
    match: sub('The request signature we calculated does not match'),
    note: 'AWS SigV4 mismatch',
  },
];

export const PERMISSION_AND_ACCOUNT_PATTERNS: ErrorPattern[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // PermissionDenied
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.PermissionDenied,
    match: sub('Your project has been denied access'),
  },
  { code: AgentRuntimeErrorType.PermissionDenied, match: sub('This token has no access to model') },
  { code: AgentRuntimeErrorType.PermissionDenied, match: sub('该令牌无权访问模型') },
  { code: AgentRuntimeErrorType.PermissionDenied, match: sub('您的 IP 不在令牌允许访问的列表中') },
  { code: AgentRuntimeErrorType.PermissionDenied, match: sub('User has been banned') },
  {
    code: AgentRuntimeErrorType.PermissionDenied,
    match: sub('Only Codex clients can use this group'),
    note: 'proxy restricts the group to Codex clients',
  },
  { code: AgentRuntimeErrorType.PermissionDenied, match: sub('not available for trial users') },
  { code: AgentRuntimeErrorType.PermissionDenied, match: sub('403 Forbidden') },
  { code: AgentRuntimeErrorType.PermissionDenied, match: sub('403 | Forbidden') },
  {
    code: AgentRuntimeErrorType.PermissionDenied,
    match: sub('You have no permission to access this resource'),
  },
  {
    code: AgentRuntimeErrorType.PermissionDenied,
    match: sub('Access denied due to Virtual Network'),
  },
  { code: AgentRuntimeErrorType.PermissionDenied, match: sub('does not allow the current client') },

  // Harvested from the 2026-09 production residue.
  {
    code: AgentRuntimeErrorType.PermissionDenied,
    match: sub('Permission denied: Consumer '),
    note: 'Google: api_key consumer suspended. Scoped to the consumer wording so `account has been suspended` still reaches AccountDeactivated below.',
  },
  {
    code: AgentRuntimeErrorType.PermissionDenied,
    match: sub('Access to model denied'),
    note: 'qwen / bailian: account not eligible for the model',
  },
  {
    code: AgentRuntimeErrorType.PermissionDenied,
    match: sub('requires explicit opt in'),
    note: 'region-hosted model needs an explicit account opt-in',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // AccountDeactivated
  // ─────────────────────────────────────────────────────────────────────────
  {
    code: AgentRuntimeErrorType.AccountDeactivated,
    match: sub('account has been deactivated', { caseInsensitive: true }),
  },
  {
    code: AgentRuntimeErrorType.AccountDeactivated,
    match: sub('account has been suspended', { caseInsensitive: true }),
  },
  {
    code: AgentRuntimeErrorType.AccountDeactivated,
    match: sub('account has been disabled', { caseInsensitive: true }),
  },
  {
    code: AgentRuntimeErrorType.AccountDeactivated,
    match: sub('account is disabled', { caseInsensitive: true }),
  },
];
