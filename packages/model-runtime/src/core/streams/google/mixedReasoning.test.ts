import type { GenerateContentResponse } from '@google/genai';
import { describe, expect, it } from 'vitest';

import { createReadableStream, readStreamChunk } from '../utils';
import { GoogleGenerativeAIStream } from './index';

describe('Gemini reasoning summaries alongside tools', () => {
  it.each([
    {
      event: 'tool_calls',
      part: { functionCall: { args: { query: 'public law' }, name: 'lookup' } },
    },
    {
      event: 'grounding',
      groundingMetadata: {
        groundingChunks: [{ web: { title: 'Example', uri: 'https://example.com' } }],
      },
      part: { text: 'The answer' },
    },
  ])(
    'keeps the reasoning summary when a chunk also emits $event',
    async ({ event, groundingMetadata, part }) => {
      const stream = createReadableStream([
        {
          candidates: [
            {
              content: {
                parts: [{ text: 'Checking the source.', thought: true }, part],
                role: 'model',
              },
              groundingMetadata,
            },
          ],
        } as GenerateContentResponse,
      ]);

      const protocol = (await readStreamChunk(GoogleGenerativeAIStream(stream))).join('');
      expect(protocol).toContain('event: reasoning_part');
      expect(protocol).toContain('Checking the source.');
      expect(protocol).toContain(`event: ${event}`);
    },
  );
});
