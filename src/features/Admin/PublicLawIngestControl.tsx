import type { FilesConfigItem } from '@lobechat/types';
import { Button, Flexbox, Text } from '@lobehub/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { AsyncError } from '@/components/AsyncError';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import { adminActions } from '@/store/admin/action';
import type { AdminPublicLawIngestConfig } from '@/types/adminDatabase';

import { openPublicLawIngestModal } from './PublicLawIngestModal';

export const PublicLawIngestControl = ({
  available,
  config,
}: {
  available: boolean;
  config: AdminPublicLawIngestConfig;
}) => {
  const { t } = useTranslation('common');
  const [busy, setBusy] = useState(false);
  const [queued, setQueued] = useState(false);
  const [error, setError] = useState<unknown>();
  const start = async (selection: FilesConfigItem) => {
    if (busy) return;
    setBusy(true);
    setQueued(false);
    setError(undefined);
    try {
      await adminActions.startPublicLawIngest({ selection });
      setQueued(true);
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Flexbox gap={8}>
      <Flexbox horizontal align="center" gap={8} wrap="wrap">
        <Button
          disabled={!available || config.mode === 'invalid'}
          loading={busy}
          size="small"
          variant="primary"
          onClick={() => {
            if (config.mode === 'environment') void start(config.selection);
            if (config.mode === 'managed')
              openPublicLawIngestModal({
                onStart: (selection) => void start(selection),
                providers: config.providers,
              });
          }}
        >
          {t('admin.db.startIngest')}
        </Button>
        <Link to="/operations?kind=publicLawEmbedding">{t('admin.operations')}</Link>
      </Flexbox>
      {queued && <Text role="status">{t('admin.embeddingQueued')}</Text>}
      {config.mode === 'invalid' && (
        <Text type="secondary">{t('admin.db.ingestConfigInvalid')}</Text>
      )}
      {config.mode === 'environment' && (
        <Text type="secondary">
          {config.selection.provider} / {config.selection.model}
        </Text>
      )}
      {!!error &&
        (normalizeAsyncError(error).status === 409 ? (
          <Text role="alert">{t('admin.embeddingOperationOpen')}</Text>
        ) : (
          <AsyncError error={error} variant="inline" />
        ))}
    </Flexbox>
  );
};
