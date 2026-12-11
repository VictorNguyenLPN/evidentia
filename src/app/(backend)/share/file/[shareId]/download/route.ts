import { TRPCError } from '@trpc/server';

import { getServerDB } from '@/database/server';
import { FileService } from '@/server/services/file';
import { getPublicFileShare } from '@/server/services/fileShare';

export const GET = async (
  _request: Request,
  { params }: { params: Promise<{ shareId: string }> },
) => {
  try {
    const { shareId } = await params;
    const db = await getServerDB();
    const { file, share } = await getPublicFileShare(db, shareId);
    const location = await new FileService(db, share.ownerId).createDownloadUrl(
      file.url,
      file.name,
      60,
    );

    return new Response(null, {
      headers: {
        'Cache-Control': 'private, no-store',
        'Location': location,
        'Referrer-Policy': 'no-referrer',
      },
      status: 302,
    });
  } catch (error) {
    if (error instanceof TRPCError && error.code === 'NOT_FOUND')
      return new Response(null, { headers: { 'Cache-Control': 'no-store' }, status: 404 });
    throw error;
  }
};
