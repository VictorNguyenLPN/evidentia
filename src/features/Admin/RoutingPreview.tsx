import { MANAGED_PROVIDER_ID } from '@lobechat/const';
import { Button, Flexbox, Input, Text } from '@lobehub/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { adminActions } from '@/store/admin/action';
import { adminRoutingPreviewResource } from '@/store/admin/projection';
import { useAdminStore } from '@/store/admin/store';

export const RoutingPreview = ({ viewerId }: { viewerId: string }) => {
  const { t } = useTranslation('common');
  const [model, setModel] = useState('');
  const [provider, setProvider] = useState(MANAGED_PROVIDER_ID);
  const [params, setParams] = useState<{ model: string; provider: string; viewerId: string }>();
  const sync = adminActions.useFetchRoutingPreview(params ?? null);
  const preview = useAdminStore((s) =>
    params ? s.routingPreviewEntries[adminRoutingPreviewResource.key(params)] : undefined,
  );
  return (
    <Flexbox gap={8}>
      <Flexbox
        horizontal
        as="form"
        gap={8}
        wrap="wrap"
        onSubmit={(event) => {
          event.preventDefault();
          if (model.trim() && provider.trim())
            setParams({ model: model.trim(), provider: provider.trim(), viewerId });
        }}
      >
        <Input
          aria-label={t('admin.db.embeddingModel')}
          maxLength={256}
          placeholder={t('admin.db.embeddingModel')}
          value={model}
          onChange={(event) => setModel(event.target.value)}
        />
        <Input
          aria-label={t('admin.db.embeddingProvider')}
          maxLength={256}
          placeholder={t('admin.db.embeddingProvider')}
          value={provider}
          onChange={(event) => setProvider(event.target.value)}
        />
        <Button disabled={!model.trim() || !provider.trim()} htmlType="submit">
          {t('admin.routingPreview')}
        </Button>
      </Flexbox>
      {params && (
        <AsyncBoundary
          data={preview}
          error={sync.error}
          isLoading={!preview && !sync.error}
          onRetry={sync.revalidate}
        >
          {preview && (
            <Flexbox gap={4}>
              <Text strong>
                {params.model} · {params.provider}
              </Text>
              <Text>
                {t('admin.routingPinned')} ·{' '}
                {preview.pinned.join(' → ') || t('admin.routingNoProvider')}
              </Text>
              <Text>
                {t('admin.routingEnabled')} ·{' '}
                {preview.routed.join(' → ') || t('admin.routingNoProvider')}
              </Text>
            </Flexbox>
          )}
        </AsyncBoundary>
      )}
    </Flexbox>
  );
};
