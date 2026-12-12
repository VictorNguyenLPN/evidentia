import {
  DEFAULT_SYSTEM_AGENT_CONFIG,
  getServiceModelRecommendation,
  resolveServiceModel,
} from '@lobechat/const';
import type { UserSettings, UserSystemAgentConfig } from '@lobechat/types';

import { UserModel } from '@/database/models/user';
import type { LobeChatDatabase } from '@/database/types';
import {
  getActiveServiceModelRecommendations,
  resolveScopedServiceModel,
} from '@/server/services/systemAgent/serviceModels';

export const resolveChannelRoutingConfig = async (
  db: LobeChatDatabase,
  userId: string,
  workspaceId?: string,
) => {
  const settings = await new UserModel(db, userId).getUserSettings();
  const systemAgent = settings?.systemAgent as Partial<UserSystemAgentConfig> | undefined;
  if (!(systemAgent?.channelRouting?.enabled ?? DEFAULT_SYSTEM_AGENT_CONFIG.channelRouting.enabled))
    return null;

  if (workspaceId) return resolveScopedServiceModel(db, userId, 'decision', workspaceId);
  return resolveServiceModel(
    'decision',
    settings as Partial<UserSettings> | undefined,
    undefined,
    getServiceModelRecommendation('decision', await getActiveServiceModelRecommendations(db)),
  );
};
