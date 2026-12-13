import debug from 'debug';
import type { NextRequest } from 'next/server';

import { getServerDB } from '@/database/server';
import { createLambdaContext } from '@/libs/trpc/lambda/context';
import { resolveFileReader } from '@/server/services/enterpriseKnowledge/contentAccess';
import { FileService } from '@/server/services/file';
import { findReadableFile } from '@/server/services/file/readableFile';

const log = debug('lobe-file:proxy');

type Params = Promise<{ id: string }>;

const missing = () =>
  new Response('File not found', {
    status: 404,
    headers: { 'Cache-Control': 'private, no-store' },
  });

/** Resolve a stable browser URL under the requesting account's file permissions. */
export const GET = async (req: NextRequest, segmentData: { params: Params }) => {
  try {
    const params = await segmentData.params;
    const { id } = params;

    log('File proxy request: %s', id);

    const identity = await createLambdaContext(req);
    const reader = resolveFileReader(identity);
    if (!reader) return missing();

    const db = await getServerDB();
    const file = await findReadableFile(db, reader, id, identity.workspaceId);
    if (!file) return missing();

    // Create file service with file owner's userId
    const fileService = new FileService(db, file.userId);

    const isDownload = new URL(req.url).searchParams.get('download') === '1';
    const redirectUrl = isDownload
      ? await fileService.createDownloadUrl(file.url, file.name)
      : await fileService.createCachedPreSignedUrlForPreview(file.url);
    log('Web S3 presigned URL generated (%s)', isDownload ? 'download' : 'preview');

    // Return 302 redirect
    return new Response(null, {
      status: 302,
      headers: {
        'Location': redirectUrl,
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
      },
    });
  } catch (error) {
    console.error('File proxy error:', error instanceof Error ? error.stack : error);
    return new Response('Internal server error', {
      status: 500,
    });
  }
};
