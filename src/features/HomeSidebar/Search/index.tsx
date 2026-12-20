'use client';

import { AGENT_CHAT_TOPIC_URL, GROUP_CHAT_TOPIC_URL } from '@lobechat/const';
import { SHARED_LEGAL_MAX_QUERY_LENGTH } from '@lobechat/types';
import { createModal, Flexbox, Icon, Input, Text, Tooltip, useModalContext } from '@lobehub/ui';
import { useDebounce } from 'ahooks';
import { FilesIcon, MessagesSquareIcon, Search } from 'lucide-react';
import { type Ref, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getActiveWorkspaceSlug } from '@/business/client/hooks/useActiveWorkspaceSlug';
import { AsyncBoundary } from '@/components/AsyncBoundary';
import { ModalBody, ModalSection } from '@/components/ModalLayout';
import { FavoriteIcon } from '@/features/Favorites/FavoriteIcon';
import { legalChatPath } from '@/features/LegalChat/navigation';
import { NavItem } from '@/features/NavPanel/components/NavItem';
import { SkeletonList } from '@/features/NavPanel/components/SkeletonList';
import { useCloseMobileNavDrawer } from '@/features/NavPanel/MobileDrawerContext';
import { publicDocumentPath } from '@/features/ResourceLibraries/paths';
import { buildFilePath, buildPagePath } from '@/features/ResourceManager/utils/resourcePath';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import type { SidebarSearchResult } from '@/services/sidebarSearch';
import { useAgentStore } from '@/store/agent';
import { builtinAgentSelectors } from '@/store/agent/selectors';
import { useHomeStore } from '@/store/home';
import { homeRecentSelectors } from '@/store/home/selectors';
import { HOME_TOPIC_RECENTS_PARAMS } from '@/store/home/slices/recent/action';
import { createRecentQueryKey } from '@/store/home/slices/recent/initialState';
import {
  sidebarSearchActions,
  sidebarSearchSelectors,
  useSidebarSearchStore,
} from '@/store/sidebarSearch';

const RECENT_CHATS_KEY = createRecentQueryKey(HOME_TOPIC_RECENTS_PARAMS.limit, {
  types: HOME_TOPIC_RECENTS_PARAMS.types,
  view: HOME_TOPIC_RECENTS_PARAMS.view,
});

const resultLabels = {
  file: 'sidebarSearch.document',
  law: 'navigation.law',
  page: 'cmdk.search.page',
  topic: 'cmdk.search.topic',
} as const;

const resultPath = (result: SidebarSearchResult, inboxAgentId?: string | null) => {
  switch (result.type) {
    case 'file': {
      return buildFilePath(result.id, getActiveWorkspaceSlug());
    }
    case 'law': {
      return publicDocumentPath(result.id);
    }
    case 'page': {
      return buildPagePath(result.id, getActiveWorkspaceSlug());
    }
    case 'topic': {
      if (result.groupId) return GROUP_CHAT_TOPIC_URL(result.groupId, result.id);
      if (result.projectId)
        return legalChatPath({ projectId: result.projectId, topicId: result.id });
      return result.agentId && result.agentId !== inboxAgentId
        ? AGENT_CHAT_TOPIC_URL(result.agentId, result.id)
        : legalChatPath({ topicId: result.id });
    }
  }
};

interface SearchRowProps {
  fileName?: string;
  onClick: () => void;
  title: string;
  type: SidebarSearchResult['type'];
}

const SearchRow = ({ fileName, onClick, title, type }: SearchRowProps) => {
  const { t } = useTranslation(['common', 'chat']);
  const displayTitle =
    title || t(type === 'topic' ? 'chat:topic.defaultTitle' : 'sidebarSearch.untitled');
  const icon =
    type === 'topic' ? (
      MessagesSquareIcon
    ) : type === 'law' ? (
      FilesIcon
    ) : (
      <FavoriteIcon title={fileName} type={type} />
    );

  return (
    <Tooltip title={displayTitle}>
      <NavItem
        aria-label={`${t(resultLabels[type])}: ${displayTitle}`}
        as="button"
        icon={icon}
        style={{ textAlign: 'start' }}
        title={displayTitle}
        onClick={onClick}
      />
    </Tooltip>
  );
};

