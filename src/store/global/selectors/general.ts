import { DEFAULT_LANG } from '@/const/locale';
import { normalizeLocale } from '@/locales/resources';
import { getSystemLanguage } from '@/utils/client/systemLanguage';
import { isOnServerSide } from '@/utils/env';

import { type GlobalState } from '../initialState';
import { systemStatus } from './systemStatus';

const language = (s: GlobalState) => {
  const locale = systemStatus(s).language || 'auto';
  return locale === 'auto' ? locale : normalizeLocale(locale);
};

const currentLanguage = (s: GlobalState) => {
  const locale = language(s);

  if (locale === 'auto') {
    if (isOnServerSide) return DEFAULT_LANG;

    return normalizeLocale(getSystemLanguage());
  }

  return locale;
};

export const globalGeneralSelectors = {
  currentLanguage,
  language,
};
