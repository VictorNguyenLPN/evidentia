import { z } from 'zod';

import { withScopedPermission } from '@/business/server/trpc-middlewares/rbacPermission';
import { router } from '@/libs/trpc/lambda';
import {
  assessWebSearch,
  resolveWebSearch,
  revokeWebSearch,
  temporaryWebSearchScopePattern,
} from '@/server/services/publicLaw/webSearchConsent';

import { aiAgentBaseProcedure } from './procedures';

const procedure = aiAgentBaseProcedure.use(withScopedPermission('message:create'));
const scopeSchema = z.union([
  z.string().regex(/^topic:[\w-]{1,100}$/),
  z.string().regex(temporaryWebSearchScopePattern),
]);
const owner = (ctx: { userId: string; workspaceId?: string | null }) => ({
  userId: ctx.userId,
  workspaceId: ctx.workspaceId ?? undefined,
});

export const webSearchConsentRouter = router({
  assessWebSearch: procedure
    .input(z.object({ agentId: z.string(), question: z.string().max(500), scope: scopeSchema }))
    .mutation(({ ctx, input, signal }) => assessWebSearch(ctx.serverDB, owner(ctx), input, signal)),
  resolveWebSearch: procedure
    .input(
      z.object({
        choice: z.enum(['chat', 'declined', 'once', 'remembered']),
        ticket: z.string().uuid(),
      }),
    )
    .mutation(({ ctx, input, signal }) =>
      resolveWebSearch(ctx.serverDB, owner(ctx), input.ticket, input.choice, signal),
    ),
  revokeWebSearch: procedure
    .input(z.object({ scope: scopeSchema }))
    .mutation(({ ctx, input }) => revokeWebSearch(owner(ctx), input.scope)),
});
