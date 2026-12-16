import type { PublicLawSearch } from '@lobechat/types';
import { Flexbox, Icon, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { publicDocumentPath } from '@/features/ResourceLibraries/paths';
const styles = stylex.create({
  section: {
    borderTopColor: cssVar.colorBorderSecondary,
    borderTopStyle: 'solid',
    borderTopWidth: 1,
    paddingBlockStart: 12,
  },
  list: { margin: 0, paddingInlineStart: 22 },
  entry: { marginBlockStart: 4 },
  detail: { color: cssVar.colorTextSecondary },
});

export const PublicLawSearchStatus = ({ search }: { search: PublicLawSearch }) => {
  const { t } = useTranslation('chat');
  return (
    <Flexbox horizontal align="center" gap={6}>
      <Icon icon={Search} />
      <Text type="secondary">
        <span role="status">{t(`publicLawSearch.${search.status}`)}</span>
      </Text>
    </Flexbox>
  );
};

export const PublicLawSources = ({ search }: { search: PublicLawSearch }) => {
  const { t } = useTranslation('chat');
  if (!search.sources?.length) return null;

  const heading = t('publicLawSearch.sources');
  return (
    <section {...stylex.props(styles.section)} aria-label={heading}>
      <Text strong>{heading}</Text>
      <ol {...stylex.props(styles.list)}>
        {search.sources.map(({ documentId, identity, title, verificationStatus }) => (
            <li {...stylex.props(styles.entry)} key={documentId}>
              <Link to={publicDocumentPath(documentId)}>{title}</Link>
              {identity && identity !== title && (
                <span {...stylex.props(styles.detail)}> · {identity}</span>
              )}
              {verificationStatus === 'unverified' && (
                <span {...stylex.props(styles.detail)}> · {t('publicLawSearch.unverified')}</span>
              )}
            </li>
          ))}
      </ol>
    </section>
  );
};
