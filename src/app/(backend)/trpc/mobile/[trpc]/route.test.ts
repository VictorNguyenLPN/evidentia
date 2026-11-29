// @vitest-environment node
import type { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET, POST } from './route';

const mocks = vi.hoisted(() => ({
  createLambdaContext: vi.fn(async () => ({})),
  createResponseMeta: vi.fn(),
  createTRPCErrorLogger: vi.fn(() => vi.fn()),
  fetchRequestHandler: vi.fn(async () => Response.json({ ok: true })),
  prepareRequestForTRPC: vi.fn((request: Request) => request),
}));

vi.mock('@trpc/server/adapters/fetch', () => ({
  fetchRequestHandler: mocks.fetchRequestHandler,
}));

vi.mock('@/libs/trpc/lambda/context', () => ({
  createLambdaContext: mocks.createLambdaContext,
}));

vi.mock('@/libs/trpc/utils/errorLogger', () => ({
  createTRPCErrorLogger: mocks.createTRPCErrorLogger,
}));

vi.mock('@/libs/trpc/utils/request-adapter', () => ({
  prepareRequestForTRPC: mocks.prepareRequestForTRPC,
}));

vi.mock('@/libs/trpc/utils/responseMeta', () => ({
  createResponseMeta: mocks.createResponseMeta,
}));

vi.mock('@/server/routers/mobile', () => ({
  mobileRouter: {},
}));

const originalDisableMobileTrpc = process.env.DISABLE_MOBILE_TRPC;

describe('/trpc/mobile/[trpc] route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchRequestHandler.mockResolvedValue(Response.json({ ok: true }));
    delete process.env.DISABLE_MOBILE_TRPC;
  });

  afterEach(() => {
    if (originalDisableMobileTrpc === undefined) {
      delete process.env.DISABLE_MOBILE_TRPC;
    } else {
      process.env.DISABLE_MOBILE_TRPC = originalDisableMobileTrpc;
    }
  });

  it('returns 404 for GET and POST without invoking tRPC handler when DISABLE_MOBILE_TRPC=1', async () => {
    process.env.DISABLE_MOBILE_TRPC = '1';

    const getRes = await GET(new Request('http://localhost/trpc/mobile/test') as NextRequest);
    const postRes = await POST(
      new Request('http://localhost/trpc/mobile/test', {
        body: '{}',
        method: 'POST',
      }) as NextRequest,
    );

    expect(getRes.status).toBe(404);
    expect(postRes.status).toBe(404);
    expect(mocks.prepareRequestForTRPC).not.toHaveBeenCalled();
    expect(mocks.fetchRequestHandler).not.toHaveBeenCalled();
  });

  it('delegates GET to fetchRequestHandler when DISABLE_MOBILE_TRPC is unset', async () => {
    const request = new Request('http://localhost/trpc/mobile/test') as NextRequest;

    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(mocks.prepareRequestForTRPC).toHaveBeenCalledWith(request);
    expect(mocks.fetchRequestHandler).toHaveBeenCalledTimes(1);
  });
});
