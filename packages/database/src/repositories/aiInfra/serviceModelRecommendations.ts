import { MANAGED_PROVIDER_ID } from '@lobechat/const';
import type {
  ServiceModelRecommendations,
  ServiceModelRef,
  ServiceModelRole,
} from '@lobechat/types';
import { eq } from 'drizzle-orm';

import { serviceModelRecommendations } from '../../schemas/aiInfra';
import type { LobeChatDatabase } from '../../types';

export const readServiceModelRecommendations = async (
  db: LobeChatDatabase,
): Promise<ServiceModelRecommendations> => {
  const rows = await db.select().from(serviceModelRecommendations);
  return Object.fromEntries(
    rows.map(({ model, provider, role }) => [
      role,
      { model, provider: provider ?? MANAGED_PROVIDER_ID },
    ]),
  );
};

export const writeServiceModelRecommendation = async (
  db: LobeChatDatabase,
  role: ServiceModelRole,
  selection: ServiceModelRef | null,
) => {
  if (!selection) {
    await db.delete(serviceModelRecommendations).where(eq(serviceModelRecommendations.role, role));
    return;
  }

  await db
    .insert(serviceModelRecommendations)
    .values({ ...selection, role })
    .onConflictDoUpdate({ set: selection, target: serviceModelRecommendations.role });
};
