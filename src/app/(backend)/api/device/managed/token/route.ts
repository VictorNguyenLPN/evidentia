import { toPlainRequest } from '@/libs/next/plainRequest';
import { app } from '@/server/router-hono/device';

export const runtime = 'nodejs';

export const POST = (request: Request) => {
  if (process.env.DISABLE_EXCLUDED_DEVICE_ROUTES === '1') {
    return new Response('Not Found', { status: 404 });
  }

  return app.fetch(toPlainRequest(request));
};
