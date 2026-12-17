import { DEFAULT_FILE_EMBEDDING_MODEL_ITEM } from '@lobechat/const';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import { LegalDocumentModel } from '@/database/models/legalDocument';
import { authedProcedure, router } from '@/libs/trpc/lambda';
import { serverDatabase } from '@/libs/trpc/lambda/middleware';
import { getServerDefaultFilesConfig } from '@/server/globalConfig';

const legalProcedure = authedProcedure.use(serverDatabase);

export const legalDocumentRouter = router({
  embeddingSummary: legalProcedure.query(async ({ ctx }) => ({
    ...(await new LegalDocumentModel(ctx.serverDB).getEmbeddingStats()),
    recommendedModel:
      getServerDefaultFilesConfig().embeddingModel ?? DEFAULT_FILE_EMBEDDING_MODEL_ITEM,
  })),
  get: legalProcedure
    .input(z.object({ id: z.string().min(1).max(200) }))
    .query(async ({ ctx, input }) => {
      const document = await new LegalDocumentModel(ctx.serverDB).findById(input.id);
      if (!document) throw new TRPCError({ code: 'NOT_FOUND' });
      return document;
    }),
  list: legalProcedure.query(({ ctx }) => new LegalDocumentModel(ctx.serverDB).list()),
});
