import type { FavoriteItem } from '@lobechat/types';
import { useTranslation } from 'react-i18next';

export const useFavoriteItemTitle = (item?: FavoriteItem) => {
  const { t } = useTranslation('file');
  return item?.type === 'legalDocument'
    ? item.documentNumber || t('sharedLegal.unknown')
    : item?.title;
};
