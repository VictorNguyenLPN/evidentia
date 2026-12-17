'use client';

import { Center, Flexbox, ScrollArea } from '@lobehub/ui';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { useChangelogIndex, useChangelogStore } from '@/store/changelog';

import { ChangelogContent } from './ChangelogContent';

const SCROLL_HEIGHT = 'min(80vh, 760px)';

const ChangelogModalContent = memo(() => {
  const { t } = useTranslation('changelog');
  const { error, isValidating, revalidate } = useChangelogStore((s) => s.useFetchChangelogIndex)();
  const data = useChangelogIndex();

  return (
    <ScrollArea disableContentFit scrollFade style={{ height: SCROLL_HEIGHT }}>
      <AsyncBoundary
        data={data}
        empty={<Center style={{ height: SCROLL_HEIGHT }}>{t('empty')}</Center>}
        error={error}
        isEmpty={data?.length === 0}
        isLoading={isValidating}
        onRetry={revalidate}
      >
        <Flexbox gap={16} padding={16} style={{ width: '100%' }}>
          <ChangelogContent data={data || []} />
        </Flexbox>
      </AsyncBoundary>
    </ScrollArea>
  );
});

ChangelogModalContent.displayName = 'ChangelogModalContent';

export { ChangelogModalContent };
