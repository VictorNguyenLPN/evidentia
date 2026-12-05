import { Flexbox } from '@lobehub/ui';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { ProvoderList as List } from '@/features/Community/List/Provider/List';
import { Title } from '@/features/Community/Title';

import { useDetailContext } from '../../DetailProvider';

const Related = memo(() => {
  const { t } = useTranslation('discover');
  const { related } = useDetailContext();
  return (
    <Flexbox gap={16}>
      <Title more={t('assistants.details.related.more')} moreLink={'/marketplace/provider'}>
        {t('assistants.details.related.listTitle')}
      </Title>
      <List data={related} rows={2} />
    </Flexbox>
  );
});

export { Related };
