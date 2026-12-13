import { getUserAuth } from '@lobechat/utils/server';
import { TRPCError } from '@trpc/server';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';

import { getServerDB } from '@/database/server';
import { translation } from '@/libs/i18n/serverTranslation';
import { getReadableFileShare } from '@/server/services/fileShare';
import { formatSize } from '@/utils/format';
import { parseBrowserLanguage } from '@/utils/locale';

import styles from './sharePage.module.css';

export const dynamic = 'force-dynamic';

const SharedFilePage = async ({ params }: { params: Promise<{ shareId: string }> }) => {
  const { shareId } = await params;
  const { userId } = await getUserAuth();
  const share = await getReadableFileShare(await getServerDB(), shareId, userId).catch(
    (error: unknown) => {
      if (error instanceof TRPCError && error.code === 'NOT_FOUND') notFound();
      throw error;
    },
  );
  const locale = parseBrowserLanguage(await headers());
  const { t } = await translation('common', locale);

  return (
    <section lang={locale}>
      <h1 className={styles.heading}>{share.file.name}</h1>
      <p className={styles.description}>{formatSize(share.file.size)}</p>
      <a className={styles.download} href={share.downloadUrl}>
        {t('download')}
      </a>
    </section>
  );
};

export default SharedFilePage;
