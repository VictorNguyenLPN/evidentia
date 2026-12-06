import { expect, it, vi } from 'vitest';

import { ServerToolTransport } from './ServerToolTransport';

const flags = vi.hoisted(() => vi.fn().mockRejectedValue(new Error('Unavailable')));
vi.mock('@/server/featureFlags', () => ({ getServerFeatureFlagsStateFromRuntimeConfig: flags }));

it.each([
  ['lobe-local-system', 'runCommand', 'builtin'],
  ['lobe-knowledge-base', 'createDocument', 'builtin'],
  ['lobe-knowledge-base', 'readKnowledge', 'mcp'],
  ['lobe-agent', 'callSubAgent', 'builtin'],
])(
  'rejects %s:%s before reading run context or deployment overrides',
  async (identifier, apiName, type) => {
    const transport = new ServerToolTransport({} as never);
    await expect(
      transport.run({ identifier, apiName, type, arguments: '{}', id: 'old-call' }, {} as never),
    ).rejects.toThrow('This tool is unavailable in Evidentia.');
    expect(flags).not.toHaveBeenCalled();
  },
);
