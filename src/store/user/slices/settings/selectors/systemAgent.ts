import {
  getServiceModelRecommendation,
  getServiceModelSelection,
  resolveServiceModel,
} from '@lobechat/const';
import type { ServiceModelRole, UserSystemAgentConfig } from '@lobechat/types';

import { getActiveWorkspaceId } from '@/business/client/hooks/useActiveWorkspaceId';
import { DEFAULT_SYSTEM_AGENT_CONFIG } from '@/const/settings';
import { type UserStore } from '@/store/user';
import { merge } from '@/utils/merge';

import { currentSettings } from './settings';

const currentSystemAgent = (s: UserStore) =>
  merge(DEFAULT_SYSTEM_AGENT_CONFIG, currentSettings(s).systemAgent);

const getScopedSettings = (s: UserStore) => {
  const workspaceId = getActiveWorkspaceId();
  if (!workspaceId) return s.settings;
  return {
    systemAgent: {
      roles:
        s.workspaceUserPreferenceWorkspaceId === workspaceId
          ? s.workspaceUserPreference?.serviceModelRoles
          : undefined,
    },
  };
};

export const getServiceModel = (s: UserStore, role: ServiceModelRole) =>
  resolveServiceModel(
    role,
    getScopedSettings(s),
    undefined,
    getServiceModelRecommendation(role, s.userState?.serviceModelRecommendations),
  );

export const getConfiguredServiceModel = (s: UserStore, role: ServiceModelRole) => {
  const settings = getScopedSettings(s);
  const recommendations = s.userState?.serviceModelRecommendations;
  if (getServiceModelSelection(role, settings) === undefined && !recommendations?.[role]) return;
  return resolveServiceModel(
    role,
    settings,
    undefined,
    getServiceModelRecommendation(role, recommendations),
  );
};

export const getConfiguredChatLlm = (s: UserStore) => getConfiguredServiceModel(s, 'llm');

type FlashSlot = Extract<
  keyof UserSystemAgentConfig,
  | 'translation'
  | 'topic'
  | 'topicAutoSummary'
  | 'thread'
  | 'agentMeta'
  | 'promptRewrite'
  | 'generationTopic'
  | 'inputCompletion'
  | 'followUpAction'
  | 'expertise'
>;
const flashTask =
  <K extends FlashSlot>(key: K) =>
  (s: UserStore) => ({
    ...currentSystemAgent(s)[key],
    ...getServiceModel(s, 'flash'),
  });

const translation = flashTask('translation');
const topic = flashTask('topic');
const topicAutoSummary = flashTask('topicAutoSummary');
const thread = flashTask('thread');
const agentMeta = flashTask('agentMeta');
const promptRewrite = flashTask('promptRewrite');
const generationTopic = flashTask('generationTopic');
const inputCompletion = flashTask('inputCompletion');
const followUpAction = flashTask('followUpAction');
const goal = (s: UserStore) => ({
  ...currentSystemAgent(s).goal,
  ...getServiceModel(s, 'orchestrator'),
});
const expertise = flashTask('expertise');

export const systemAgentSelectors = {
  agentMeta,
  expertise,
  followUpAction,
  generationTopic,
  goal,
  inputCompletion,
  promptRewrite,
  thread,
  topic,
  topicAutoSummary,
  translation,
};
