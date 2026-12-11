import { headers } from 'next/headers';

import { translation } from '@/libs/i18n/serverTranslation';
import { parseBrowserLanguage } from '@/utils/locale';

import styles from './sharePage.module.css';

export default async function SharedFileNotFound() {
  const locale = parseBrowserLanguage(await headers());
  const { t } = await translation('fileShare', locale);

  return (
    <section lang={locale}>
      <h1 className={styles.heading}>{t('public.unavailableTitle')}</h1>
      <p className={styles.description}>{t('public.unavailableDescription')}</p>
    </section>
  );
}
