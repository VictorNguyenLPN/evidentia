// @vitest-environment node
import { GoogleGenAI } from '@google/genai';
import { afterEach, expect, it, vi } from 'vitest';

import { LobeGoogleAI } from './index';

afterEach(() => vi.restoreAllMocks());

it('requests one vector per input in order at the requested dimensions', async () => {
  const client = new GoogleGenAI({ apiKey: 'local-test' });
  const first = Array.from({ length: 1024 }, () => 0.1);
  const second = Array.from({ length: 1024 }, () => 0.2);
  const embedContent = vi.spyOn(client.models, 'embedContent').mockResolvedValue({
    embeddings: [{ values: first }, { values: second }],
  });
  const runtime = new LobeGoogleAI({ apiKey: 'local-test', client });

  await expect(
    runtime.embeddings({
      dimensions: 1024,
      input: ['first', 'second'],
      model: 'gemini-embedding-2',
    }),
  ).resolves.toEqual([first, second]);
  expect(embedContent).toHaveBeenCalledExactlyOnceWith({
    config: expect.objectContaining({ outputDimensionality: 1024 }),
    contents: [
      { parts: [{ text: 'first' }], role: 'user' },
      { parts: [{ text: 'second' }], role: 'user' },
    ],
    model: 'gemini-embedding-2',
  });
});

it('fails before passing incomplete or incorrectly sized vectors to indexing', async () => {
  const client = new GoogleGenAI({ apiKey: 'local-test' });
  vi.spyOn(client.models, 'embedContent').mockResolvedValue({ embeddings: [{ values: [0.1] }] });
  const runtime = new LobeGoogleAI({ apiKey: 'local-test', client });

  await expect(
    runtime.embeddings({ dimensions: 1024, input: 'first', model: 'gemini-embedding-2' }),
  ).rejects.toMatchObject({ provider: 'google' });
});
