import { resolveChatUsageMode } from '@lobechat/types';
import { and, asc, eq, isNull } from 'drizzle-orm';

import { TopicModel } from '@/database/models/topic';
import { UserModel } from '@/database/models/user';
import { messages } from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import { buildWorkspaceWhere } from '@/database/utils/workspace';
import { resolveAgentReference } from '@/server/services/agent/resolveReference';
import { isPersonalFlashTopic } from '@/server/services/personalChatApi/runtime';
import { toTitleText } from '@/utils/markdownToTxt';

import { SystemAgentService } from './index';

export const generateEvidentiaTopicTitle = async (
  db: LobeChatDatabase,
  scope: { personal?: boolean; userId: string; workspaceId?: string },
  topicId: string,
) => {
  const { userId, workspaceId } = scope;
  const topicModel = new TopicModel(db, userId, workspaceId);
  const topic = await topicModel.findById(topicId);
  if (!topic || topic.groupId || topic.senderId || topic.userId !== userId) return null;

  const inbox = await resolveAgentReference('inbox', db, userId, workspaceId);
  if (topic.agentId !== inbox.agentId && (!inbox.sessionId || topic.sessionId !== inbox.sessionId))
    return null;
  const settings = await new UserModel(db, userId).getUserSettings();
  if (resolveChatUsageMode(settings?.general) === 'economy') return null;

  const [first] = await db
    .select({ content: messages.content })
    .from(messages)
    .where(
      and(
        buildWorkspaceWhere(scope, messages),
        eq(messages.topicId, topicId),
        eq(messages.role, 'user'),
        isNull(messages.threadId),
      ),
    )
    .orderBy(asc(messages.createdAt), asc(messages.id))
    .limit(1);
  if (!first?.content?.trim()) return null;

  const source = toTitleText(first.content);
  const gatewayTitle = source.slice(0, 50) + (source.length > 50 ? '...' : '');
  if (topic.title && topic.title !== gatewayTitle && topic.title !== source.slice(0, 80))
    return null;
  if (!(await topicModel.claimAutoTitle(topicId, topic.title))) return null;

  const title = await new SystemAgentService(db, userId, workspaceId).generateTopicTitle({
    ...(scope.personal && !workspaceId && isPersonalFlashTopic(topic) && { personal: true }),
    topicId,
    userPrompt: first.content,
  });
  return title ? topicModel.updateAutoTitle(topicId, topic.title, title) : null;
};
