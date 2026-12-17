import { TRPCError } from '@trpc/server';
import { and, eq, inArray, sql } from 'drizzle-orm';

import {
  adminOperations,
  serviceModelRecommendations,
  userSettings,
  workspaces,
} from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import { KeyVaultsGateKeeper } from '@/server/modules/KeyVaultsEncrypt';
import { getManagedAiInfra, getManagedProviderRouting } from '@/server/services/managedAi';
import { getServiceModelRecommendationSettings } from '@/server/services/systemAgent/serviceModels';

import { recordAdminEvent } from './audit';

type AuditEvent = Parameters<typeof recordAdminEvent>[1];

export const withAdminAiChange = <T>(
  db: LobeChatDatabase,
  event: AuditEvent,
  write: (db: LobeChatDatabase) => Promise<T>,
  preserveRecommendations = false,
) =>
  db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext('evidentia.managed-provider-order'))`,
    );
    let details = event.details;
    if (event.action === 'provider.routing') {
      details = { ...details, previousEnabled: (await getManagedProviderRouting(tx)).enabled };
    } else if (event.action === 'serviceModel.update') {
      const [previous] = await tx
        .select({
          model: serviceModelRecommendations.model,
          provider: serviceModelRecommendations.provider,
        })
        .from(serviceModelRecommendations)
        .where(
          eq(
            serviceModelRecommendations.role,
            event.target as typeof serviceModelRecommendations.$inferSelect.role,
          ),
        );
      details = {
        ...details,
        previousModel: previous?.model ?? null,
        previousProvider: previous?.provider ?? null,
      };
    }
    const before = preserveRecommendations
      ? await getServiceModelRecommendationSettings(tx)
      : undefined;
    const result = await write(tx);
    if (before) {
      const after = await getServiceModelRecommendationSettings(tx);
      for (const { role, selection, options } of before.roles) {
        if (
          !selection ||
          !options.some(
            (option) => option.model === selection.model && option.provider === selection.provider,
          )
        )
          continue;
        if (
          !after.roles
            .find((item) => item.role === role)
            ?.options.some(
              (option) =>
                option.model === selection.model && option.provider === selection.provider,
            )
        ) {
          throw new TRPCError({
            code: 'PRECONDITION_FAILED',
            message: `Replace the active ${role} recommendation first.`,
          });
        }
      }
    }
    await recordAdminEvent(tx, { ...event, details });
    return result;
  });

export const getProviderImpact = async (db: LobeChatDatabase, provider: string, model?: string) => {
  const matches = (roles: ReturnType<typeof sql>) => sql`EXISTS (
      SELECT 1 FROM jsonb_each(CASE WHEN jsonb_typeof(${roles}) = 'object' THEN ${roles} ELSE '{}'::jsonb END) r
      WHERE r.value ->> 'provider' = ${provider}
      ${model ? sql`AND r.value ->> 'model' = ${model}` : sql``}
    )`;
  const [recommendations, users, workspaceCount, pendingOperations, credentials] =
    await Promise.all([
      getServiceModelRecommendationSettings(db),
      db.$count(userSettings, matches(sql`${userSettings.systemAgent} -> 'roles'`)),
      db.$count(workspaces, matches(sql`${workspaces.settings} -> 'serviceModelRoles'`)),
      db.$count(
        adminOperations,
        and(
          eq(adminOperations.provider, provider),
          model ? eq(adminOperations.model, model) : undefined,
          inArray(adminOperations.state, ['queued', 'running', 'pausing', 'paused', 'failed']),
        ),
      ),
      getManagedAiInfra(db).then((repo) =>
        repo.getAiProviderDetail(provider, KeyVaultsGateKeeper.getUserKeyVaults),
      ),
    ]);
  return {
    credentialsStored: Object.entries(credentials?.keyVaults ?? {}).some(
      ([key, value]) => /key|token|password|secret/i.test(key) && !!value,
    ),
    pendingOperations,
    roles: recommendations.roles
      .filter(
        ({ selection }) =>
          selection?.provider === provider && (!model || selection.model === model),
      )
      .map(({ role }) => role),
    users,
    workspaces: workspaceCount,
  };
};
