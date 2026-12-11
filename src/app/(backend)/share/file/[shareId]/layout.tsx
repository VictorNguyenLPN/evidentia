import { BRANDING_NAME } from '@lobechat/business-const';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';

import { translation } from '@/libs/i18n/serverTranslation';
import { parseBrowserLanguage } from '@/utils/locale';

import styles from './sharePage.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await translation('fileShare', parseBrowserLanguage(await headers()));
  return {
    referrer: 'no-referrer',
    robots: { follow: false, index: false },
    title: `${t('popover.title')} · ${BRANDING_NAME}`,
  };
}

export default function SharedFileLayout({ children }: { children: ReactNode }) {
  return (
    <main className={styles.surface}>
      <div className={styles.card}>
        <div className={styles.brand}>{BRANDING_NAME}</div>
        {children}
      </div>
    </main>
  );
}
