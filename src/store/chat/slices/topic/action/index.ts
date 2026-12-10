// Note: To make the code more logic and readable, we just disable the auto sort key eslint rule
// DON'T REMOVE THE FIRST LINE
import {
  type ChatTopicMetadata,
  type HeterogeneousReasoningEffort,
  type HeterogeneousSpeedMode,
  type UIChatMessage,
  type UpdateTopicMetadataInput,
} from '@lobechat/types';
import type { AiModelReasoningConfig } from 'model-bank';
import useSWR, { type SWRResponse } from 'swr';

import {
  createReplicaSlice,
  linkReplicaEntity,
  recordLens,
  type ReplicaPageResult,
  type ReplicaSyncResult,
} from '@/libs/replica';
import { subscribeCacheScope } from '@/libs/replica/cacheScopeEvents';
import { topicKeys } from '@/libs/swr/keys';
import { getCacheScope } from '@/libs/swr/useCacheScope';
import type { TopicBatchDeleteScope } from '@/services/topic';
import { topicService } from '@/services/topic';
import { type ChatStore } from '@/store/chat';
import { topicMapKey, type TopicMapScope } from '@/store/chat/utils/topicMapKey';
import { useGlobalStore } from '@/store/global';
import { type ChatTopic, type ChatTopicStatus, type CreateTopicParams } from '@/types/topic';

import { type PendingNewTopicDirectory, type TopicData } from '../initialState';
import { type PendingTopicStatusSource, PendingTopicStatusWrites } from '../pendingStatusWrites';
import {
  applyTopicDispatchToBucket,
  normalizeTopicListParams,
  type TopicAgentViewParams,
  topicAgentViewResource,
  type TopicListParams,
  topicListResource,
  topicListViewFields,
} from '../projection';
import { type ChatTopicDispatch } from '../reducer';
import { topicSelectors } from '../selectors';
import { createTopicDetailSlice, RUN_WATCH_INTERVAL } from '../topicDetail';
import { cleanupStaleRunningTopicsImpl, syncScheduledTopicRunImpl } from './staleTopicCleanup';
import { switchTopicImpl } from './switchTopic';
import {
  batchMoveTopicsToAgentImpl,
  createTopicImpl,
  duplicateTopicImpl,
  favoriteTopicImpl,
  forkTopicImpl,
  importTopicImpl,
  internalCreateTopicImpl,
  markTopicCompletedImpl,
  openNewTopicOrSaveTopicImpl,
  removeAllTopicsImpl,
  removeGroupTopicsImpl,
  removeSessionTopicsImpl,
  removeTopicImpl,
  removeUnstarredTopicImpl,
  saveToTopicImpl,
  unmarkTopicCompletedImpl,
  updateTopicMetadataImpl,
} from './topicCrud';
import {
  resolveTopicReasoningSnapshotImpl,
  updateTopicHeteroEffortImpl,
  updateTopicHeteroPinImpl,
  updateTopicModelImpl,
  updateTopicReasoningConfigImpl,
} from './topicPins';
import {
  pinTopicStatusImpl,
  prefetchUnreadTopicMessages,
  reconcileFetchedTopicsImpl,
  settleTopicReadImpl,
  updateTopicStatusImpl,
} from './topicStatus';
import { autoRenameTopicTitleImpl, summaryTopicTitleImpl } from './topicTitleSummary';
import {
  n,
  patchTopic,
  type RemoveUnstarredTopicOptions,
  type SwitchTopicOptions,
  type TopicSetter,
} from './types';

export type { RemoveUnstarredTopicOptions, SwitchTopicOptions } from './types';

export const chatTopic = (set: TopicSetter, get: () => ChatStore, _api?: unknown) =>
  new ChatTopicActionImpl(set, get, _api);

export class ChatTopicActionImpl {
  readonly #get: () => ChatStore;
  readonly #set: TopicSetter;

  #switchTopicEpoch = 0;
  #staleRunningTopicCleanupInFlight = false;
  #summarizingTopicTitleIds = new Set<string>();
  #topicEffortWrites = new Map<string, Promise<void>>();
  #pendingTopicStatusWrites = new PendingTopicStatusWrites();

