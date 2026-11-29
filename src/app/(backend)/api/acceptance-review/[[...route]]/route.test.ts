// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET, POST } from './route';

const mocks = vi.hoisted(() => ({
  appFetch: vi.fn(async () => Response.json({ ok: true })),
  toPlainRequest: vi.fn((request: Request) => request),
}));

vi.mock('@/server/router-hono/acceptance-review', () => ({
  default: {
    fetch: mocks.appFetch,
  },
}));

vi.mock('@/libs/next/plainRequest', () => ({
  toPlainRequest: mocks.toPlainRequest,
}));

const originalDisableExcludedDeviceRoutes = process.env.DISABLE_EXCLUDED_DEVICE_ROUTES;

describe('/api/acceptance-review/[[...route]] route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.appFetch.mockResolvedValue(Response.json({ ok: true }));
    delete process.env.DISABLE_EXCLUDED_DEVICE_ROUTES;
  });

  afterEach(() => {
    if (originalDisableExcludedDeviceRoutes === undefined) {
      delete process.env.DISABLE_EXCLUDED_DEVICE_ROUTES;
    } else {
      process.env.DISABLE_EXCLUDED_DEVICE_ROUTES = originalDisableExcludedDeviceRoutes;
    }
  });

  it('returns 404 for GET and POST without calling review app when DISABLE_EXCLUDED_DEVICE_ROUTES=1', async () => {
    process.env.DISABLE_EXCLUDED_DEVICE_ROUTES = '1';

    const getRes = await GET(new Request('http://localhost/api/acceptance-review/v1/session'));
    const postRes = await POST(
      new Request('http://localhost/api/acceptance-review/v1/comments', {
        body: '{}',
        method: 'POST',
      }),
    );

    expect(getRes.status).toBe(404);
    expect(postRes.status).toBe(404);
    expect(mocks.toPlainRequest).not.toHaveBeenCalled();
    expect(mocks.appFetch).not.toHaveBeenCalled();
  });

  it('delegates GET to review app when DISABLE_EXCLUDED_DEVICE_ROUTES is unset', async () => {
    const request = new Request('http://localhost/api/acceptance-review/v1/session');

    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(mocks.toPlainRequest).toHaveBeenCalledWith(request);
    expect(mocks.appFetch).toHaveBeenCalledTimes(1);
  });
});
