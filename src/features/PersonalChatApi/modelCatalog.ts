import {
  AnthropicProviderCard,
  GoogleProviderCard,
  GroqProviderCard,
  OpenAIProviderCard,
  OpenRouterProviderCard,
} from 'model-bank/modelProviders';

import type { PersonalChatProvider } from '@/const/personalChatApi';
import { getPersonalBuiltinCatalog } from '@/const/personalModelCatalog';

export const personalProviderCards = {
  anthropic: AnthropicProviderCard,
  google: GoogleProviderCard,
  groq: GroqProviderCard,
  openai: OpenAIProviderCard,
  openrouter: OpenRouterProviderCard,
} satisfies Record<PersonalChatProvider, typeof OpenAIProviderCard>;

export const getPersonalBuiltinModels = (provider: PersonalChatProvider) =>
  getPersonalBuiltinCatalog(provider).filter((model) => model.type === 'chat');
