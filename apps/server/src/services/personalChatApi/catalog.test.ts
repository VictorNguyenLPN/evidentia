import { afterEach, expect, it, vi } from 'vitest';

import { fetchPersonalChatModels } from './catalog';

afterEach(() => vi.unstubAllGlobals());

it('verifies the key at the fixed endpoint and lists only supported chat models', async () => {
  const fetch = vi.fn().mockResolvedValue(
    Response.json({
      data: [{ id: 'gpt-4o' }, { id: 'text-embedding-3-small' }],
    }),
  );
  vi.stubGlobal('fetch', fetch);

  expect(await fetchPersonalChatModels('openai', 'test-key')).toEqual([
    expect.objectContaining({ id: 'gpt-4o' }),
  ]);
  expect(fetch).toHaveBeenCalledWith(
    'https://api.openai.com/v1/models',
    expect.objectContaining({
      headers: { Authorization: 'Bearer test-key' },
      redirect: 'error',
    }),
  );
});

it.each([
  {
    endpoint: 'https://api.groq.com/openai/v1/models',
    excluded: 'whisper-large-v3-turbo',
    model: 'openai/gpt-oss-20b',
    provider: 'groq',
  },
  {
    endpoint: 'https://openrouter.ai/api/v1/models/user',
    excluded: 'openai/text-embedding-3-small',
    model: 'anthropic/claude-haiku-5.5',
    provider: 'openrouter',
  },
] as const)(
  'loads the personal $provider chat catalogue with its API key',
  async ({ endpoint, excluded, model, provider }) => {
    const fetch = vi
      .fn()
      .mockResolvedValue(Response.json({ data: [{ id: model }, { id: excluded }] }));
    vi.stubGlobal('fetch', fetch);

    expect(await fetchPersonalChatModels(provider, 'fixture-key')).toEqual([
      expect.objectContaining({ id: model }),
    ]);
    expect(fetch).toHaveBeenCalledWith(
      endpoint,
      expect.objectContaining({
        headers: { Authorization: 'Bearer fixture-key' },
        redirect: 'error',
      }),
    );
  },
);

it('reports an invalid API key without exposing the vendor error body', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('test-key', { status: 401 })));
  await expect(fetchPersonalChatModels('openai', 'test-key')).rejects.toMatchObject({
    code: 'BAD_REQUEST',
    message: 'The provider rejected this API key.',
  });
});

it('rejects malformed success responses instead of treating them as an empty model list', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ unexpected: [] })));

  await expect(fetchPersonalChatModels('openai', 'test-key')).rejects.toMatchObject({
    code: 'BAD_GATEWAY',
  });
});
