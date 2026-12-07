import { type MessageMapScope } from '@lobechat/types';
import isEqual from 'fast-deep-equal';

import { type ChatStore } from '@/store/chat';
import { type TopicMapScope } from '@/store/chat/utils/topicMapKey';
import { type StoreSetter } from '@/store/types';
import { type ChatTopic } from '@/types/topic';
import { setNamespace } from '@/utils/storeDebug';

export const n = setNamespace('t');

/**
 * Entity patch shared by every topic resource: merge, and bump `updatedAt`
 * only on a real change (same reference otherwise, so nothing re-renders).
 */
export const patchTopic = (value: Partial<ChatTopic>) => {
  const pinOnly = value.favorite !== undefined && Object.keys(value).length === 1;
  const pinnedAt = value.favorite ? new Date() : null;
  return (topic: ChatTopic): ChatTopic => {
    const merged = { ...topic, ...value };
    if (isEqual(topic, merged)) return topic;
    if (pinOnly) return { ...merged, pinnedAt };
    // TODO: updatedAt type needs to be changed to Date later
    return { ...merged, updatedAt: new Date() } as any;
  };
};

export type CronTopicsGroupWithJobInfo = {
  cronJob: unknown;
  cronJobId: string;
  topics: ChatTopic[];
};

export type RunningTopicForWatchdog = Omit<ChatTopic, 'updatedAt'> & {
  agentId?: string | null;
  groupId?: string | null;
  updatedAt: Date | number | string;
};

export type TopicPatchScope = {
  agentId?: string;
  groupId?: string;
  scope?: TopicMapScope;
};

/**
 * Options for switchTopic action
 */
export interface SwitchTopicOptions {
  /**
   * Clear the _new key data even when switching to an existing topic
   * This is useful when creating a new topic, where the _new key data should be cleared
   * @default false
   */
  clearNewKey?: boolean;
  /**
   * The conversation whose `_new` bucket the cleanup should target. Send
   * flows pass the conversation the send started from: when the navigation
   * guard drops the switch, the user may be viewing a different agent/group,
   * and cleaning up by current view would wipe that view's blank bucket
   * instead of the send's own. Omit to clean by the current view (legacy).
   */
  clearNewKeyContext?: {
    agentId: string;
    groupId?: string | null;
    scope?: MessageMapScope;
  };
  /**
   * Only apply the switch while the active agent still matches. Send flows
   * pin the agent they started from: the topic guard cannot tell two blank
   * views apart (both have `activeTopicId === null`), so without this a send
   * from agent A's blank view would adopt its minted topic while the user is
   * on agent B's blank view. Omit the option to skip the check.
   */
  onlyIfActiveAgentId?: string | null;
  /**
   * Only apply the switch while the active group still matches — the
   * group-scope counterpart of `onlyIfActiveAgentId`.
   */
  onlyIfActiveGroupId?: string | null;
  /**
   * Only apply the switch while the user is still on one of these conversation
   * buckets. Send flows pass every bucket their conversation can currently live
   * under — the client-minted topic id before the server confirms it, the
   * persisted id after the re-key — so a continuation whose await the user
   * navigated away from skips the switch instead of yanking the UI (and the
   * URL) back to the sent topic. Include `null` to allow the blank
   * new-conversation view. Omit the option to always apply the switch.
   */
  onlyIfActiveTopicIn?: ReadonlyArray<string | null>;
  /**
   * Explicit scope for clearing new key data
   * If not provided, will be inferred from store state (activeGroupId)
   */
  scope?: MessageMapScope;
  /**
   * Skip refreshing messages after switching topic
   * @default false
   */
  skipRefreshMessage?: boolean;
}

export interface RemoveUnstarredTopicOptions {
  /** Restrict the bulk delete to topics created by the signed-in user. */
  onlyOwn?: boolean;
}

export type TopicSetter = StoreSetter<ChatStore>;
