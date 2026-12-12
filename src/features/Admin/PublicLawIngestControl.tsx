import type { FilesConfigItem } from '@lobechat/types';
import { Button, Flexbox, Progress, Text } from '@lobehub/ui';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { ADMIN_PUBLIC_LAW_CUSTOM_PROVIDER } from '@/const/admin';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import { adminActions } from '@/store/admin/action';
import { legalDocumentActions } from '@/store/legalDocument/action';
import type {
  AdminPublicLawIngestBatch,
  AdminPublicLawIngestConfig,
  AdminPublicLawProviderCredentials,
} from '@/types/adminDatabase';

import { openPublicLawIngestModal } from './PublicLawIngestModal';

export const PublicLawIngestControl = ({
  available,
  config,
  onSettled,
}: {
  available: boolean;
  config: AdminPublicLawIngestConfig;
  onSettled: () => Promise<void>;
}) => {
  const { i18n, t } = useTranslation(['common', 'modelProvider']);
  const number = new Intl.NumberFormat(i18n.resolvedLanguage);
  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const [selection, setSelection] = useState<FilesConfigItem>();
  const [state, setState] = useState<'running' | 'pausing' | 'paused' | 'done' | 'failed'>();
  const [prepared, setPrepared] = useState(0);
  const [progress, setProgress] =
    useState<Extract<AdminPublicLawIngestBatch, { stage: 'embedding' }>>();
  const [error, setError] = useState<unknown>();
  const busy = state === 'running' || state === 'pausing';

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);

  const start = async (model: FilesConfigItem, credentials?: AdminPublicLawProviderCredentials) => {
    if (controller.current || !mounted.current) return;
    const task = new AbortController();
    controller.current = task;
    setSelection(model);
    setError(undefined);
    setPrepared(0);
    setProgress(undefined);
    setState('running');
    let dimensions: number | undefined;
    let done = false;
    let changed = false;
    try {
      while (!task.signal.aborted) {
        const batch = await adminActions.ingestPublicLawBatch({
          credentials,
          dimensions,
          selection: model,
        });
        changed = true;
        if (!mounted.current) break;
        if (batch.stage === 'preparing') {
          setPrepared((previous) => previous + batch.preparedDocuments);
        } else {
          setProgress(batch);
          dimensions = batch.dimensions ?? undefined;
          done = batch.embedded === batch.total;
          if (done) break;
        }
      }
      if (mounted.current) setState(done ? 'done' : 'paused');
    } catch (cause) {
      if (mounted.current) {
        setError(cause);
        setState('failed');
      }
    } finally {
      controller.current = null;
      await Promise.allSettled([
        changed && legalDocumentActions.refreshEmbeddingSummary(),
        mounted.current && onSettled(),
      ]);
    }
  };

  const label = config.mode === 'environment' ? config.selection : selection;
  const actionLabel =
    state === 'paused' || state === 'failed'
      ? 'admin.db.resumeIngest'
      : config.mode === 'manual'
        ? 'admin.db.chooseEmbeddingModel'
        : 'admin.db.startIngest';
  const progressLabel =
    state === 'pausing'
      ? t('admin.db.ingestPausing')
      : progress
        ? t('admin.db.ingestProgress', {
            done: number.format(progress.embedded),
            total: number.format(progress.total),
          })
        : t('admin.db.ingestPreparing', { count: number.format(prepared) });

  return (
    <Flexbox gap={8}>
      <Flexbox horizontal align="center" gap={8} wrap="wrap">
        <Button
          disabled={!available || busy || config.mode === 'invalid'}
          size="small"
          variant="primary"
          onClick={() => {
            if (config.mode === 'environment') void start(config.selection);
            else if (config.mode === 'manual') {
              openPublicLawIngestModal({
                initial: selection,
                onStart: (model, credentials) => void start(model, credentials),
                providers: config.providers,
              });
            }
          }}
        >
          {t(actionLabel)}
        </Button>
        {busy && (
          <Button
            disabled={state === 'pausing'}
            size="small"
            variant="text"
            onClick={() => {
              setState('pausing');
              controller.current?.abort();
            }}
          >
            {t('admin.db.pauseIngest')}
          </Button>
        )}
      </Flexbox>
      {config.mode === 'invalid' ? (
        <Text type="secondary">{t('admin.db.ingestConfigInvalid')}</Text>
      ) : (
        label && (
          <Text type="secondary">
            {label.provider === ADMIN_PUBLIC_LAW_CUSTOM_PROVIDER
              ? t('menu.addCustomProvider', { ns: 'modelProvider' })
              : label.provider}{' '}
            / {label.model}
          </Text>
        )
      )}
      {state && (
        <Flexbox aria-live="polite" gap={4}>
          <Text type="secondary">
            {state === 'done' || state === 'paused'
              ? t(state === 'done' ? 'admin.db.ingestDone' : 'admin.db.ingestPaused', {
                  progress: progressLabel,
                })
              : state !== 'failed' && progressLabel}
          </Text>
          {!!progress?.total && (
            <Progress
              aria-label={progressLabel}
              percent={(progress.embedded / progress.total) * 100}
              showInfo={false}
              size={6}
            />
          )}
        </Flexbox>
      )}
      {!!error && (
        <AsyncError
          align="start"
          error={error}
          variant="inline"
          title={t(
            normalizeAsyncError(error).status === 409
              ? 'admin.db.ingestBusy'
              : 'admin.db.ingestFailed',
          )}
        />
      )}
    </Flexbox>
  );
};
