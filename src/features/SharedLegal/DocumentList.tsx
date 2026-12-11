import { Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useSize } from 'ahooks';
import { type ReactNode, useRef } from 'react';

import type { LiteTableColumn } from '@/components/LiteTable';
import { SkeletonBar } from '@/components/Skeleton/Bar';
import { densityTokens, sidebarRow } from '@/styles/density.stylex';
import { sx } from '@/styles/sx';

const NARROW = '@container (max-width: 720px)';

const styles = stylex.create({
  container: { containerType: 'inline-size', width: '100%' },
  table: { width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' },
  header: {
    paddingBlock: 8,
    paddingInlineStart: {
      'default': densityTokens['--lobe-density-content-gap'],
      ':first-child': 0,
    },
    paddingInlineEnd: { 'default': densityTokens['--lobe-density-content-gap'], ':last-child': 0 },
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
    paddingInlineStart: {
      'default': densityTokens['--lobe-density-content-gap'],
      ':first-child': 0,
    },
    paddingInlineEnd: { 'default': densityTokens['--lobe-density-content-gap'], ':last-child': 0 },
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
  narrowMeta: { display: { default: 'none', [NARROW]: 'block' }, marginBlockStart: 4 },
});

const ActionPlaceholders = () => (
  <Flexbox horizontal gap={8}>
    <SkeletonBar height={22} width={48} />
    <SkeletonBar height={22} width={40} />
  </Flexbox>
);

export const DocumentList = <Document extends { id: string }>({
  columns,
  compactAt,
  documents = [],
  empty,
  label,
  loading = false,
  mobile = false,
  mobileMetadata,
}: {
  columns: LiteTableColumn<Document>[];
  compactAt?: number;
  documents?: Document[];
  empty: ReactNode;
  label: string;
  loading?: boolean;
  mobile?: boolean;
  mobileMetadata: (document: Document) => ReactNode;
}) => {
  const container = useRef<HTMLDivElement>(null);
  const width = useSize(compactAt ? container : undefined)?.width;
  if (!loading && documents.length === 0) return empty;
  const actions = columns.find((column) => column.listSlot === 'actions');

  if (mobile || (compactAt && width && width <= compactAt)) {
    const extras = columns.filter((column) => column.listSlot === 'extra');
    return (
      <div ref={container} {...stylex.props(styles.container)}>
        <ul
          aria-busy={loading}
          aria-label={label}
          role={'list'}
          {...stylex.props(styles.mobileList)}
        >
          {loading
            ? Array.from({ length: 6 }, (_, index) => (
                <li key={index} {...stylex.props(styles.row, styles.mobileRow)}>
                  <SkeletonBar height={18} width={'66%'} />
                  <SkeletonBar height={12} width={'42%'} />
                  {extras.map((column) => (
                    <SkeletonBar height={18} key={column.key} width={96} />
                  ))}
                  {actions && <ActionPlaceholders />}
                </li>
              ))
            : documents.map((document, index) => {
                const metadata = mobileMetadata(document);
                return (
                  <li key={document.id} {...stylex.props(styles.row, styles.mobileRow)}>
                    {columns[0].render(document, index)}
                    {metadata && <span {...stylex.props(styles.mobileMeta)}>{metadata}</span>}
                    {extras.map((column) => {
                      const value = column.render(document, index);
                      if (value == null) return null;
                      return (
                        <Flexbox horizontal align={'center'} gap={8} key={column.key} wrap={'wrap'}>
                          {column.listLabel && (
                            <span {...stylex.props(styles.mobileMeta)}>{column.listLabel}</span>
                          )}
                          {value}
                        </Flexbox>
                      );
                    })}
                    {actions?.render(document, index)}
                  </li>
                );
              })}
        </ul>
      </div>
    );
  }

  const cellStyle = (key: string) => [
    (key === 'identity' || key === 'date') && styles.desktopOnly,
    key === 'status' && styles.status,
  ];

  return (
    <div aria-busy={loading} ref={container} {...stylex.props(styles.container)}>
      <table aria-label={label} {...stylex.props(styles.table)}>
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
                      {column.listSlot === 'actions' ? (
                        <ActionPlaceholders />
                      ) : (
                        <SkeletonBar height={14} width={column.key === 'title' ? '76%' : '56%'} />
                      )}
                      {compactAt && column.key === 'title' && (
                        <div {...stylex.props(styles.narrowMeta)}>
                          <SkeletonBar height={12} width={'58%'} />
                        </div>
                      )}
                    </td>
                  ))}
                </tr>
              ))
            : documents.map((document, index) => (
                <tr key={document.id} {...stylex.props(styles.row)}>
                  {columns.map((column) => (
                    <td key={column.key} {...stylex.props(styles.cell, ...cellStyle(column.key))}>
                      {column.render(document, index) ?? (column.listSlot === 'extra' ? '—' : null)}
                      {compactAt && column.key === 'title' && (
                        <div {...stylex.props(styles.narrowMeta, styles.mobileMeta)}>
                          {mobileMetadata(document)}
                        </div>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
        </tbody>
      </table>
    </div>
  );
};
