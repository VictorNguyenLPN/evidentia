import { Text } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';

import { FilesTabs } from '@/types/files';

export const Breadcrumb = ({ category }: { category?: string }) => {
  const { t } = useTranslation('file');
  if (!category || category === FilesTabs.All) return null;

  return <Text weight={500}>{t(`tab.${category as FilesTabs}`)}</Text>;
};
