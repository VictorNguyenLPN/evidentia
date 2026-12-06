import { useCallback, useMemo } from 'react';

import { useAgentStore } from '@/store/agent';
import { useUserStore } from '@/store/user';
import type { TopicGroupMode } from '@/types/topic';

import { useTopicListScope } from '../TopicListScope';

export const useAgentTopicGroupMode = (): {
  topicGroupMode: TopicGroupMode;
  updateTopicGroupMode: (mode: TopicGroupMode) => Promise<void>;
} => {
  const scope = useTopicListScope();
  const updatePreference = useUserStore((s) => s.updatePreference);

  const updateAgentChatConfig = useAgentStore((s) => s.updateAgentChatConfig);

  const topicGroupMode = 'flat' as const;

  const updateTopicGroupMode = useCallback(
    async (mode: TopicGroupMode) => {
      if (scope) await updatePreference({ projectTopicGroupMode: mode });
      else await updateAgentChatConfig({ topicGroupMode: mode });
    },
    [scope, updateAgentChatConfig, updatePreference],
  );

  return useMemo(
    () => ({
      topicGroupMode,
      updateTopicGroupMode,
    }),
    [topicGroupMode, updateTopicGroupMode],
  );
};
