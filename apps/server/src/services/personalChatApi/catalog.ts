import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import {
  PERSONAL_CHAT_ENDPOINTS,
  PERSONAL_CHAT_PROVIDER_IDS,
  type PersonalChatProvider,
} from '@/const/personalChatApi';
import { getPersonalBuiltinCatalog } from '@/const/personalModelCatalog';

export const providerSchema = z.enum(PERSONAL_CHAT_PROVIDER_IDS);
export const modelIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(150)
  .regex(/^[\w][\w.:-]*(?:\/[\w][\w.:-]*)*$/);
export const selectionSchema = z.object({
  model: modelIdSchema,
  provider: providerSchema,
});
export const modelSchema = z.object({ id: z.string().max(150), name: z.string().max(250) });
export const customModelSchema = z.object({
  id: modelIdSchema,
  name: z.string().trim().min(1).max(250),
});

const conventionalModels = z.object({ data: z.array(z.object({ id: z.string() })) });
const googleModels = z.object({
  models: z.array(z.object({ name: z.string(), supportedGenerationMethods: z.array(z.string()) })),
});

const chatModels = (provider: PersonalChatProvider) =>
  getPersonalBuiltinCatalog(provider).filter(({ type }) => type === 'chat');

export const isBuiltinPersonalModel = (provider: PersonalChatProvider, id: string) =>
  chatModels(provider).some((model) => model.id === id);

export const fetchPersonalChatModels = async (
  provider: PersonalChatProvider,
  apiKey: string,
  customModels: z.infer<typeof customModelSchema>[] = [],
) => {
  const endpoint = PERSONAL_CHAT_ENDPOINTS[provider];
  const bearer = { Authorization: `Bearer ${apiKey}` };
  const requests: Record<PersonalChatProvider, { headers: Record<string, string>; url: string }> = {
    anthropic: {
      headers: { 'anthropic-version': '2023-06-01', 'x-api-key': apiKey },
      url: `${endpoint}/v1/models?limit=100`,
    },
    google: {
      headers: { 'x-goog-api-key': apiKey },
      url: `${endpoint}/v1beta/models?pageSize=100`,
    },
    groq: { headers: bearer, url: `${endpoint}/models` },
    openai: { headers: bearer, url: `${endpoint}/models` },
    openrouter: { headers: bearer, url: `${endpoint}/models/user` },
  };
  const request = requests[provider];
  const response = await fetch(request.url, {
    headers: request.headers,
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (response?.status === 401 || response?.status === 403) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'The provider rejected this API key.' });
  }
  if (!response?.ok) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: 'Could not check the provider. Try again shortly.',
    });
  }

  const payload: unknown = await response.json().catch(() => null);
  const ids =
    provider === 'google'
      ? googleModels
          .safeParse(payload)
          .data?.models.filter(({ supportedGenerationMethods }) =>
            supportedGenerationMethods.includes('generateContent'),
          )
          .map(({ name }) => name.replace(/^models\//, ''))
      : conventionalModels.safeParse(payload).data?.data.map(({ id }) => id);
  if (!ids) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: 'The provider did not return a valid model list. Try again shortly.',
    });
  }
  const available = new Set(ids);
  return [
    ...chatModels(provider)
      .filter(({ id }) => available.has(id))
      .map(({ displayName, id }) => ({ id, name: displayName ?? id })),
    ...customModels.filter(({ id }) => available.has(id)),
  ];
};
