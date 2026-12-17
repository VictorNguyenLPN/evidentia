import type { UniformSearchResponse } from '@lobechat/types';
import { Block, Button, Empty, Flexbox, Icon, ScrollShadow, Skeleton } from '@lobehub/ui';
import { Edit2Icon, SearchIcon } from 'lucide-react';
import { memo, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useIsMobile } from '@/hooks/useIsMobile';
import { useChatStore } from '@/store/chat';
import { chatToolSelectors } from '@/store/chat/selectors';

import { WebBrowsingManifest } from '../../../../manifest';
import SearchResultItem from './SearchResultItem';

const ITEM_HEIGHT = 80;
const ITEM_WIDTH = 160;
const PREVIEW_COUNT = 5;

interface SearchResultProps {
  editing: boolean;
  messageId: string;
  pluginState?: UniformSearchResponse;
  setEditing: (editing: boolean) => void;
}

const SearchResult = memo<SearchResultProps>(({ messageId, pluginState, setEditing, editing }) => {
  const loading = useChatStore(chatToolSelectors.isSearXNGSearching(messageId));
  const openToolUI = useChatStore((s) => s.openToolUI);
  const isMobile = useIsMobile();
  const [expanded, setExpanded] = useState(false);
  const remainingId = useId();
  const searchResults = pluginState?.results || [];
  const { t } = useTranslation(['tool', 'chat']);

  if (loading || !pluginState)
    return (
      <Flexbox horizontal gap={8}>
        {['1', '2', '3', '4', '5'].map((id) => (
          <Skeleton height={ITEM_HEIGHT} key={id} width={ITEM_WIDTH} />
        ))}
      </Flexbox>
    );

  if (searchResults.length === 0)
    return (
      <Block variant={'outlined'}>
        <Empty description={t('search.emptyResult')} icon={SearchIcon}>
          {!editing && (
            <Button
              icon={<Icon icon={Edit2Icon} />}
              size={'small'}
              type={'fill'}
              onClick={() => {
                setEditing(true);
              }}
            >
              {t('search.editQuery')}
            </Button>
          )}
        </Empty>
      </Block>
    );

  const remaining = searchResults.slice(PREVIEW_COUNT);
  return (
    <Flexbox align={'start'} gap={8}>
      <ScrollShadow
        horizontal
        gap={8}
        offset={8}
        orientation={'horizontal'}
        size={4}
        style={{ minHeight: ITEM_HEIGHT, width: '100%' }}
      >
        {searchResults.slice(0, PREVIEW_COUNT).map((result) => (
          <SearchResultItem
            key={result.url}
            style={{ minWidth: ITEM_WIDTH, width: ITEM_WIDTH }}
            {...result}
          />
        ))}
      </ScrollShadow>
      {remaining.length > 0 && (
        <Button
          aria-controls={isMobile ? remainingId : undefined}
          aria-expanded={isMobile ? expanded : undefined}
          size={'small'}
          variant={'ghost'}
          onClick={() => {
            if (isMobile) setExpanded((value) => !value);
            else openToolUI(messageId, WebBrowsingManifest.identifier);
          }}
        >
          {isMobile && expanded
            ? t('messageLongCollapse.collapse', { ns: 'chat' })
            : t('search.viewMoreResults', { results: remaining.length })}
        </Button>
      )}
      {isMobile && remaining.length > 0 && (
        <div hidden={!expanded} id={remainingId} style={{ width: '100%' }}>
          {expanded && (
            <Flexbox gap={8}>
              {remaining.map((result) => (
                <SearchResultItem key={result.url} style={{ minHeight: ITEM_HEIGHT }} {...result} />
              ))}
            </Flexbox>
          )}
        </div>
      )}
    </Flexbox>
  );
});

export default SearchResult;
