'use client';

import { AccordionRoot, Flexbox } from '@lobehub/ui';
import isEqual from 'fast-deep-equal';
import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useAiInfraStore } from '@/store/aiInfra';

import { ProviderItem } from './Item';
import { ProviderSection } from './Section';

const SearchResult = memo((props: { onProviderSelect?: (key: string) => void }) => {
  const { onProviderSelect = () => {} } = props;
  const { t } = useTranslation('modelProvider');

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
    <AccordionRoot defaultValue={['results']} indicatorPlacement={'inline'}>
      <ProviderSection contextMenuItems={[]} title={t('menu.results')} value={'results'}>
        {filteredProviders.length === 0 ? (
          <Flexbox align="center" justify="center" padding={16}>
            {t('menu.notFound')}
          </Flexbox>
        ) : (
          filteredProviders.map((item) => (
            <ProviderItem {...item} key={item.id} onClick={onProviderSelect} />
          ))
        )}
      </ProviderSection>
    </AccordionRoot>
  );
});

export { SearchResult };
