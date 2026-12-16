// @vitest-environment node
import type { GenerateContentResponse } from '@google/genai';
import { RequestTrigger } from '@lobechat/types';
import { describe, expect, it, vi } from 'vitest';

import { LobeGoogleAI } from './index';

describe('Gemini chat reasoning summaries', () => {
  it.each([
    { expected: { includeThoughts: true }, model: 'gemini-3.1-flash-lite' },
    { model: 'gemini-3.1-flash-lite', vertex: true },
    { budget: 0, expected: { thinkingBudget: 0 }, model: 'gemini-3.1-flash-lite' },
    { model: 'gemini-3-pro-image-preview' },
  ])(
    'requests summaries when supported by the chat model and API (%j)',
    async ({ budget, expected, model, vertex }) => {
      const runtime = new LobeGoogleAI({ apiKey: 'test', isVertexAi: vertex });
      const stream = (async function* (): AsyncGenerator<GenerateContentResponse> {})();
      const generate = vi
        .spyOn(runtime['client'].models, 'generateContentStream')
        .mockResolvedValue(stream);

      await runtime.chat(
        { messages: [{ content: 'Hello', role: 'user' }], model, thinkingBudget: budget },
        { metadata: { trigger: RequestTrigger.Chat } },
      );

      expect(generate.mock.calls[0][0].config?.thinkingConfig).toEqual(expected);
    },
  );
});
