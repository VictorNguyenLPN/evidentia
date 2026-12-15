import type { ChatCompletionErrorPayload } from '@lobechat/model-runtime';
import { ChatErrorType } from '@lobechat/types';
import { NextResponse } from 'next/server';

import { checkAuth } from '@/app/(backend)/middleware/auth';
import { LOBE_CHAT_OIDC_AUTH_HEADER } from '@/envs/auth';
import { isAdminHost } from '@/libs/better-auth/adminOrigin';
import { initManagedProviderRuntime } from '@/server/modules/ModelRuntime';
import { requireSystemAdmin } from '@/server/services/admin/authorization';
import { createErrorResponse } from '@/utils/errorResponse';

const getMessageFromError = (error: unknown): string | undefined => {
  if (error === null || error === undefined) return;
  if (typeof error === 'string') return error;

  if (error instanceof Error) {
    if (error.cause instanceof Error && error.cause.message) return error.cause.message;
    return error.message;
  }

  if (typeof error !== 'object') return;

  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' ? message : undefined;
};

const createModelListErrorResponse = (provider: string, e: unknown) => {
  let error = e;
  let errorType: ChatCompletionErrorPayload['errorType'] = ChatErrorType.InternalServerError;
  let rest: Partial<ChatCompletionErrorPayload> = {};

  if (e && typeof e === 'object') {
    const {
      error: errorContent,
      errorType: payloadErrorType,
      ...payloadRest
    } = e as Partial<ChatCompletionErrorPayload>;

    error = errorContent || e;
    errorType = payloadErrorType || errorType;
    rest = payloadRest;
  }

  console.error(`Route: [${provider}] ${errorType}:`, error);

  return createErrorResponse(errorType, {
    error,
    ...rest,
    message: getMessageFromError(error) || getMessageFromError(e) || rest.message,
    provider,
  });
};

export const maxDuration = 300;

export const GET = checkAuth(async (req, { params, userId, serverDB }) => {
  const provider = (await params)!.provider!;
  try {
    await requireSystemAdmin({
      adminSession: isAdminHost(req.headers),
      oidcAuth: req.headers.get(LOBE_CHAT_OIDC_AUTH_HEADER),
      serverDB,
      userId,
    });
    const runtime = await initManagedProviderRuntime(serverDB, userId, provider);
    return NextResponse.json(await runtime.models());
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'FORBIDDEN') {
      return NextResponse.json(
        { message: 'Only system administrators can list provider models.' },
        { status: 403 },
      );
    }
    return createModelListErrorResponse(provider, error);
  }
});