interface SearchModalContentProps {
  inputRef: Ref<HTMLInputElement>;
  navigate: (path: string) => void;
}

const SearchModalContent = ({ inputRef, navigate }: SearchModalContentProps) => {
  const { t } = useTranslation('common');
  const { close } = useModalContext();
  const inboxAgentId = useAgentStore(builtinAgentSelectors.inboxAgentId);
  const [input, setInput] = useState('');
  const keyword = input.trim();
  const debounced = useDebounce(keyword, { wait: 250 });
  const query = debounced === keyword ? debounced : undefined;
  const searching = !!keyword;
  const searchSync = sidebarSearchActions.useFetchResults(query);
  const results = useSidebarSearchStore(sidebarSearchSelectors.results(query));
  const recentsSync = useHomeStore((s) => s.useFetchHomeTopicRecents)(!searching);
  const recents = useHomeStore(homeRecentSelectors.query(RECENT_CHATS_KEY));
  const data = searching ? results : recents;
  const sync = searching ? searchSync : recentsSync;

  const open = (path: string) => {
    close();
    navigate(path);
  };

  return (
    <ModalBody>
      <Input
        allowClear
        aria-label={t('navigation.search')}
        maxLength={SHARED_LEGAL_MAX_QUERY_LENGTH}
        placeholder={t('sidebarSearch.placeholder')}
        prefix={<Icon icon={Search} />}
        ref={inputRef}
        value={input}
        onChange={(event) => setInput(event.target.value)}
      />
      <ModalSection heading={t(searching ? 'cmdk.search.searching' : 'sidebarSearch.recentChats')}>
        <Flexbox gap={1} style={{ maxHeight: 'min(48dvh, 380px)', overflowY: 'auto' }}>
          <AsyncBoundary
            data={data}
            error={sync.error}
            errorVariant="inline"
            isEmpty={data?.length === 0}
            isLoading={data === undefined && (!sync.error || sync.isValidating)}
            loading={<SkeletonList rows={3} />}
            empty={
              <Text style={{ paddingBlock: 12 }} type="secondary">
                {t(searching ? 'cmdk.noResults' : 'sidebarSearch.noRecentChats')}
              </Text>
            }
            onRetry={sync.revalidate}
          >
            {searching
              ? results?.map((result) => (
                  <SearchRow
                    fileName={result.type === 'file' ? result.name : undefined}
                    key={`${result.type}:${result.id}`}
                    title={result.title}
                    type={result.type}
                    onClick={() => open(resultPath(result, inboxAgentId))}
                  />
                ))
              : recents
                  ?.slice(0, 8)
                  .map((recent) => (
                    <SearchRow
                      key={recent.id}
                      title={recent.title}
                      type="topic"
                      onClick={() =>
                        open(
                          recent.projectId ||
                            recent.agentId === inboxAgentId ||
                            recent.routePath === '/'
                            ? legalChatPath({ projectId: recent.projectId, topicId: recent.id })
                            : recent.routePath,
                        )
                      }
                    />
                  ))}
          </AsyncBoundary>
        </Flexbox>
      </ModalSection>
    </ModalBody>
  );
};

export const SidebarSearchButton = () => {
  const { t } = useTranslation('common');
  const closeDrawer = useCloseMobileNavDrawer();
  const navigate = useWorkspaceAwareNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const title = t('navigation.search');

  return (
    <NavItem
      aria-haspopup="dialog"
      as="button"
      icon={Search}
      style={{ textAlign: 'start' }}
      title={title}
      onClick={() => {
        closeDrawer?.();
        createModal({
          content: <SearchModalContent inputRef={inputRef} navigate={navigate} />,
          footer: null,
          initialFocus: inputRef,
          title,
          width: 'min(92vw, 720px)',
        });
      }}
    />
  );
};
