import { toPlainRequest } from '@/libs/next/plainRequest';
import { app } from '@/server/router-hono/acceptance-review';

export const maxDuration = 300;
export const runtime = 'nodejs';

const handler = (request: Request) => {
  if (process.env.DISABLE_EXCLUDED_DEVICE_ROUTES === '1') {
    return new Response('Not Found', { status: 404 });
  }

  return app.fetch(toPlainRequest(request));
};

export const GET = handler;
export const POST = handler;
export const PATCH = handler;
export const DELETE = handler;
export const OPTIONS = handler;
