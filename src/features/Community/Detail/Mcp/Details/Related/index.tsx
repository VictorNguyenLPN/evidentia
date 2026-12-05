import { Flexbox } from '@lobehub/ui';
import qs from 'query-string';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { McpList } from '@/features/Community/List/Mcp/List';
import { Title } from '@/features/Community/Title';
import { MARKETPLACE_MCP_PATH } from '@/features/Marketplace/paths';
import { useDetailContext } from '@/features/MCPPluginDetail/DetailProvider';

const Related = memo(() => {
  const { t } = useTranslation('discover');
  const { related, category } = useDetailContext();
  return (
    <Flexbox gap={16}>
      <Title
        more={t('mcp.details.related.more')}
        moreLink={qs.stringifyUrl({
          query: {
            category,
          },
          url: MARKETPLACE_MCP_PATH,
        })}
      >
        {t('mcp.details.related.listTitle')}
      </Title>
      <McpList data={related} />
    </Flexbox>
  );
});

export { Related };
