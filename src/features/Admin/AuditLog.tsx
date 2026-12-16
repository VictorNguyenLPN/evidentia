import { Button, CopyButton, Empty, Flexbox, Input, Text } from '@lobehub/ui';
import { useDebounce } from 'ahooks';
import { useTranslation } from 'react-i18next';
import { useOutletContext, useSearchParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { DocumentList } from '@/components/DocumentList';
import type { LiteTableColumn } from '@/components/LiteTable';
import { ADMIN_PAGE_SIZE } from '@/const/admin';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import type { AdminAuditPage } from '@/services/admin';
import { adminActions } from '@/store/admin/action';
import { adminAuditPageResource } from '@/store/admin/projection';
import { useAdminStore } from '@/store/admin/store';

import { AdminAccessError } from './AccessError';

type Event = AdminAuditPage['items'][number];

export const AuditLog = () => {
  const { t, i18n } = useTranslation('common');
  const viewerId = useOutletContext<string>();
  const mobile = useIsMobileWeb();
  const [search, setSearch] = useSearchParams();
  const offset = Math.min(
    100_000,
    Math.max(0, Number.parseInt(search.get('offset') ?? '', 10) || 0),
  );
  const target = useDebounce(search.get('target')?.trim().slice(0, 255), { wait: 250 });
  const actorId = useDebounce(search.get('actorId')?.trim().slice(0, 255), { wait: 250 });
  const action = useDebounce(search.get('action')?.trim().slice(0, 100), { wait: 250 });
  const dateFilter = (key: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(search.get(key) ?? '') ? search.get(key)! : undefined;
  const from = dateFilter('from');
  const through = dateFilter('through');
  const params = { action, actorId, from, offset, target, through, viewerId };
  const sync = adminActions.useFetchAuditPage(params);
  const page = useAdminStore((s) => s.auditPageEntries[adminAuditPageResource.key(params)]);
  const { status } = normalizeAsyncError(sync.error);
  if (status === 401 || status === 403) return <AdminAccessError status={status} />;

  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: 'short',
    timeStyle: 'short',
  });
  const change = (key: string, value: string) =>
    setSearch(
      (previous) => {
        if (key !== 'offset') previous.delete('offset');
        if (value) previous.set(key, value);
        else previous.delete(key);
        return previous;
      },
      { replace: true },
    );
  const columns: LiteTableColumn<Event>[] = [
    {
      key: 'action',
      listSlot: 'title',
      render: (event) => <Text strong>{event.action}</Text>,
      title: t('admin.auditAction'),
    },
    {
      key: 'actor',
      listSlot: 'extra',
      render: (event) => (
        <Flexbox horizontal align="center" gap={4}>
          <Text>{event.actorId}</Text>
          <CopyButton content={event.actorId} size="small" />
        </Flexbox>
      ),
      title: t('admin.auditActor'),
    },
    {
      key: 'target',
      listSlot: 'extra',
      render: (event) => (
        <Flexbox horizontal align="center" gap={4}>
          <Text>{event.target}</Text>
          <CopyButton content={event.target} size="small" />
        </Flexbox>
      ),
      title: t('admin.auditTarget'),
    },
    {
      key: 'time',
      render: (event) => date.format(new Date(event.createdAt)),
      title: t('admin.auditTime'),
    },
    {
      key: 'details',
      listSlot: 'extra',
      render: (event) => (
        <details>
          <summary>{t('admin.auditDetails')}</summary>
          {!!event.reason && <Text>{event.reason}</Text>}
          {Object.entries(event.details ?? {}).map(([key, value]) => (
            <div key={key}>
              <Text type="secondary">{key}</Text>{' '}
              <Text>{value === null ? '—' : String(value)}</Text>
            </div>
          ))}
          <Flexbox horizontal align="center" gap={4}>
            <Text fontSize={12}>{event.id}</Text>
            <CopyButton content={event.id} size="small" />
          </Flexbox>
        </details>
      ),
      title: t('admin.auditDetails'),
    },
  ];
  return (
    <Flexbox gap={16}>
      <Flexbox horizontal gap={8} wrap="wrap">
        {(
          [
            ['action', 'admin.auditAction'],
            ['actorId', 'admin.auditActor'],
            ['target', 'admin.auditTarget'],
          ] as const
        ).map(([key, label]) => (
          <Input
            aria-label={t(label)}
            key={key}
            maxLength={key === 'action' ? 100 : 255}
            placeholder={t(label)}
            value={search.get(key) ?? ''}
            onChange={(event) => change(key, event.target.value)}
          />
        ))}
        <Button loading={sync.isValidating} onClick={sync.revalidate}>
          {t('admin.db.refresh')}
        </Button>
      </Flexbox>
      <Flexbox horizontal gap={8} wrap="wrap">
        <label>
          {t('admin.auditFrom')}{' '}
          <input
            type="date"
            value={from ?? ''}
            onChange={(event) => change('from', event.target.value)}
          />
        </label>
        <label>
          {t('admin.auditUntil')}{' '}
          <input
            type="date"
            value={through ?? ''}
            onChange={(event) => change('through', event.target.value)}
          />
        </label>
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
          compactAt={820}
          documents={page?.items}
          empty={<Empty description={t('admin.noAuditEvents')} />}
          label={t('admin.auditLog')}
          mobile={mobile}
          mobileMetadata={(row) => date.format(new Date(row.createdAt))}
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
