import { Anchor, type AnchorItem, Icon, SearchBar, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { SearchIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { NavItem } from '@/features/NavPanel/components/NavItem';
import { NavPanelDensityContext } from '@/features/NavPanel/density';
import { useInterfaceDensity } from '@/styles/density';

import { filterLegalToc, type LegalTocItem } from './toc';
import anchorStyles from './toc.module.css';

const styles = stylex.create({
  root: { display: 'flex', flexDirection: 'column', minHeight: 0, flex: '1' },
  search: {
    flexShrink: 0,
    padding: 8,
    borderBlockEndWidth: 1,
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: cssVar.colorBorderSecondary,
  },
  input: { width: '100%' },
  list: { flex: '1', minHeight: 0, overflowY: 'auto', paddingBlock: 8, paddingInline: 4 },
  empty: { padding: 16 },
});

export const DocumentToc = ({
  items,
  onSelect,
  scrollId,
}: {
  items: LegalTocItem[];
  onSelect?: () => void;
  scrollId: string;
}) => {
  const { t } = useTranslation('file');
  const density = useInterfaceDensity();
  const [search, setSearch] = useState('');
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const filtered = filterLegalToc(items, search);
  const rows = (list: LegalTocItem[]): AnchorItem[] =>
    list.map((item) => ({
      ...item,
      children: rows(item.children),
      title: <NavItem active={activeKey === item.key} title={item.title} />,
    }));

  return (
    <NavPanelDensityContext value={density}>
      <div {...stylex.props(styles.root)}>
        <div {...stylex.props(styles.search)}>
          <SearchBar
            allowClear
            aria-label={t('sharedLegal.searchToc')}
            className={stylex.props(styles.input).className}
            enableShortKey={false}
            placeholder={t('sharedLegal.searchToc')}
            prefix={<Icon color={cssVar.colorTextDescription} icon={SearchIcon} />}
            value={search}
            variant="borderless"
            onInputChange={setSearch}
          />
        </div>
        <div {...stylex.props(styles.list)}>
          <Anchor
            aria-label={t('sharedLegal.toc')}
            className={anchorStyles.anchor}
            getContainer={() => window.document.getElementById(scrollId)}
            items={rows(filtered)}
            offset={24}
            onChange={setActiveKey}
            onClick={onSelect}
          />
          {filtered.length === 0 && (
            <div {...stylex.props(styles.empty)} role="status">
              <Text type="secondary">{t('sharedLegal.noTocMatches')}</Text>
            </div>
          )}
        </div>
      </div>
    </NavPanelDensityContext>
  );
};