  readonly #topicList;
  readonly #topicAgentView;
  readonly #topicDetail;
  readonly #topicEntity;

  constructor(set: TopicSetter, get: () => ChatStore, _api?: unknown) {
    void _api;
    this.#set = set;
    this.#get = get;
    const isClientOnly = (topic: ChatTopic) => get().creatingTopicIds.includes(topic.id);
    const toPersisted = ({ isExpandingPageSize: _expanding, ...data }: TopicData) => data;

    this.#topicList = createReplicaSlice(topicListResource, {
      actionPrefix: n('topicList'),
      fetcher: this.#fetchTopicListPage,
      get,
      isClientOnly,
      set,
      stateKey: 'topicListReplica',
      toPersisted,
      view: recordLens<ChatStore, TopicData>('topicDataMap'),
      viewFields: topicListViewFields,
    });
    this.#topicAgentView = createReplicaSlice(topicAgentViewResource, {
      actionPrefix: n('topicAgentView'),
      fetcher: this.#fetchAgentViewPage,
      get,
      isClientOnly,
      set,
      stateKey: 'agentTopicsViewReplica',
      toPersisted,
      view: recordLens<ChatStore, TopicData>('agentTopicsViewMap'),
      viewFields: ({ withDetails }) => ({ withDetails }),
    });
    this.#topicDetail = createTopicDetailSlice({
      get,
      onRunningOperation: (fresh) =>
        this.#topicEntity.update(fresh.id, (topic) => ({
          ...topic,
          metadata: { ...topic.metadata, runningOperation: fresh.metadata!.runningOperation },
        })),
      set,
    });
    this.#topicEntity = linkReplicaEntity<ChatTopic>([
      this.#topicList,
      this.#topicAgentView,
      this.#topicDetail,
    ]);
    subscribeCacheScope((scope) => this.#topicList.ensureScope(scope));
  }

  closeAllTopicsDrawer = (): void => {
    this.#set({ allTopicsDrawerOpen: false }, false, n('closeAllTopicsDrawer'));
  };

  openAllTopicsDrawer = (): void => {
    this.#set({ allTopicsDrawerOpen: true }, false, n('openAllTopicsDrawer'));
  };

  setPendingNewTopicDirectory = (value?: PendingNewTopicDirectory): void => {
    this.#set({ pendingNewTopicDirectory: value }, false, n('setPendingNewTopicDirectory'));
  };

  setPendingNewTopicLlm = (value: ChatStore['pendingNewTopicLlm']): void => {
    this.#set({ pendingNewTopicLlm: value }, false, n('setPendingNewTopicLlm'));
  };

  openNewTopicOrSaveTopic = (): Promise<void> => openNewTopicOrSaveTopicImpl(this.#get);

  createTopic = (sessionId?: string): Promise<string | undefined> =>
    createTopicImpl(this.#set, this.#get, sessionId);

  saveToTopic = (sessionId?: string): Promise<string | undefined> =>
    saveToTopicImpl(this.#get, sessionId);

  duplicateTopic = (id: string): Promise<void> => duplicateTopicImpl(this.#get, id);

  forkTopic = (messageId: string): Promise<string | undefined> =>
    forkTopicImpl(this.#get, messageId);

  importTopic = (data: string): Promise<string | undefined> => importTopicImpl(this.#get, data);

  summaryTopicTitle = (topicId: string, messages: UIChatMessage[]): Promise<void> =>
    summaryTopicTitleImpl(this.#get, this.#summarizingTopicTitleIds, topicId, messages);

  markTopicCompleted = (id: string): Promise<void> => markTopicCompletedImpl(this.#get, id);

  unmarkTopicCompleted = (id: string): Promise<void> => unmarkTopicCompletedImpl(this.#get, id);

  favoriteTopic = (id: string, favorite: boolean): Promise<void> =>
    favoriteTopicImpl(this.#get, id, favorite);

  updateTopicMetadata = (
    id: string,
    metadata: UpdateTopicMetadataInput & Pick<ChatTopicMetadata, 'onboardingSession'>,
  ): Promise<void> => updateTopicMetadataImpl(this.#get, id, metadata);

  updateTopicTitle = async (id: string, title: string): Promise<void> => {
    await this.#get().internal_updateTopic(id, { title });
  };

  updateTopicModel = (
    id: string,
    modelParams: { model: string; provider: string },
  ): Promise<void> =>
    updateTopicModelImpl(this.#set, this.#get, this.#topicEffortWrites, id, modelParams);

  internal_resolveTopicReasoningSnapshot = (params: {
    model: string;
    provider: string;
  }): Promise<AiModelReasoningConfig | undefined> => resolveTopicReasoningSnapshotImpl(params);

  updateTopicReasoningConfig = (
    id: string,
    patch: AiModelReasoningConfig,
    base?: AiModelReasoningConfig,
  ): Promise<void> =>
    updateTopicReasoningConfigImpl(this.#set, this.#get, this.#topicEffortWrites, id, patch, base);

  updateTopicHeteroEffort = (id: string, effort: HeterogeneousReasoningEffort): Promise<void> =>
    updateTopicHeteroEffortImpl(this.#set, this.#get, this.#topicEffortWrites, id, effort);

  updateTopicHeteroPin = (
    id: string,
    params: {
      effort?: HeterogeneousReasoningEffort;
      model?: string;
      provider: string;
      speed?: HeterogeneousSpeedMode;
    },
  ): Promise<void> =>
    updateTopicHeteroPinImpl(this.#set, this.#get, this.#topicEffortWrites, id, params);

  #reconcileFetchedTopics = (
    items: ChatTopic[],
    currentItems: ChatTopic[] | undefined,
    source: PendingTopicStatusSource,
  ): ChatTopic[] =>
    reconcileFetchedTopicsImpl(
      this.#get,
      this.#pendingTopicStatusWrites,
      items,
      currentItems,
      source,
    );

  updateTopicStatus = (params: {
    agentId?: string;
    force?: boolean;
    groupId?: string;
    scope?: TopicMapScope;
    status: ChatTopicStatus;
    topicId: string;
  }): Promise<void> =>
    updateTopicStatusImpl(
      this.#get,
      this.#pendingTopicStatusWrites,
      this.internal_pinTopicStatus,
      params,
    );

  internal_pinTopicStatus = (params: {
    agentId?: string;
    groupId?: string;
    scope?: TopicMapScope;
    status: ChatTopicStatus;
    topicId: string;
  }): void => pinTopicStatusImpl(this.#get, this.#pendingTopicStatusWrites, params);

  internal_settleTopicRead = (params: { status?: ChatTopicStatus; topicId: string }) =>
    settleTopicReadImpl(this.#pendingTopicStatusWrites, this.#topicEntity, params);

  cleanupStaleRunningTopics = (): Promise<number> =>
    cleanupStaleRunningTopicsImpl(this.#get, {
      isInFlight: () => this.#staleRunningTopicCleanupInFlight,
      setInFlight: (inFlight) => {
        this.#staleRunningTopicCleanupInFlight = inFlight;
      },
    });

  syncScheduledTopicRun = (topicId: string): Promise<boolean> =>
    syncScheduledTopicRunImpl(this.#get, this.#pendingTopicStatusWrites, topicId);

  autoRenameTopicTitle = (id: string, topicAgentId?: string): Promise<void> =>
    autoRenameTopicTitleImpl(this.#get, id, topicAgentId);

  #fetchTopicListPage = async (
    { agentId, groupId, pageSize, ...query }: TopicListParams,
    cursor?: number,
  ): Promise<ReplicaPageResult<ChatTopic, number>> => {
    const containerKey = topicMapKey({ agentId, groupId });
    const isHead = cursor === undefined;
    const currentData = this.#get().topicDataMap[containerKey];
    const lastPageSize = currentData?.pageSize;

    const isExpanding =
      isHead &&
      (currentData?.items?.length || 0) > 0 &&
      typeof lastPageSize === 'number' &&
      pageSize > lastPageSize;
    if (isExpanding)
      this.#get().internal_updateTopicData(containerKey, { isExpandingPageSize: true });

    try {
      const result = await topicService.getTopics({
        agentId,
        current: cursor ?? 0,
        groupId,
        pageSize,
        ...query,
      });
      const items = this.#pendingTopicStatusWrites.applyAll(result.items, 'server');
      if (isHead)
        prefetchUnreadTopicMessages(
          this.#get,
          items,
          this.#get().topicDataMap[containerKey]?.items,
          {
            agentId,
            groupId,
          },
        );
      return { items, total: result.total };
    } finally {
      if (isExpanding)
        this.#get().internal_updateTopicData(containerKey, { isExpandingPageSize: false });
    }
  };

  #fetchAgentViewPage = async (
    { agentId, pageSize, withDetails }: TopicAgentViewParams,
    cursor?: number,
  ): Promise<ReplicaPageResult<ChatTopic, number>> => {
    const result = await topicService.getTopics({
      agentId,
      current: cursor ?? 0,
      pageSize,
      withDetails,
    });
    return {
      items: this.#pendingTopicStatusWrites.applyAll(result.items, 'server'),
      total: result.total,
    };
  };

  useFetchTopics = (enable: boolean, params: Partial<TopicListParams> = {}): ReplicaSyncResult =>
    this.#topicList.useSync(normalizeTopicListParams(params), { enabled: enable });

  preHydrateTopicList = async (params: Partial<TopicListParams>): Promise<boolean> => {
    const normalized = normalizeTopicListParams(params);
    if (!normalized) return false;

    const scope = getCacheScope();
    this.#topicList.ensureScope(scope);

    return this.#topicList.hydrate(normalized, scope);
  };

  useFetchTopicDetail = (topicId?: string | null, watchRuns = false): ReplicaSyncResult =>
    this.#topicDetail.useSync(topicId || null, {
      dedupingInterval: 1000,
      focusThrottleInterval: 5000,
      refreshInterval: watchRuns ? RUN_WATCH_INTERVAL : 0,
      refreshWhenHidden: false,
      refreshWhenOffline: false,
    });

  useFetchAgentTopicsView = (
    enable: boolean,
    {
      agentId,
      pageSize,
      withDetails,
    }: {
      agentId?: string;
      pageSize?: number;
      withDetails?: boolean;
    } = {},
  ): ReplicaSyncResult =>
    this.#topicAgentView.useSync(
      agentId ? { agentId, pageSize: pageSize || 30, withDetails: withDetails || undefined } : null,
      { enabled: enable },
    );

  loadMoreAgentTopicsView = async (): Promise<void> => {
    const { activeAgentId } = this.#get();
    if (!activeAgentId) return;
    const key = topicMapKey({ agentId: activeAgentId });
    const currentData = this.#get().agentTopicsViewMap[key];
    await this.#topicAgentView.loadMore(key, {
      agentId: activeAgentId,
      pageSize: currentData?.pageSize || 30,
      withDetails: currentData?.withDetails,
    });
  };

  refreshAgentTopicsView = async (): Promise<void> => {
    const { activeAgentId } = this.#get();
    if (!activeAgentId) return;
    await this.#topicAgentView.revalidate(topicMapKey({ agentId: activeAgentId }));
  };

  loadMoreTopics = async (): Promise<void> => {
    const { activeAgentId, activeGroupId, topicDataMap } = this.#get();
    if (!activeAgentId && !activeGroupId) return;
    const key = topicMapKey({ agentId: activeAgentId, groupId: activeGroupId });
    const currentData = topicDataMap[key];

    await this.#topicList.loadMore(key, {
      agentId: activeAgentId,
      excludeStatuses: currentData?.excludeStatuses,
      excludeTriggers: currentData?.excludeTriggers,
      groupId: activeGroupId,
      isInbox: currentData?.isInbox,
      onlyMine: currentData?.onlyMine,
      pageSize: currentData?.pageSize || useGlobalStore.getState().status.topicPageSize || 20,
      sortBy: currentData?.sortBy,
      withDetails: currentData?.withDetails,
    });
  };

  useSearchTopics = (
    keywords: string | undefined,
    {
      agentId,
      groupId,
      onlyMine,
    }: {
      agentId?: string;
      groupId?: string;
      onlyMine?: boolean;
    } = {},
  ): SWRResponse<ChatTopic[]> =>
    useSWR<ChatTopic[]>(
      keywords ? topicKeys.search(keywords, agentId, groupId, onlyMine || undefined) : null,
      () => topicService.searchTopics(keywords ?? '', agentId, groupId, onlyMine),
      {
        onSuccess: (data) => {
          this.#set(
            {
              isSearchingTopic: false,
              searchTopics: this.#reconcileFetchedTopics(data, undefined, 'server'),
            },
            false,
            n('useSearchTopics(success)', { keywords }),
          );
        },
      },
    );

  switchTopic = (id?: string | null, options?: SwitchTopicOptions): Promise<void> =>
    switchTopicImpl(
      this.#set,
      this.#get,
      {
        isCurrentEpoch: (epoch) => epoch === this.#switchTopicEpoch,
        nextEpoch: () => ++this.#switchTopicEpoch,
      },
      id,
      options,
    );

  removeSessionTopics = (scope: TopicBatchDeleteScope = 'own'): Promise<void> =>
    removeSessionTopicsImpl(this.#get, this.#removeTopicDetails, scope);

  removeGroupTopics = (groupId: string, scope: TopicBatchDeleteScope = 'own'): Promise<void> =>
    removeGroupTopicsImpl(this.#get, this.#removeTopicDetails, groupId, scope);

  removeAllTopics = (): Promise<void> => removeAllTopicsImpl(this.#get, this.#removeTopicDetails);

  removeTopic = (id: string, removeFiles?: boolean): Promise<void> =>
    removeTopicImpl(this.#get, id, removeFiles);

  removeUnstarredTopic = (options?: RemoveUnstarredTopicOptions): Promise<void> =>
    removeUnstarredTopicImpl(this.#get, options);

  batchMoveTopicsToAgent = (topicIds: string[], targetAgentId: string): Promise<void> =>
    batchMoveTopicsToAgentImpl(this.#get, topicIds, targetAgentId);

  internal_updateTopicTitleInSummary = (id: string, title: string): void => {
    this.#get().internal_dispatchTopic(
      { type: 'updateTopic', id, value: { title } },
      'updateTopicTitleInSummary',
    );
  };

  refreshTopic = async (ownerContainerKey?: string): Promise<void> => {
    const { activeAgentId, activeGroupId } = this.#get();
    const containerKey =
      ownerContainerKey ?? topicMapKey({ agentId: activeAgentId, groupId: activeGroupId });
    const agentViewKey =
      ownerContainerKey ?? (activeAgentId ? topicMapKey({ agentId: activeAgentId }) : null);
    await Promise.all([
      this.#topicList.revalidate(containerKey),
      agentViewKey !== null && this.#topicAgentView.revalidate(agentViewKey),
    ]);
  };

  refreshTopicDetail = (id: string, fetch?: boolean): Promise<unknown> =>
    fetch ? this.#topicDetail.fetch(id, { fresh: true }) : this.#topicDetail.revalidate(id);

  internal_replaceTopicId = (params: {
    agentId?: string;
    groupId?: string;
    nextId: string;
    previousId: string;
    value?: Partial<ChatTopic>;
  }): void => {
    const { agentId, groupId, nextId, previousId, value } = params;

    this.#get().internal_dispatchTopic(
      {
        agentId,
        groupId,
        id: previousId,
        nextId,
        type: 'replaceTopicId',
        value,
      },
      n('replaceTopicId'),
    );

    if (previousId === nextId) return;

    this.#set(
      (state) => ({
        activeTopicId: state.activeTopicId === previousId ? nextId : state.activeTopicId,
      }),
      false,
      n('replaceTopicId/active'),
    );
  };

  internal_updateTopic = async (id: string, data: Partial<ChatTopic>): Promise<void> => {
    const { activeAgentId, activeGroupId } = this.#get();
    const containerKey =
      topicSelectors.getTopicContainerKeyById(id)(this.#get()) ??
      topicMapKey({ agentId: activeAgentId, groupId: activeGroupId });

    await this.#topicEntity.optimistic(id, patchTopic(data), () =>
      topicService.updateTopic(id, data),
    );
    await this.#get().refreshTopic(containerKey);
  };

  internal_createTopic = (params: CreateTopicParams): Promise<string> =>
    internalCreateTopicImpl(this.#get, params);

  #removeTopicDetails = (predicate: (topic: ChatTopic) => boolean): void => {
    for (const [id, topic] of Object.entries(this.#get().topicDetailMap))
      if (predicate(topic)) this.#topicDetail.remove(id);
  };

  internal_dispatchTopic = (payload: ChatTopicDispatch, action?: any): void => {
    void action;
    if (payload.type === 'addTopic' && payload.optimistic && payload.value.id) {
      const id = payload.value.id;
      if (!this.#get().creatingTopicIds.includes(id)) {
        this.#set(
          (state) => ({ creatingTopicIds: [...state.creatingTopicIds, id] }),
          false,
          n('creatingTopic/register'),
        );
      }
    } else if (
      (payload.type === 'replaceTopicId' || payload.type === 'deleteTopic') &&
      this.#get().creatingTopicIds.includes(payload.id)
    ) {
      this.#set(
        (state) => ({
          creatingTopicIds: state.creatingTopicIds.filter((creating) => creating !== payload.id),
        }),
        false,
        n('creatingTopic/release'),
      );
    }

    const { activeAgentId, activeGroupId } = this.#get();
    const scopedAgentId = payload.scope ? payload.agentId : (payload.agentId ?? activeAgentId);
    const scopedGroupId = payload.scope ? payload.groupId : (payload.groupId ?? activeGroupId);
    const key =
      payload.containerKey ??
      topicMapKey({
        agentId: scopedAgentId,
        groupId: scopedGroupId,
        scope: payload.scope,
      });

    switch (payload.type) {
      case 'updateTopic': {
        this.#topicEntity.update(payload.id, patchTopic(payload.value));
        return;
      }
      case 'deleteTopic': {
        this.#topicEntity.remove(payload.id);
        return;
      }
      case 'addTopic': {
        this.#topicList.update(key, (bucket) => applyTopicDispatchToBucket(bucket, payload), {
          persist: false,
        });
        this.#topicAgentView.update(
          key,
          (bucket) => bucket && applyTopicDispatchToBucket(bucket, payload),
          { persist: false },
        );
        return;
      }
      case 'replaceTopicId': {
        for (const slice of [this.#topicList, this.#topicAgentView])
          slice.update(key, (bucket) => applyTopicDispatchToBucket(bucket, payload), {
            persist: false,
          });
        const detail = this.#get().topicDetailMap[payload.id];
        if (detail && payload.nextId !== payload.id) {
          this.#topicDetail.remove(payload.id);
          this.#topicDetail.update(
            payload.nextId,
            () => ({ ...detail, ...payload.value, id: payload.nextId }),
            { persist: false },
          );
        }
      }
    }
  };

  internal_updateTopics = (
    agentId: string | undefined,
    params: {
      append?: boolean;
      currentPage?: number;
      groupId?: string;
      items: ChatTopic[];
      pageSize: number;
      total: number;
    },
  ): void => {
    const { total, pageSize, currentPage = 0, append = false, groupId } = params;
    const key = topicMapKey({ agentId, groupId });

    this.#topicList.update(
      key,
      (currentData) => {
        const items = this.#reconcileFetchedTopics(
          params.items,
          append ? undefined : currentData?.items,
          'cache',
        );
        const nextItems = append ? [...(currentData?.items || []), ...items] : items;

        return {
          currentPage,
          excludeStatuses: currentData?.excludeStatuses,
          excludeTriggers: currentData?.excludeTriggers,
          hasMore: total > nextItems.length,
          isInbox: currentData?.isInbox,
          isExpandingPageSize: false,
          isLoadingMore: false,
          items: nextItems,
          onlyMine: currentData?.onlyMine,
          pageSize,
          sortBy: currentData?.sortBy,
          total,
        };
      },
      { persist: false },
    );
  };

  internal_updateTopicData = (key: string, data: Partial<TopicData>): void => {
    this.#topicList.update(key, (currentData) => currentData && { ...currentData, ...data }, {
      persist: false,
    });
  };
}

export type ChatTopicAction = Pick<ChatTopicActionImpl, keyof ChatTopicActionImpl>;
