import type { EVIDENTIA_SERVICE_MODEL_ROLES } from '@lobechat/types';

export const PERSONAL_CHAT_PROVIDERS = {
  anthropic: 'Anthropic',
  google: 'Google Gemini',
  groq: 'Groq',
  openai: 'OpenAI',
  openrouter: 'OpenRouter',
} as const;
export const PERSONAL_CHAT_ENDPOINTS = {
  anthropic: 'https://api.anthropic.com',
  google: 'https://generativelanguage.googleapis.com',
  groq: 'https://api.groq.com/openai/v1',
  openai: 'https://api.openai.com/v1',
  openrouter: 'https://openrouter.ai/api/v1',
} satisfies Record<PersonalChatProvider, string>;

export type PersonalChatProvider = keyof typeof PERSONAL_CHAT_PROVIDERS;
export const PERSONAL_CHAT_PROVIDER_IDS = Object.keys(
  PERSONAL_CHAT_PROVIDERS,
) as PersonalChatProvider[];
export type ChatApiSource = 'system' | 'personal';
export interface PersonalChatSelection {
  model: string;
  provider: PersonalChatProvider;
}
export type PersonalModelRole = (typeof EVIDENTIA_SERVICE_MODEL_ROLES)[number];
export type PersonalTaskRole = Exclude<PersonalModelRole, 'llm'>;

export const PERSONAL_PROVIDERS_PATH = '/settings/provider';

export const isPersonalChatProvider = (value?: string): value is PersonalChatProvider =>
  !!value && Object.hasOwn(PERSONAL_CHAT_PROVIDERS, value);

export const PERSONAL_CHAT_API_ID = 'evidentia-personal-chat';
export const PERSONAL_CHAT_ROUTE_PREFIX = `${PERSONAL_CHAT_API_ID}:`;
export const isPersonalChatRoute = (provider: string) =>
  provider.startsWith(PERSONAL_CHAT_ROUTE_PREFIX);
export const isPersonalChatScope = (scope?: string | null) =>
  !scope || scope === 'main' || scope === 'thread';

export const personalChatModelPin = (
  value?: {
    model?: string | null;
    provider?: string | null;
  } | null,
) =>
  value?.model && value.provider && isPersonalChatRoute(value.provider)
    ? { model: value.model, provider: value.provider }
    : null;
