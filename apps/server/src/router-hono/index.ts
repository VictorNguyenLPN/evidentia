import type { Context } from 'hono';
import { Hono } from 'hono';

import { app as acceptanceReview } from './acceptance-review';
import { app as device } from './device';

const app = new Hono();
const disableExcludedDeviceRoutes = process.env.DISABLE_EXCLUDED_DEVICE_ROUTES === '1';

const fetchWith = async (
  c: Context,
  importer: () => Promise<{
    default: { fetch: (request: Request) => Promise<Response> | Response };
  }>,
) => (await importer()).default.fetch(c.req.raw);

app.get('/health', (c) =>
  c.json({
    ok: true,
    service: '@lobechat/server',
  }),
);

app.all('/api/agent', (c) =>
  fetchWith(c, () => import('./agent').then((m) => ({ default: m.app }))),
);
app.all('/api/agent/*', (c) =>
  fetchWith(c, () => import('./agent').then((m) => ({ default: m.app }))),
);
if (!disableExcludedDeviceRoutes) {
  app.all('/api/acceptance-review/*', (c) => acceptanceReview.fetch(c.req.raw));
  app.all('/api/device/managed/*', (c) => device.fetch(c.req.raw));
}
app.all('/api/workflows', (c) =>
  fetchWith(c, () => import('./workflows').then((m) => ({ default: m.app }))),
);
app.all('/api/workflows/*', (c) =>
  fetchWith(c, () => import('./workflows').then((m) => ({ default: m.app }))),
);

export { app };
