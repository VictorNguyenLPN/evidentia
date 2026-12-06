// @vitest-environment node
import { SdkErrorCode, SdkHttpError } from '@modelcontextprotocol/client';
import { TRPCError } from '@trpc/server';
import { describe, expect, it, vi } from 'vitest';

import { MCP_SSRF_BLOCKED_MESSAGE } from '@/libs/mcp/ssrf';
import { createMCPError } from '@/libs/mcp/types';
import type * as ServerFeatureFlags from '@/server/featureFlags';

import { ToolExecutionService } from './index';

vi.mock('@/server/featureFlags', async (importOriginal) => ({
  ...(await importOriginal<typeof ServerFeatureFlags>()),
  getServerFeatureFlagsStateFromRuntimeConfig: vi.fn().mockResolvedValue({}),
}));

describe('MCP authorization failures', () => {
  const mcpPayload = {
    apiName: 'xmind_whoami',
    arguments: '{}',
    id: 'tool-call-auth',
    identifier: 'xmind-mcp',
    type: 'mcp',
  } as any;

  const unauthorized = () =>
    new TRPCError({
      cause: new SdkHttpError(
        SdkErrorCode.ClientHttpNotImplemented,
        'Error POSTing to endpoint: {"error":"Unauthorized: Invalid or expired token"}',
        { status: 401 },
      ),
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Error POSTing to endpoint: {"error":"Unauthorized: Invalid or expired token"}',
    });

  const run = (over: Record<string, unknown> = {}, error: unknown = unauthorized()) => {
    const service = new ToolExecutionService({
      builtinToolsExecutor: { execute: vi.fn() } as any,
      mcpService: { callTool: vi.fn().mockRejectedValue(error) } as any,
    });
    return service.executeTool(mcpPayload, {
      toolManifestMap: {
        'xmind-mcp': {
          mcpParams: { name: 'xmind-mcp', type: 'http', url: 'https://app.xmind.com/api/mcp' },
        },
      },
      userId: 'creator-1',
      ...over,
    } as any);
  };

  it('tells the model a Share visitor cannot repair the creator connection', async () => {
    const result = await run({ agentShareVisitor: { shareId: 'share-1' } });

    expect(result.success).toBe(false);
    expect(result.content).toContain("set up on this agent creator's side");
    expect(result.content).toContain('do not ask them to sign in, authorize, or reconnect');
    expect(result.error).toMatchObject({ code: 'UNAUTHORIZED', kind: 'stop' });
  });

  it('asks the owner to reconnect outside Share', async () => {
    const result = await run();

    expect(result.content).toContain('reconnect');
    expect(result.content).not.toContain("agent's creator");
    expect(result.error).toMatchObject({ code: 'UNAUTHORIZED', kind: 'stop' });
  });

  it('keeps reconnect guidance when normalized upstream auth is returned as 403', async () => {
    const result = await run(
      {},
      new TRPCError({
        code: 'FORBIDDEN',
        cause: createMCPError('AUTHORIZATION_ERROR', 'MCP authorization failed'),
      }),
    );
    expect(result.success).toBe(false);
    expect(result.content).toContain("reconnect 'xmind-mcp'");
    expect(result.error).toMatchObject({ code: 'UNAUTHORIZED', kind: 'stop' });
  });

  it('preserves a failed MCP result for the card and the parent reply', async () => {
    const service = new ToolExecutionService({
      builtinToolsExecutor: { execute: vi.fn() } as any,
      mcpService: {
        callTool: vi.fn().mockResolvedValue({
          content: 'Additional input is unsupported',
          state: {
            isError: true,
            content: [{ type: 'text', text: 'Additional input is unsupported' }],
          },
          success: false,
        }),
      } as any,
    });
    const result = await service.executeTool(mcpPayload, {
      toolManifestMap: {
        'xmind-mcp': {
          mcpParams: { name: 'xmind-mcp', type: 'http', url: 'https://example.com/mcp' },
        },
      },
      userId: 'creator-1',
    } as any);
    expect(result.success).toBe(false);
    expect(result.content).toContain('Additional input is unsupported');
    expect(result.error).toMatchObject({
      code: 'MCP_TOOL_ERROR',
      message: 'Additional input is unsupported',
    });
  });

  it('reports an SSRF-refused MCP server address with its own stop code', async () => {
    const blocked = createMCPError('SSRF_BLOCKED', MCP_SSRF_BLOCKED_MESSAGE);
    const result = await run(
      {},
      new TRPCError({ cause: blocked, code: 'FORBIDDEN', message: blocked.message }),
    );

    expect(result.success).toBe(false);
    expect(result.content).toBe(MCP_SSRF_BLOCKED_MESSAGE);
    expect(result.content).toContain('SSRF_ALLOW_PRIVATE_IP_ADDRESS');
    expect(result.error).toMatchObject({
      code: 'MCP_SSRF_BLOCKED',
      kind: 'stop',
      message: MCP_SSRF_BLOCKED_MESSAGE,
    });
  });

  it('stops ambiguous MCP failures without replaying a remote side effect', async () => {
    const result = await run(
      { agentShareVisitor: { shareId: 'share-1' } },
      new TRPCError({
        cause: new SdkHttpError(SdkErrorCode.ClientHttpNotImplemented, 'boom', { status: 500 }),
        code: 'INTERNAL_SERVER_ERROR',
        message: 'boom',
      }),
    );

    expect(result.content).toBe('boom');
    expect(result.error).toMatchObject({ code: 'MCP_EXECUTION_ERROR', kind: 'stop' });
  });
});

// Exercise shared transport internals; the fixed product gate has separate policy regressions.
vi.mock('@/const/legalPolicy', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  isLegalToolAllowed: () => true,
}));
