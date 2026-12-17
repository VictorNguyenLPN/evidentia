import { MANAGED_PROVIDER_ID } from '@lobechat/const';
import { useCallback } from 'react';

import { useAgentStore } from '@/store/agent';
import { builtinAgentSelectors } from '@/store/agent/selectors';
import { useChatStore } from '@/store/chat';

import { useAgentId } from '../../hooks/useAgentId';
import { useTopicModel } from '../../hooks/useEffectiveModel';
import { useTopicId } from '../../hooks/useTopicId';

interface ModelAndProvider {
  model: string;
  provider: string;
}

interface UseTopicModelSwitchOptions {
  canSelectModel: boolean;
  /** The agent-level selection (see `useAgentModelSelection`). */
  model: string;
  provider: string;
  selectModel: (params: ModelAndProvider) => Promise<unknown> | unknown;
  usesExecutorRole?: boolean;
}

/**
 * Topic-scoped model for the Model control: a topic pins its own model
 * (top-level `topics.model` column). Shows the pin of this composer's topic
 * (see `useTopicId`) when present. A blank Evid AI chat keeps the selection in
 * its draft, then pins it when the topic is created. Other composers keep their
 * agent setting. An embedded composer with `topicId: null` owns its own draft.
 */
export const useTopicModelSwitch = ({
  canSelectModel,
  model: agentModel,
  selectModel,
  usesExecutorRole,
}: UseTopicModelSwitchOptions) => {
  const topicId = useTopicId();
  const agentId = useAgentId();
  const inboxAgentId = useAgentStore(builtinAgentSelectors.inboxAgentId);
  const draftAgentId = agentId && agentId === inboxAgentId && !topicId ? agentId : undefined;
  const topicModel = useTopicModel();
  const updateTopicModel = useChatStore((s) => s.updateTopicModel);
  const setPendingNewTopicLlm = useChatStore((s) => s.setPendingNewTopicLlm);
  const draft = useChatStore((s) =>
    draftAgentId && s.pendingNewTopicLlm?.agentId === draftAgentId
      ? s.pendingNewTopicLlm
      : undefined,
  );
  const model = topicModel?.model ?? draft?.model ?? agentModel;
  const provider = MANAGED_PROVIDER_ID;

  const canSwitch = canSelectModel && (!!topicId || !!draftAgentId || !usesExecutorRole);
  const switchModel = useCallback(
    async ({ model }: ModelAndProvider) => {
      if (!canSwitch) return;

      const params = { model, provider: MANAGED_PROVIDER_ID };
      if (topicId) await updateTopicModel(topicId, params);
      else if (draftAgentId) setPendingNewTopicLlm({ ...params, agentId: draftAgentId });
      else await selectModel(params);
    },
    [canSwitch, draftAgentId, selectModel, setPendingNewTopicLlm, topicId, updateTopicModel],
  );

  return { canSelectModel: canSwitch, model, provider, switchModel, topicId };
};
