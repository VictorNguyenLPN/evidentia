import { BRANDING_NAME } from '@lobechat/business-const';
import { getUserAuth } from '@lobechat/utils/server';
import { Markdown } from '@lobehub/ui';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';

import { getServerDB } from '@/database/server';
import { translation } from '@/libs/i18n/serverTranslation';
import { readConversationShare } from '@/server/services/conversationShare';
import { buildAuthReturnUrl } from '@/utils/authReturnUrl';
import { parseBrowserLanguage } from '@/utils/locale';

import styles from '../../file/[shareId]/sharePage.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  referrer: 'no-referrer',
  robots: { follow: false, index: false },
};

export default async function SharedConversationPage({
  params,
}: {
  params: Promise<{ shareId: string }>;
}) {
  const { shareId } = await params;
  const { userId } = await getUserAuth();
  const page = await readConversationShare(await getServerDB(), shareId, userId);
  if (!page && !userId && z.uuid().safeParse(shareId).success) {
    redirect(buildAuthReturnUrl('signin', `/share/conversation/${shareId}`));
  }
  if (!page) notFound();

  const locale = parseBrowserLanguage(await headers());
  const { t } = await translation('chat', locale);
  const title =
    page.title || t(page.answerId ? 'shareModal.sharedAnswer' : 'shareModal.sharedChat');

  return (
    <main className={styles.surface} lang={locale}>
      <article className={styles.card} style={{ maxInlineSize: '52rem' }}>
        <div className={styles.brand}>{BRANDING_NAME}</div>
        <h1 className={styles.heading}>{title}</h1>
        <Markdown allowHtml={false} enableMermaid={false} enableStream={false}>
          {page.content}
        </Markdown>
      </article>
    </main>
  );
}
