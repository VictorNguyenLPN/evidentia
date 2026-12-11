import { TRPCError } from '@trpc/server';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import { ADMIN_SEARCH_MAX_LENGTH } from '@/const/admin';
import { users } from '@/database/schemas';
import { authedProcedure, router } from '@/libs/trpc/lambda';
import { serverDatabase } from '@/libs/trpc/lambda/middleware';
import { deleteAdminUser, listAdminUsers } from '@/server/services/admin/users';
import { hasAdminRole } from '@/utils/adminRole';

const systemAdminProcedure = authedProcedure.use(serverDatabase).use(async ({ ctx, next }) => {
  // System administration belongs to the signed-in Web session, not API tokens.
  if (ctx.apiKeyScopes !== undefined || ctx.oidcAuth) {
    throw new TRPCError({ code: 'FORBIDDEN' });
  }

  const viewer = await ctx.serverDB.query.users.findFirst({
    columns: { role: true },
    where: eq(users.id, ctx.userId),
  });
  if (!hasAdminRole(viewer?.role)) throw new TRPCError({ code: 'FORBIDDEN' });
  return next();
});

export const adminRouter = router({
  deleteUser: systemAdminProcedure
    .input(z.object({ userId: z.string().min(1) }))
    .mutation(async ({ ctx, input: { userId } }) => {
      if (ctx.userId === userId) throw new TRPCError({ code: 'FORBIDDEN' });
      await deleteAdminUser(ctx.serverDB, userId);
    }),
  status: systemAdminProcedure.query(async ({ ctx }) => {
    const [accountCount, { rows }] = await Promise.all([
      ctx.serverDB.$count(users),
      ctx.serverDB.execute<{ sizeBytes: number | null }>(sql`
        SELECT CASE
          WHEN has_database_privilege(current_database(), 'CONNECT')
            OR pg_has_role('pg_read_all_stats', 'MEMBER')
          THEN pg_database_size(current_database())::double precision
        END AS "sizeBytes"
      `),
    ]);

    return { accountCount, checkedAt: new Date().toISOString(), sizeBytes: rows[0].sizeBytes };
  }),
  users: systemAdminProcedure
    .input(
      z.object({
        offset: z.number().int().nonnegative(),
        search: z.string().trim().max(ADMIN_SEARCH_MAX_LENGTH).default(''),
      }),
    )
    .query(({ ctx, input: { offset, search } }) => listAdminUsers(ctx.serverDB, offset, search)),
});
