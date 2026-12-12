import dayjs from 'dayjs';
import type { PropsWithChildren } from 'react';
import { memo, useEffect, useState } from 'react';

import { Editor } from '@/layout/GlobalProvider/Editor';
import { createI18nNext } from '@/locales/create';
import type { DayjsLocaleGlobEntry } from '@/utils/dayjsLocale';
import { loadDayjsLocaleModule, normalizeDayjsLocale } from '@/utils/dayjsLocale';

const dayjsLocaleLoaders: Record<string, DayjsLocaleGlobEntry> = {
  'en': () => import('dayjs/locale/en'),
  'vi': () => import('dayjs/locale/vi'),
  'zh-cn': () => import('dayjs/locale/zh-cn'),
};

const updateDayjs = async (lang: string) => {
  const locale = normalizeDayjsLocale(lang);
  const loader = dayjsLocaleLoaders[locale] ?? dayjsLocaleLoaders.en;

  try {
    const mod = await loadDayjsLocaleModule(loader);

    dayjs.locale(mod.default);
  } catch (error) {
    console.error('error', error);
    console.error(`dayjs locale for ${lang} not found, fallback to en`);
    const fallback = await loadDayjsLocaleModule(dayjsLocaleLoaders.en!);
    dayjs.locale(fallback.default);
  }
};

interface LocaleLayoutProps extends PropsWithChildren {
  defaultLang?: string;
}

const Locale = memo<LocaleLayoutProps>(({ children, defaultLang }) => {
  const [i18n] = useState(() => createI18nNext(defaultLang));

  // Set dayjs locale immediately on mount (don't wait for i18n init) to avoid
  // "a few seconds ago" showing in English when UI is already in Chinese
  useEffect(() => {
    if (defaultLang) updateDayjs(defaultLang);
  }, [defaultLang]);

  if (!i18n.instance.isInitialized)
    i18n.init().then(async () => {
      const resolvedLang = i18n.instance.language || defaultLang;
      if (resolvedLang) await updateDayjs(resolvedLang);
    });

  useEffect(() => {
    i18n.instance.on('languageChanged', updateDayjs);
    return () => {
      i18n.instance.off('languageChanged', updateDayjs);
    };
  }, [i18n]);

  return <Editor>{children}</Editor>;
});

Locale.displayName = 'Locale';

export { Locale };
