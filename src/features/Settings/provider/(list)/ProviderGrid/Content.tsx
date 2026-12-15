import { Flexbox, Grid, Text } from '@lobehub/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';

import { ProviderCard } from './Card';
import { ProviderGridSection } from './Section';

export const ProviderGridContent = ({
  custom,
  disabled,
  enabled,
  orderedGrid,
}: {
  custom?: ReactNode[];
  disabled: ReactNode[];
  enabled: ReactNode[];
  orderedGrid?: ReactNode;
}) => {
  const { t } = useTranslation('modelProvider');
  const columns = useIsMobileWeb() ? 1 : 3;

  return (
    <>
      <ProviderGridSection count={enabled.length} title={t('list.title.enabled')}>
        {orderedGrid ?? (
          <Grid gap={16} rows={columns}>
            {enabled}
          </Grid>
        )}
      </ProviderGridSection>
      {!!custom?.length && (
        <ProviderGridSection count={custom.length} title={t('list.title.custom')}>
          <Grid gap={16} rows={columns}>
            {custom}
          </Grid>
        </ProviderGridSection>
      )}
      <ProviderGridSection count={disabled.length} title={t('list.title.disabled')}>
        <Grid gap={16} rows={columns}>
          {disabled}
        </Grid>
      </ProviderGridSection>
    </>
  );
};

const skeletonKeys = Array.from({ length: 12 }, (_, index) => `provider-loading-${index}`);

export const ProviderGridSkeleton = () => {
  const { t } = useTranslation('modelProvider');
  const columns = useIsMobileWeb() ? 1 : 3;

  return (
    <Flexbox gap={24} paddingBlock="0 16px">
      <Flexbox horizontal align="center" gap={4}>
        <Text strong style={{ fontSize: 16 }}>
          {t('list.title.enabled')}
        </Text>
      </Flexbox>
      <Grid gap={16} rows={columns}>
        {skeletonKeys.map((id) => (
          <ProviderCard loading enabled={false} id={id} key={id} source="builtin" />
        ))}
      </Grid>
    </Flexbox>
  );
};
