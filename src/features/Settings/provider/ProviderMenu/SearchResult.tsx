'use client';

import isEqual from 'fast-deep-equal';
import { memo, useMemo } from 'react';

import { useAiInfraStore } from '@/store/aiInfra';

import { ProviderItem } from './Item';
import { ProviderSearchResults } from './Section';

const SearchResult = memo((props: { onProviderSelect?: (key: string) => void }) => {
  const { onProviderSelect = () => {} } = props;

  const searchKeyword = useAiInfraStore((s) => s.providerSearchKeyword);
  const aiProviderList = useAiInfraStore((s) => s.aiProviderList, isEqual);

  // Use useMemo to optimize filtering performance
  const filteredProviders = useMemo(() => {
    const keyword = searchKeyword.toLowerCase().trim();

    return aiProviderList.filter(
      (provider) =>
        provider.id.toLowerCase().includes(keyword) ||
        provider.name?.toLowerCase().includes(keyword) ||
        provider.description?.toLowerCase().includes(keyword),
    );
  }, [searchKeyword, aiProviderList]);

  return (
    <ProviderSearchResults>
      {filteredProviders.map((item) => (
        <ProviderItem {...item} key={item.id} onClick={onProviderSelect} />
      ))}
    </ProviderSearchResults>
  );
});

export { SearchResult };
