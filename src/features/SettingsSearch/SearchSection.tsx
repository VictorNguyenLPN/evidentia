'use client';

import { Center, cssVar, Icon, SearchBar } from '@lobehub/ui';
import { SearchIcon } from 'lucide-react';
import { memo, type PropsWithChildren } from 'react';
import { useTranslation } from 'react-i18next';

import { useNavItemMetrics } from '@/features/NavPanel/density';

import { SearchResults } from './SearchResults';
import { useImeAwareQuery } from './useImeAwareQuery';
import { type SettingsSearchScope, useSettingsSearch } from './useSettingsSearch';

/**
 * Self-contained settings-search unit: owns the query state, renders the
 * search bar, and swaps `children` (the category list) for live results while
 * a query is present. Living here (not in the route layout) also means the
 * search index — and the lazy pinyin dict — starts warming up as soon as the
 * sidebar mounts, well before the first keystroke.
 */
const SearchSection = memo<PropsWithChildren<{ scope: SettingsSearchScope }>>(
  ({ children, scope }) => {
    const { t } = useTranslation('setting');
    const { gap, iconBox, iconSize, paddingInline } = useNavItemMetrics();
    const { inputProps, query } = useImeAwareQuery();
    const { isIndexing, results } = useSettingsSearch(query, scope);

    const showResults = !!query.trim();

    return (
      <>
        <SearchBar
          allowClear
          placeholder={t('settingsSearch.placeholder')}
          // The input's 1px border counts toward the row inset.
          styles={{ input: { columnGap: gap, paddingInline: paddingInline - 1 } }}
          variant={'filled'}
          prefix={
            <Center width={iconBox}>
              <Icon color={cssVar.colorTextPlaceholder} icon={SearchIcon} size={iconSize} />
            </Center>
          }
          {...inputProps}
        />
        {showResults ? (
          <SearchResults isIndexing={isIndexing} query={query} results={results} />
        ) : (
          children
        )}
      </>
    );
  },
);

SearchSection.displayName = 'SettingsSearchSection';

export { SearchSection };
