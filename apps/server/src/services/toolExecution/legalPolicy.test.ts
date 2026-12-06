import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ToolExecutionService } from './index';

const flags = vi.hoisted(() => vi.fn());
vi.mock('@/server/featureFlags', () => ({ getServerFeatureFlagsStateFromRuntimeConfig: flags }));

beforeEach(() => {
  flags.mockReset().mockResolvedValue({});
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
  it('preserves read access regardless of runtime configuration', async () => {
    flags.mockRejectedValue(new Error('Configuration unavailable'));
    const { service, execute } = makeService();
    const result = await service.executeTool(
      {
        identifier: 'lobe-knowledge-base',
        apiName: 'readKnowledge',
        type: 'builtin',
        arguments: '{}',
        id: 'read',
      },
      { toolManifestMap: {} },
    );
    expect(result.success).toBe(true);
    expect(execute).toHaveBeenCalledOnce();
    expect(flags).not.toHaveBeenCalled();
  });
});
