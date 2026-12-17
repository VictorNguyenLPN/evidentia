import type { SearchQuery, UniformSearchResponse } from '@lobechat/types';
import { Button, Flexbox } from '@lobehub/ui';
import { uniq } from 'es-toolkit/compat';
import { Edit2Icon } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { useChatStore } from '@/store/chat';
import { chatToolSelectors } from '@/store/chat/selectors';

import { EngineAvatarGroup } from '../../../components/EngineAvatar';
import SearchBar from '../../../components/SearchBar';

interface SearchQueryViewProps {
  args: SearchQuery;
  editing: boolean;
  messageId: string;
  pluginState?: UniformSearchResponse;
  setEditing: (editing: boolean) => void;
}

const SearchQueryView = memo<SearchQueryViewProps>(
  ({ messageId, args, pluginState, setEditing, editing }) => {
    const loading = useChatStore(chatToolSelectors.isSearXNGSearching(messageId));
    const searchResults = pluginState?.results || [];

    const { t } = useTranslation(['tool', 'common']);

    const engines = uniq(searchResults.flatMap((result) => result.engines ?? []));
    const defaultEngines = engines.length > 0 ? engines : args?.searchEngines || [];

    return editing ? (
      <SearchBar
        defaultCategories={args?.searchCategories}
        defaultEngines={defaultEngines}
        defaultQuery={args?.query}
        defaultTimeRange={args?.searchTimeRange}
        messageId={messageId}
        searchAddon={
          <Button size={'small'} variant={'outline'} onClick={() => setEditing(false)}>
            {t('cancel', { ns: 'common' })}
          </Button>
        }
        onSearch={() => setEditing(false)}
      />
    ) : !loading && searchResults.length > 0 ? (
      <Flexbox horizontal align={'center'} gap={8} justify={'space-between'}>
        <Button icon={Edit2Icon} size={'small'} variant={'ghost'} onClick={() => setEditing(true)}>
          {t('search.editQuery')}
        </Button>
        {defaultEngines.length > 0 && <EngineAvatarGroup engines={defaultEngines} />}
      </Flexbox>
    ) : null;
  },
);

export default SearchQueryView;
