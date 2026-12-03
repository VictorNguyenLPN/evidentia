import { Flexbox } from '@lobehub/ui';
import qs from 'query-string';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { ModelList as List } from '@/features/Community/List/Model/List';
import { Title } from '@/features/Community/Title';
import { MARKETPLACE_MCP_PATH } from '@/features/Marketplace/paths';

import { useDetailContext } from '../../DetailProvider';

const Related = memo(() => {
  const { t } = useTranslation('discover');
  const { related, category } = useDetailContext();
  return (
    <Flexbox gap={16}>
      <Title
        more={t('assistants.details.related.more')}
        moreLink={qs.stringifyUrl({
          query: {
            category,
          },
          url: MARKETPLACE_MCP_PATH,
        })}
      >
        {t('assistants.details.related.listTitle')}
      </Title>
      <List data={related} />
    </Flexbox>
  );
});

export { Related };
