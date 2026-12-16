import { Button, CopyButton, Empty, Flexbox, Select, Tag, Text } from '@lobehub/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext, useSearchParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { DocumentList } from '@/components/DocumentList';
import type { LiteTableColumn } from '@/components/LiteTable';
import { ADMIN_PAGE_SIZE } from '@/const/admin';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import { type AdminOperationPage, type adminService } from '@/services/admin';
import { adminActions } from '@/store/admin/action';
import { adminOperationPageResource } from '@/store/admin/projection';
import { useAdminStore } from '@/store/admin/store';

import { AdminAccessError } from './AccessError';

const kinds = ['deleteUser', 'publicLawEmbedding'] as const;
const states = ['queued', 'running', 'pausing', 'paused', 'failed', 'done', 'cancelled'] as const;
type Operation = AdminOperationPage['items'][number];
type Action = Parameters<typeof adminService.controlOperation>[1];

const OperationActions = ({ operation }: { operation: Operation }) => {
  const { t } = useTranslation('common');
  const [pending, setPending] = useState<Action>();
  const [error, setError] = useState<unknown>();
  const { id, kind, state } = operation;
  const actions: Action[] = [];
  if (kind === 'publicLawEmbedding' && (state === 'queued' || state === 'running'))
    actions.push('pause');
  if (state === 'paused' || state === 'failed') actions.push('resume');
  if (state === 'queued' || (kind === 'publicLawEmbedding' && ['paused', 'failed'].includes(state)))
    actions.push('cancel');
  if (!actions.length) return null;
  return (
    <Flexbox gap={4}>
      <Flexbox horizontal gap={4} wrap="wrap">
        {actions.map((action) => (
          <Button
            disabled={!!pending}
            key={action}
            loading={pending === action}
            size="small"
            onClick={async () => {
              setPending(action);
              setError(undefined);
              try {
                await adminActions.controlOperation(id, action);
              } catch (cause) {
                setError(cause);
              } finally {
                setPending(undefined);
              }
            }}
          >
            {t(`admin.operationAction.${action}`)}
          </Button>
        ))}
      </Flexbox>
      {!!error && <AsyncError error={error} variant="inline" />}
    </Flexbox>
  );
};

export const OperationList = () => {
  const { t, i18n } = useTranslation('common');
  const viewerId = useOutletContext<string>();
  const [search, setSearch] = useSearchParams();
  const mobile = useIsMobileWeb();
  const kind = kinds.find((value) => value === search.get('kind'));
  const state = states.find((value) => value === search.get('state'));
  const offset = Math.min(
    100_000,
    Math.max(0, Number.parseInt(search.get('offset') ?? '', 10) || 0),
  );
  const params = { kind, offset, state, viewerId };
  const sync = adminActions.useFetchOperationPage(params);
  const page = useAdminStore((s) => s.operationPageEntries[adminOperationPageResource.key(params)]);
  const { status } = normalizeAsyncError(sync.error);
  if (status === 401 || status === 403) return <AdminAccessError status={status} />;

  const change = (key: string, value?: string) =>
    setSearch((previous) => {
      if (key !== 'offset') previous.delete('offset');
      if (value) previous.set(key, value);
      else previous.delete(key);
      return previous;
    });
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: 'short',
    timeStyle: 'short',
  });
  const columns: LiteTableColumn<Operation>[] = [
    {
      key: 'kind',
      listSlot: 'title',
      render: (row) => (
        <Flexbox gap={2}>
          <Text strong>{t(`admin.operationKind.${row.kind}`)}</Text>
          <Text fontSize={12} type="secondary">
            {row.provider ? `${row.provider} / ${row.model}` : row.target}
          </Text>
          <Flexbox horizontal align="center" gap={4}>
            <Text fontSize={12} type="secondary">
              {row.id}
            </Text>
            <CopyButton content={row.id} size="small" />
          </Flexbox>
        </Flexbox>
      ),
      title: t('admin.operations'),
    },
    {
      key: 'state',
      listSlot: 'extra',
      render: (row) => (
        <Tag
          color={row.state === 'failed' ? 'error' : row.state === 'done' ? 'success' : undefined}
        >
          {t(`admin.operationState.${row.state}`)}
        </Tag>
      ),
      title: t('admin.status'),
    },
    {
      key: 'progress',
      listSlot: 'extra',
      render: (row) => (
        <Flexbox gap={2}>
          {row.kind === 'publicLawEmbedding' && (
            <Text>
              {row.total
                ? t('admin.db.ingestProgress', { done: row.embedded, total: row.total })
                : t('admin.db.ingestPreparing', { count: row.prepared })}
            </Text>
          )}
          {!!row.errorCode && (
            <Text type="danger">
              {t(`admin.operationError.${row.errorCode}`, { defaultValue: row.errorCode })}
            </Text>
          )}
        </Flexbox>
      ),
      title: t('admin.operationProgress'),
    },
    {
      key: 'updated',
      render: (row) => date.format(new Date(row.updatedAt)),
      title: t('admin.lastCheck'),
    },
    {
      key: 'actions',
      listSlot: 'actions',
      render: (row) => <OperationActions operation={row} />,
      title: t('admin.columns.actions'),
    },
  ];

  return (
    <Flexbox gap={16}>
      <Flexbox horizontal gap={8} wrap="wrap">
        <Select
          aria-label={t('admin.operations')}
          value={kind ?? ''}
          options={[
            { label: t('admin.allOperations'), value: '' },
            ...kinds.map((value) => ({ label: t(`admin.operationKind.${value}`), value })),
          ]}
          onSelect={(value) => change('kind', value)}
        />
        <Select
          aria-label={t('admin.status')}
          value={state ?? ''}
          options={[
            { label: t('admin.allStatuses'), value: '' },
            ...states.map((value) => ({ label: t(`admin.operationState.${value}`), value })),
          ]}
          onSelect={(value) => change('state', value)}
        />
        <Button loading={sync.isValidating && !page} onClick={sync.revalidate}>
          {t('admin.db.refresh')}
        </Button>
      </Flexbox>
      <AsyncBoundary
        data={page}
        error={sync.error}
        isLoading={!page && !sync.error}
        onRetry={sync.revalidate}
      >
        {!!sync.error && (
          <AsyncError error={sync.error} variant="inline" onRetry={sync.revalidate} />
        )}
        <DocumentList
          columns={columns}
          compactAt={780}
          documents={page?.items}
          empty={<Empty description={t('admin.noOperations')} />}
          label={t('admin.operations')}
          mobile={mobile}
          mobileMetadata={(row) => date.format(new Date(row.updatedAt))}
        />
      </AsyncBoundary>
      {(offset > 0 || page?.hasMore) && (
        <Flexbox horizontal gap={8} justify="flex-end">
          <Button
            disabled={offset === 0}
            onClick={() => change('offset', String(Math.max(0, offset - ADMIN_PAGE_SIZE)))}
          >
            {t('admin.previousPage')}
          </Button>
          <Button
            disabled={!page?.hasMore}
            onClick={() => change('offset', String(offset + ADMIN_PAGE_SIZE))}
          >
            {t('admin.nextPage')}
          </Button>
        </Flexbox>
      )}
    </Flexbox>
  );
};
