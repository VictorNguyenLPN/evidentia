import type { ServiceModelRecommendations, ServiceModelRole } from '@lobechat/types';
import { eq } from 'drizzle-orm';

import { serviceModelRecommendations } from '../../schemas/aiInfra';
import type { LobeChatDatabase } from '../../types';

export const readServiceModelRecommendations = async (
  db: LobeChatDatabase,
): Promise<ServiceModelRecommendations> => {
  const rows = await db.select().from(serviceModelRecommendations);
  return Object.fromEntries(rows.map(({ model, role }) => [role, model]));
};

export const writeServiceModelRecommendation = async (
  db: LobeChatDatabase,
  role: ServiceModelRole,
  model: string | null,
) => {
  if (model === null) {
    await db.delete(serviceModelRecommendations).where(eq(serviceModelRecommendations.role, role));
    return;
  }

  await db
    .insert(serviceModelRecommendations)
    .values({ model, role })
    .onConflictDoUpdate({ set: { model }, target: serviceModelRecommendations.role });
};
