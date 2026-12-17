import { Button, confirmModal, Flexbox, Switch, Text } from '@lobehub/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext } from 'react-router';

import { AsyncError } from '@/components/AsyncError';
import { AutoSaveHint } from '@/components/Editor/AutoSaveHint';
import { useSaveState } from '@/hooks/useSaveState';
import { adminActions } from '@/store/admin/action';
import { useAdminStore } from '@/store/admin/store';

import { RoutingPreview } from './RoutingPreview';

export const ProviderRoutingToggle = () => {
  const { t } = useTranslation(['modelProvider', 'common']);
  const [previewOpen, setPreviewOpen] = useState(false);
  const viewerId = useOutletContext<string>();
  const sync = adminActions.useFetchProviderRouting(viewerId);
  const settings = useAdminStore((state) => state.providerRouting[viewerId]);
  const { lastSavedAt, retry, save, status } = useSaveState();
  const saving = status === 'saving';

  return (
    <Flexbox as="section" gap={8}>
      <Flexbox horizontal align="center" gap={16} justify="space-between">
        <Flexbox gap={4}>
          <Text strong>{t('routing.title')}</Text>
          <Text fontSize={13} type="secondary">
            {t('routing.description')}
          </Text>
        </Flexbox>
        <Switch
          aria-label={t('routing.title')}
          disabled={!settings || saving}
          loading={saving || (!settings && sync.isValidating)}
          value={settings?.enabled ?? false}
          onChange={(enabled) => {
            if (!settings || saving) return;
            confirmModal({
              content: t('common:admin.routingConfirm'),
              onOk: () => save(() => adminActions.setProviderRouting(viewerId, enabled)),
              title: t('routing.title'),
            });
          }}
        />
      </Flexbox>
      {viewerId && (
        <Flexbox align="start" gap={8}>
          <Button
            aria-expanded={previewOpen}
            size="small"
            onClick={() => setPreviewOpen(!previewOpen)}
          >
            {t('common:admin.routingPreview')}
          </Button>
          {previewOpen && <RoutingPreview viewerId={viewerId} />}
        </Flexbox>
      )}
      {status !== 'idle' && (
        <AutoSaveHint lastUpdatedTime={lastSavedAt} saveStatus={status} onRetry={retry} />
      )}
      {!!sync.error && (
        <AsyncError
          error={sync.error}
          retrying={sync.isValidating}
          variant="inline"
          onRetry={sync.revalidate}
        />
      )}
    </Flexbox>
  );
};
