import { Flexbox } from '@lobehub/ui';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import urlJoin from 'url-join';

import { Title } from '@/features/Community/Title';
import { WorkspaceLink } from '@/features/Workspace/WorkspaceLink';

import { useDetailContext } from '../../DetailProvider';
import { RelatedItem as Item } from './Item';

const Related = memo(() => {
  const { t } = useTranslation('discover');
  const { providers = [] } = useDetailContext();

  return (
    <Flexbox gap={16}>
      <Title more={t('providers.details.related.more')} moreLink={'/marketplace/provider'}>
        {t('providers.details.related.listTitle')}
      </Title>
      <Flexbox gap={8}>
        {providers.slice(0, 6).map((item, index) => {
          const link = urlJoin('/marketplace/provider', item.id);
          return (
            <WorkspaceLink key={index} style={{ color: 'inherit', overflow: 'hidden' }} to={link}>
              <Item {...item} />
            </WorkspaceLink>
          );
        })}
      </Flexbox>
    </Flexbox>
  );
});

export { Related };
