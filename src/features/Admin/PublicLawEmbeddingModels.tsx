import { Flexbox, Tag, Text } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';

import type { LiteTableColumn } from '@/components/LiteTable';
import { DocumentList } from '@/features/SharedLegal/DocumentList';
import type { AdminLegalEmbeddingCoverage, AdminLegalEmbeddingModel } from '@/types/adminDatabase';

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
      <DocumentList
        columns={columns}
        compactAt={720}
        empty={null}
        label={t('admin.db.coverageByModel')}
        mobile={mobile}
        documents={coverage.models.map((row) => ({
          ...row,
          id: JSON.stringify([row.provider, row.model, row.dimensions]),
        }))}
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
