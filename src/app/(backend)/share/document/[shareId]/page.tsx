import { BRANDING_NAME } from '@lobechat/business-const';
import { getUserAuth } from '@lobechat/utils/server';
import { Markdown } from '@lobehub/ui';
import { TRPCError } from '@trpc/server';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';

import { getServerDB } from '@/database/server';
import { translation } from '@/libs/i18n/serverTranslation';
import { readPublicPage } from '@/server/services/personalPageShare';
import { parseBrowserLanguage } from '@/utils/locale';

import styles from '../../file/[shareId]/sharePage.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  referrer: 'no-referrer',
  robots: { follow: false, index: false },
};

export default async function SharedDocumentPage({
  params,
}: {
  params: Promise<{ shareId: string }>;
}) {
  const { shareId } = await params;
  const { userId } = await getUserAuth();
  const page = await readPublicPage(await getServerDB(), shareId, userId).catch(
    (error: unknown) => {
      if (error instanceof TRPCError && ['FORBIDDEN', 'NOT_FOUND'].includes(error.code)) notFound();
      throw error;
    },
  );
  if (!page) notFound();

  const locale = parseBrowserLanguage(await headers());
  const { t } = await translation('file', locale);

  return (
    <main className={styles.surface} lang={locale}>
      <article className={styles.card} style={{ maxInlineSize: '52rem' }}>
        <div className={styles.brand}>{BRANDING_NAME}</div>
        <h1 className={styles.heading}>{page.title || t('pageList.untitled')}</h1>
        <Markdown allowHtml={false} enableMermaid={false} enableStream={false}>
          {page.content ?? ''}
        </Markdown>
      </article>
    </main>
  );
}
