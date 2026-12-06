import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ToolExecutionService } from './index';

const flags = vi.hoisted(() => vi.fn());
vi.mock('@/server/featureFlags', () => ({ getServerFeatureFlagsStateFromRuntimeConfig: flags }));

beforeEach(() => {
  flags.mockReset().mockResolvedValue({ isLegalDemo: true });
});

describe('Evidentia execution policy', () => {
  const makeService = () => {
    const execute = vi.fn().mockResolvedValue({ content: 'source text', success: true });
    const service = new ToolExecutionService({
      builtinToolsExecutor: { execute } as any,
      mcpService: {} as any,
    });
    return { execute, service };
  };
  it.each([
    ['lobe-local-system', 'runCommand', 'builtin'],
    ['lobe-knowledge-base', 'createDocument', 'builtin'],
    ['lobe-knowledge-base', 'readKnowledge', 'mcp'],
    ['lobe-agent', 'callSubAgent', 'builtin'],
  ])('blocks %s:%s before invoking an executor', async (identifier, apiName, type) => {
    const { service, execute } = makeService();
    const result = await service.executeTool(
      { identifier, apiName, type, arguments: '{}', id: 'call-1' } as any,
      { toolManifestMap: {} },
    );
    expect(result.success).toBe(false);
    expect(execute).not.toHaveBeenCalled();
  });
  it('preserves read access and the normal profile behavior', async () => {
    const { service, execute } = makeService();
    const call = {
      identifier: 'lobe-knowledge-base',
      apiName: 'readKnowledge',
      type: 'builtin',
      arguments: '{}',
      id: 'call-1',
    } as const;
    expect((await service.executeTool(call, { toolManifestMap: {} })).success).toBe(true);
    flags.mockResolvedValue({ isLegalDemo: false });
    await service.executeTool({ ...call, apiName: 'createDocument' }, { toolManifestMap: {} });
    expect(execute).toHaveBeenCalledTimes(2);
  });
  it('does not execute when policy loading fails', async () => {
    flags.mockRejectedValue(new Error('Policy unavailable'));
    const { service, execute } = makeService();
    await expect(
      service.executeTool(
        {
          identifier: 'lobe-knowledge-base',
          apiName: 'readKnowledge',
          type: 'builtin',
          arguments: '{}',
          id: 'call-1',
        },
        { toolManifestMap: {} },
      ),
    ).rejects.toThrow('Policy unavailable');
    expect(execute).not.toHaveBeenCalled();
  });
});
