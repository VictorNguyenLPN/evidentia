import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';

import { users } from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import { hasAdminRole } from '@/utils/adminRole';

export const requireSystemAdmin = async (ctx: {
  adminSession?: boolean;
  apiKeyScopes?: unknown;
  oidcAuth?: unknown;
  serverDB: LobeChatDatabase;
  userId: string;
}) => {
  if (ctx.adminSession === false || ctx.apiKeyScopes !== undefined || ctx.oidcAuth)
    throw new TRPCError({ code: 'FORBIDDEN' });
  const viewer = await ctx.serverDB.query.users.findFirst({
    columns: { role: true },
    where: eq(users.id, ctx.userId),
  });
  if (!hasAdminRole(viewer?.role)) throw new TRPCError({ code: 'FORBIDDEN' });
};
