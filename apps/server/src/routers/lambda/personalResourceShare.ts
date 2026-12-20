import { TRPCError } from '@trpc/server';
import { and, eq, isNull, or } from 'drizzle-orm';
import { z } from 'zod';

import { DocumentShareModel } from '@/database/models/documentShare';
import { FileShareModel } from '@/database/models/fileShare';
import {
  PersonalResourceViewerModel,
  shareablePage,
  viewerGrant,
} from '@/database/models/personalResourceViewer';
import { documents, personalResourceViewers, users } from '@/database/schemas';
import { authedProcedure, router } from '@/libs/trpc/lambda';
import { serverDatabase } from '@/libs/trpc/lambda/middleware';
import {
  conversationsSharedWith,
  createConversationShare,
  getConversationShare,
  requireConversationShareTarget,
  setConversationShareVisibility,
} from '@/server/services/conversationShare';
import { resolveEnterpriseContentScopes } from '@/server/services/enterpriseKnowledge/contentAccess';
import { getShareableFile } from '@/server/services/fileShare';

const ownerProcedure = authedProcedure
  .use(serverDatabase)
  .input(
    z.object({
      answerId: z.string().min(1).max(255).optional(),
      id: z.string().min(1).max(255),
      kind: z.enum(['conversation', 'file', 'document']),
    }),
  )
  .use(async ({ ctx, input, next }) => {
    if (ctx.workspaceId) throw new TRPCError({ code: 'NOT_FOUND' });
    if (input.kind === 'conversation') {
      await requireConversationShareTarget(ctx.serverDB, ctx.userId, input);
    } else if (input.kind === 'file') {
      await getShareableFile(ctx.serverDB, ctx.userId, input.id);
    } else {
      const [page] = await ctx.serverDB
        .select({ id: documents.id })
        .from(documents)
        .where(
          and(
            eq(documents.id, input.id),
            eq(documents.userId, ctx.userId),
            shareablePage(ctx.serverDB, documents),
          ),
        );
      if (!page) throw new TRPCError({ code: 'NOT_FOUND' });
      await resolveEnterpriseContentScopes({ serverDB: ctx.serverDB }, [page.id]);
    }
    return next({
      ctx: { viewerModel: new PersonalResourceViewerModel(ctx.serverDB, ctx.userId) },
    });
  });

const pageShareSettings = (share: { id: string; visibility: string } | null) =>
  share && {
    shareId: share.id,
    visibility: share.visibility === 'link' ? ('link' as const) : ('private' as const),
  };

export const personalResourceShareRouter = router({
  listViewers: ownerProcedure.query(async ({ ctx, input }) => {
    const id =
      input.kind === 'conversation'
        ? (await getConversationShare(ctx.serverDB, input))?.id
        : input.id;
    return id ? ctx.viewerModel.list(input.kind, id) : [];
  }),
  getSharing: ownerProcedure.query(async ({ ctx, input }) => {
    if (input.kind === 'conversation') {
      const share = await getConversationShare(ctx.serverDB, input);
      return {
        conversationShare: pageShareSettings(share ?? null),
        pageShare: null,
        viewers: share ? await ctx.viewerModel.list('conversation', share.id) : [],
      };
    }
    const [viewers, pageShare] = await Promise.all([
      ctx.viewerModel.list(input.kind, input.id),
      input.kind === 'document'
        ? new DocumentShareModel(ctx.serverDB, ctx.userId).getByDocumentId(input.id)
        : null,
    ]);
    return { pageShare: pageShareSettings(pageShare), viewers };
  }),
  setPageVisibility: ownerProcedure
    .input(z.object({ visibility: z.enum(['private', 'link']) }))
    .mutation(async ({ ctx, input }) => {
      if (input.kind !== 'document') throw new TRPCError({ code: 'BAD_REQUEST' });
      const model = new DocumentShareModel(ctx.serverDB, ctx.userId);
      if (input.visibility === 'link') await model.create(input.id);
      const share = await model.updateVisibility(input.id, input.visibility);
      if (input.visibility === 'link' && !share) throw new TRPCError({ code: 'NOT_FOUND' });
      return pageShareSettings(share);
    }),
  setConversationVisibility: ownerProcedure
    .input(z.object({ visibility: z.enum(['private', 'link']) }))
    .mutation(async ({ ctx, input }) => {
      if (input.kind !== 'conversation') throw new TRPCError({ code: 'BAD_REQUEST' });
      const share =
        input.visibility === 'link'
          ? await createConversationShare(ctx.serverDB, ctx.userId, input)
          : await getConversationShare(ctx.serverDB, input);
      if (!share) return null;

      return pageShareSettings(
        (await setConversationShareVisibility(ctx.serverDB, share.id, input.visibility)) ?? null,
      );
    }),
  grantViewer: ownerProcedure
    .input(
      z.object({
        accessLevel: z.enum(['view', 'edit']).default('view'),
        email: z.string().trim().toLowerCase().email().max(254),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.kind !== 'document' && input.accessLevel === 'edit')
        throw new TRPCError({ code: 'BAD_REQUEST' });
      const [viewer, duplicate] = await ctx.serverDB
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.emailVerified, true),
            or(
              eq(users.normalizedEmail, input.email),
              and(isNull(users.normalizedEmail), eq(users.email, input.email)),
            ),
          ),
        )
        .limit(2);
      if (!viewer || duplicate || viewer.id === ctx.userId)
        throw new TRPCError({ code: 'NOT_FOUND' });
      if (input.kind === 'file')
        await new FileShareModel(ctx.serverDB, ctx.userId).create(input.id);
      const id =
        input.kind === 'conversation'
          ? (await createConversationShare(ctx.serverDB, ctx.userId, input)).id
          : input.id;
      await ctx.viewerModel.grant(input.kind, id, viewer.id, input.accessLevel);
    }),
  setViewerAccess: ownerProcedure
    .input(z.object({ accessLevel: z.enum(['view', 'edit']), viewerId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      if (input.kind !== 'document') throw new TRPCError({ code: 'BAD_REQUEST' });
      const [grant] = await ctx.serverDB
        .update(personalResourceViewers)
        .set({ accessLevel: input.accessLevel })
        .where(viewerGrant('document', input.id, ctx.userId, input.viewerId))
        .returning({ viewerId: personalResourceViewers.viewerId });
      if (!grant) throw new TRPCError({ code: 'NOT_FOUND' });
    }),
  revokeViewer: ownerProcedure
    .input(z.object({ viewerId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const id =
        input.kind === 'conversation'
          ? (await getConversationShare(ctx.serverDB, input))?.id
          : input.id;
      if (id) await ctx.viewerModel.revoke(input.kind, id, input.viewerId);
    }),
  listReceivedConversations: authedProcedure.use(serverDatabase).query(({ ctx }) => {
    if (ctx.workspaceId) return [];
    return conversationsSharedWith(ctx.serverDB, ctx.userId);
  }),
});
