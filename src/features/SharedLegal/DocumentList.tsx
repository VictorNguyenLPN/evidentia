import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { LiteTableColumn } from '@/components/LiteTable';
import { SkeletonBar } from '@/components/Skeleton/Bar';
import { densityTokens, sidebarRow } from '@/styles/density.stylex';
import { sx } from '@/styles/sx';
import type { SharedLegalDocumentSummary } from '@/types/legalDocument';

const NARROW = '@container (max-width: 720px)';

const styles = stylex.create({
  container: { containerType: 'inline-size', width: '100%' },
  table: { width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' },
  header: {
    paddingBlock: 8,
    paddingInline: densityTokens['--lobe-density-content-gap'],
    textAlign: 'start',
    fontSize: 12,
    fontWeight: 400,
    color: cssVar.colorTextTertiary,
    borderBlockEndWidth: 1,
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: cssVar.colorBorderSecondary,
  },
  row: {
    backgroundColor: { 'default': 'transparent', ':hover': cssVar.colorFillQuaternary },
    borderBlockEndWidth: 1,
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: cssVar.colorBorderSecondary,
  },
  cell: {
    paddingBlock: `calc((${sidebarRow.listRowHeight} - 20px) / 2)`,
    paddingInline: densityTokens['--lobe-density-content-gap'],
    fontSize: densityTokens['--lobe-density-font-size'],
    lineHeight: '20px',
    color: cssVar.colorTextSecondary,
    verticalAlign: 'middle',
    overflowWrap: 'anywhere',
  },
  desktopOnly: { display: { default: 'table-cell', [NARROW]: 'none' } },
  status: { width: { default: 170, [NARROW]: 'min(34%, 130px)' } },
  mobileList: { margin: 0, padding: 0, listStyleType: 'none' },
  mobileRow: { display: 'flex', flexDirection: 'column', gap: 4, paddingBlock: 12 },
  mobileMeta: { color: cssVar.colorTextSecondary, fontSize: 12, overflowWrap: 'anywhere' },
});

export const DocumentList = ({
  columns,
  documents = [],
  empty,
  loading = false,
  mobile = false,
}: {
  columns: LiteTableColumn<SharedLegalDocumentSummary>[];
  documents?: SharedLegalDocumentSummary[];
  empty: ReactNode;
  loading?: boolean;
  mobile?: boolean;
}) => {
  const { t } = useTranslation('file');
  if (!loading && documents.length === 0) return empty;

  if (mobile)
    return (
      <ul
        aria-busy={loading}
        aria-label={t('sharedLegal.title')}
        role={'list'}
        {...stylex.props(styles.mobileList)}
      >
        {loading
          ? Array.from({ length: 6 }, (_, index) => (
              <li key={index} {...stylex.props(styles.row, styles.mobileRow)}>
                <SkeletonBar height={36} />
              </li>
            ))
          : documents.map((document, index) => {
              const metadata = [document.issueDate, document.effectStatus].filter(Boolean);
              return (
                <li key={document.id} {...stylex.props(styles.row, styles.mobileRow)}>
                  {columns[0].render(document, index)}
                  {metadata.length > 0 && (
                    <span {...stylex.props(styles.mobileMeta)}>{metadata.join(' · ')}</span>
                  )}
                </li>
              );
            })}
      </ul>
    );

  const cellStyle = (key: string) => [
    (key === 'identity' || key === 'date') && styles.desktopOnly,
    key === 'status' && styles.status,
  ];

  return (
    <div aria-busy={loading} {...stylex.props(styles.container)}>
      <table aria-label={t('sharedLegal.title')} {...stylex.props(styles.table)}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                {...sx(
                  styles.header,
                  ...cellStyle(column.key),
                  column.key !== 'status' && { width: column.width },
                )}
              >
                {column.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading
            ? Array.from({ length: 6 }, (_, index) => (
                <tr key={index} {...stylex.props(styles.row)}>
                  {columns.map((column) => (
                    <td key={column.key} {...stylex.props(styles.cell, ...cellStyle(column.key))}>
                      <SkeletonBar height={14} />
                    </td>
                  ))}
                </tr>
              ))
            : documents.map((document, index) => (
                <tr key={document.id} {...stylex.props(styles.row)}>
                  {columns.map((column) => (
                    <td key={column.key} {...stylex.props(styles.cell, ...cellStyle(column.key))}>
                      {column.render(document, index)}
                    </td>
                  ))}
                </tr>
              ))}
        </tbody>
      </table>
    </div>
  );
};
