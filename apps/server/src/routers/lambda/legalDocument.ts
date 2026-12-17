import { DEFAULT_FILE_EMBEDDING_MODEL_ITEM } from '@lobechat/const';
import {
  SHARED_LEGAL_MAX_PAGE_SIZE,
  SHARED_LEGAL_SORTS,
  SHARED_LEGAL_TEXT_MAX_PAGE,
  SHARED_LEGAL_TEXT_MAX_QUERY,
  SHARED_LEGAL_TEXT_MIN_QUERY,
} from '@lobechat/types';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import { LegalDocumentModel } from '@/database/models/legalDocument';
import {
  browseLegalDocuments,
  legalCatalogueFacets,
} from '@/database/models/legalDocumentCatalogue';
import { searchLegalDocumentText } from '@/database/models/legalDocumentTextSearch';
import { authedProcedure, router } from '@/libs/trpc/lambda';
import { serverDatabase } from '@/libs/trpc/lambda/middleware';
import { getServerDefaultFilesConfig } from '@/server/globalConfig';

const legalProcedure = authedProcedure.use(serverDatabase);

export const legalDocumentRouter = router({
  browse: legalProcedure
    .input(
      z.object({
        page: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
        pageSize: z.number().int().min(1).max(SHARED_LEGAL_MAX_PAGE_SIZE),
        q: z.string().max(SHARED_LEGAL_TEXT_MAX_QUERY),
        sort: z.enum(SHARED_LEGAL_SORTS),
        status: z.string().max(200),
        type: z.string().max(200),
      }),
    )
    .query(({ ctx, input }) => browseLegalDocuments(ctx.serverDB, input)),
  facets: legalProcedure.query(({ ctx }) => legalCatalogueFacets(ctx.serverDB)),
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
  searchText: legalProcedure
    .input(
      z.object({
        page: z.number().int().min(1).max(SHARED_LEGAL_TEXT_MAX_PAGE).default(1),
        query: z.string().trim().min(SHARED_LEGAL_TEXT_MIN_QUERY).max(SHARED_LEGAL_TEXT_MAX_QUERY),
      }),
    )
    .query(({ ctx, input }) => searchLegalDocumentText(ctx.serverDB, input)),
});
