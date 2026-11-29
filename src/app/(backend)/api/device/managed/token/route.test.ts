// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from './route';

const mocks = vi.hoisted(() => ({
  appFetch: vi.fn(async () => Response.json({ ok: true })),
  toPlainRequest: vi.fn((request: Request) => request),
}));

vi.mock('@/server/router-hono/device', () => ({
  default: {
    fetch: mocks.appFetch,
  },
}));

vi.mock('@/libs/next/plainRequest', () => ({
  toPlainRequest: mocks.toPlainRequest,
}));

const originalDisableExcludedDeviceRoutes = process.env.DISABLE_EXCLUDED_DEVICE_ROUTES;

describe('/api/device/managed/token route', () => {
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

  it('returns 404 without calling device app when DISABLE_EXCLUDED_DEVICE_ROUTES=1', async () => {
    process.env.DISABLE_EXCLUDED_DEVICE_ROUTES = '1';

    const response = await POST(
      new Request('http://localhost/api/device/managed/token', { body: '{}', method: 'POST' }),
    );

    expect(response.status).toBe(404);
    expect(mocks.toPlainRequest).not.toHaveBeenCalled();
    expect(mocks.appFetch).not.toHaveBeenCalled();
  });

  it('delegates to device app when DISABLE_EXCLUDED_DEVICE_ROUTES is unset', async () => {
    const request = new Request('http://localhost/api/device/managed/token', {
      body: '{}',
      method: 'POST',
    });

    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(mocks.toPlainRequest).toHaveBeenCalledWith(request);
    expect(mocks.appFetch).toHaveBeenCalledTimes(1);
  });
});
