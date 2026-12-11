import { TRPCError } from '@trpc/server';
import { asc, eq, or, sql } from 'drizzle-orm';
import { z } from 'zod';

import { ADMIN_PAGE_SIZE, ADMIN_SEARCH_MAX_LENGTH } from '@/const/admin';
import { users } from '@/database/schemas';
import { ilikeContains } from '@/database/utils/like';
import { authedProcedure, router } from '@/libs/trpc/lambda';
import { serverDatabase } from '@/libs/trpc/lambda/middleware';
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
    .query(async ({ ctx, input: { offset, search } }) => {
      const where = search
        ? or(ilikeContains(users.fullName, search), ilikeContains(users.email, search))
        : undefined;
      const [total, rows] = await Promise.all([
        ctx.serverDB.$count(users, where),
        ctx.serverDB
          .select({ email: users.email, id: users.id, name: users.fullName, role: users.role })
          .from(users)
          .where(where)
          .orderBy(asc(users.email), asc(users.id))
          .limit(ADMIN_PAGE_SIZE)
          .offset(offset),
      ]);

      return {
        total,
        users: rows.map(({ email, id, name, role }) => {
          const accountRole: 'admin' | 'user' = hasAdminRole(role) ? 'admin' : 'user';
          return { email, id, name, role: accountRole };
        }),
      };
    }),
});
