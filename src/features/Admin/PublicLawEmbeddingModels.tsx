import { Flexbox, Select, Tag, Text } from '@lobehub/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DocumentList } from '@/components/DocumentList';
import type { LiteTableColumn } from '@/components/LiteTable';
import type { AdminLegalEmbeddingCoverage, AdminLegalEmbeddingModel } from '@/types/adminDatabase';

import { LegalRetrievalProbe } from './LegalRetrievalProbe';

type ModelRow = AdminLegalEmbeddingModel & { id: string };

export const PublicLawEmbeddingModels = ({
  coverage,
  mobile,
}: {
  coverage: AdminLegalEmbeddingCoverage;
  mobile: boolean;
}) => {
  const { i18n, t } = useTranslation('common');
  const number = new Intl.NumberFormat(i18n.resolvedLanguage);
  const eligible = coverage.eligibleDocumentCount;
  const [selectedId, setSelectedId] = useState<string>();
  const rows = coverage.models.map((row) => ({
    ...row,
    id: JSON.stringify([row.provider, row.model, row.dimensions]),
  }));
  const selected =
    rows.find(({ id }) => id === selectedId) ??
    rows.find(({ recommended }) => recommended) ??
    rows[0];
  const complete = (row: ModelRow) =>
    t('admin.db.modelDocuments', {
      completed: number.format(row.documentCount),
      eligible: number.format(eligible),
    });
  const columns: LiteTableColumn<ModelRow>[] = [
    {
      key: 'model',
      render: (row) => (
        <Flexbox gap={4}>
          <Flexbox horizontal align="center" gap={8} wrap="wrap">
            <Text weight={500}>{row.model}</Text>
            {row.recommended && <Tag>{t('admin.db.recommendedModel')}</Tag>}
          </Flexbox>
          <Text fontSize={12} type="secondary">
            {row.provider}
            {row.dimensions !== null &&
              ` · ${t('admin.db.vectorDimensions', { count: number.format(row.dimensions) })}`}
          </Text>
        </Flexbox>
      ),
      title: t('admin.db.embeddingModel'),
    },
    {
      key: 'documents',
      render: complete,
      title: t('admin.db.embeddedDocuments'),
      width: 195,
    },
    {
      key: 'vectors',
      render: (row) => number.format(row.vectorCount),
      title: t('admin.db.vectorCount'),
      width: 100,
    },
    {
      key: 'status',
      listSlot: 'extra',
      render: (row) => {
        if (!eligible) return <Tag>{t('admin.db.modelNotApplicable')}</Tag>;
        if (!row.vectorCount) return <Tag>{t('admin.db.modelNoEmbeddings')}</Tag>;
        return row.documentCount === eligible ? (
          <Tag color="success">{t('admin.db.modelComplete')}</Tag>
        ) : (
          <Tag color="warning">{t('admin.db.modelIncomplete')}</Tag>
        );
      },
      title: t('admin.status'),
    },
  ];

  return (
    <Flexbox gap={4}>
      <Text as="h3" fontSize={14} style={{ margin: 0 }} weight={600}>
        {t('admin.db.coverageByModel')}
      </Text>
      {selected && (
        <Flexbox gap={8}>
          <Select
            label={t('admin.db.coverageSelected')}
            value={selected.id}
            options={rows.map((row) => ({
              label: `${row.provider} / ${row.model}${row.dimensions ? ` · ${row.dimensions}` : ''}`,
              value: row.id,
            }))}
            onSelect={setSelectedId}
          />
          <Text>{complete(selected)}</Text>
          <Text type="secondary">
            {t('admin.db.missingChunks', {
              count: Math.max(0, coverage.eligibleChunkCount - selected.vectorCount),
            })}
          </Text>
          <LegalRetrievalProbe key={selected.id} selection={selected} />
        </Flexbox>
      )}
      <DocumentList
        columns={columns}
        compactAt={720}
        documents={rows}
        empty={null}
        label={t('admin.db.coverageByModel')}
        mobile={mobile}
        mobileMetadata={(row) =>
          t('admin.db.modelCoverage', {
            documents: complete(row),
            vectors: number.format(row.vectorCount),
          })
        }
      />
    </Flexbox>
  );
};
