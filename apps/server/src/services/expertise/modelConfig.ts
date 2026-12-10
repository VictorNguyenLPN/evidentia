import type { LobeChatDatabase } from '@/database/types';
import { resolveScopedServiceModel } from '@/server/services/systemAgent/serviceModels';

export const resolveExpertiseModelConfig = (db: LobeChatDatabase, userId: string) =>
  resolveScopedServiceModel(db, userId, 'flash');
