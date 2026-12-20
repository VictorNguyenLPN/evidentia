import {
  type FileShareSettings,
  MAX_TEXT_CONTEXT_ITEM_CHARS,
  type SharedFileData,
} from '@lobechat/types';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import { FileShareModel } from '@/database/models/fileShare';
import { authedProcedure, publicProcedure, router } from '@/libs/trpc/lambda';
import { serverDatabase } from '@/libs/trpc/lambda/middleware';
import { getReadableFileShare, getShareableFile } from '@/server/services/fileShare';
import { KnowledgeBaseSearchService } from '@/server/services/knowledgeBase';

const fileShareProcedure = authedProcedure
  .use(({ ctx, next }) => {
    if (ctx.workspaceId) throw new TRPCError({ code: 'NOT_FOUND' });
    return next();
  })
  .use(serverDatabase)
  .input(z.object({ fileId: z.string() }));

const toSettings = (
  share: Awaited<ReturnType<FileShareModel['getByFileId']>>,
): FileShareSettings | null =>
  share && {
    fileId: share.fileId,
    pageViewCount: share.pageViewCount,
    shareId: share.id,
    visibility: share.visibility,
  };

export const fileShareRouter = router({
  readSharedFileText: authedProcedure
    .use(serverDatabase)
    .input(z.object({ shareId: z.string().min(1).max(128) }))
    .mutation(async ({ ctx, input }) => {
      const { file, share } = await getReadableFileShare(ctx.serverDB, input.shareId, ctx.userId);
      const [result] = await new KnowledgeBaseSearchService(
        ctx.serverDB,
        share.ownerId,
      ).getFileContents([file.id]);
      if (result?.error) throw new TRPCError({ code: 'UNPROCESSABLE_CONTENT' });
      // Keep one extra character so the picker can identify a preview.
      return result?.content.slice(0, MAX_TEXT_CONTEXT_ITEM_CHARS + 1) ?? '';
    }),

  getShareSettings: fileShareProcedure.query(async ({ ctx, input }) => {
    await getShareableFile(ctx.serverDB, ctx.userId, input.fileId);
    return toSettings(await new FileShareModel(ctx.serverDB, ctx.userId).getByFileId(input.fileId));
  }),

  updateShareSettings: fileShareProcedure
    .input(z.object({ visibility: z.enum(['private', 'link']) }))
    .mutation(async ({ ctx, input }) => {
      const { fileId, visibility } = input;
      await getShareableFile(ctx.serverDB, ctx.userId, fileId);
      const model = new FileShareModel(ctx.serverDB, ctx.userId);
      if (visibility === 'link') await model.create(fileId);
      const share = await model.updateVisibility(fileId, visibility);
      if (!share && visibility === 'link') throw new TRPCError({ code: 'NOT_FOUND' });
      return toSettings(share);
    }),

  getSharedFile: publicProcedure
    .use(serverDatabase)
    .input(z.object({ shareId: z.string().min(1).max(128) }))
    .query(async ({ ctx, input }): Promise<SharedFileData> => {
      const { downloadUrl, file, previewUrl, share } = await getReadableFileShare(
        ctx.serverDB,
        input.shareId,
        ctx.userId,
      );
      return {
        file: {
          downloadUrl,
          fileType: file.fileType,
          name: file.name,
          previewUrl,
          size: file.size,
        },
        isOwner: ctx.userId === share.ownerId,
        ownerMeta: { avatar: null, displayName: null },
        pageViewCount: share.pageViewCount,
        shareId: share.shareId,
      };
    }),
});
