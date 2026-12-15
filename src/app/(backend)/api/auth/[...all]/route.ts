import { toNextJsHandler } from 'better-auth/next-js';
import type { NextRequest } from 'next/server';

import { getAdminOrigin, isAdminHost } from '@/libs/better-auth/adminOrigin';
import { getRequestAuth } from '@/libs/better-auth/requestAuth';
import { stripEmptyUntypedBody } from '@/libs/better-auth/requestBody';

const jsonContentTypeRegex = /^application\/(?:[a-z0-9.+-]*\+)?json/i;

const authHandler = async (request: Request) => {
  const origin = getAdminOrigin();
  const { pathname } = new URL(request.url);
  if (
    pathname.startsWith('/api/auth/admin/') &&
    (!isAdminHost(request.headers, origin) ||
      (request.method === 'POST' && request.headers.get('origin') !== origin))
  ) {
    return Response.json({ message: 'Forbidden' }, { status: 403 });
  }

  const handler = toNextJsHandler(await getRequestAuth(request.headers));
  return request.method === 'GET' ? handler.GET(request) : handler.POST(request);
};

const malformedJsonResponse = () =>
  Response.json({ code: 'INVALID_JSON', message: 'Malformed JSON request body' }, { status: 400 });

/**
 * better-call currently treats Request.json() SyntaxError as a server error.
 * Validate JSON bodies at the route boundary so malformed client payloads stay 400s.
 */
const validateJsonBody = async (request: Request) => {
  const contentType = request.headers.get('content-type') || '';
  if (!request.body || !jsonContentTypeRegex.test(contentType)) return;

  try {
    await request.clone().json();
  } catch (error) {
    if (error instanceof SyntaxError) return malformedJsonResponse();
    throw error;
  }
};

export const GET = authHandler;

export const POST = async (request: NextRequest) => {
  const invalidJsonResponse = await validateJsonBody(request);
  if (invalidJsonResponse) return invalidJsonResponse;

  return authHandler(await stripEmptyUntypedBody(request));
};
