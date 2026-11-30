'use client';

import { createStaticStyles, Text } from '@lobehub/ui';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { PRIVACY_URL, TERMS_URL } from '@/const/url';

const styles = createStaticStyles(({ css, cssVar }) => ({
  link: css`
    cursor: pointer;
    color: inherit;

    &:visited {
      color: ${cssVar.colorLinkActive};
    }
  `,
}));

const AuthFooterLinks = memo(() => {
  const { t } = useTranslation('auth');
  const links = [
    TERMS_URL && (
      <a
        className={styles.link}
        href={TERMS_URL}
        key="terms"
        rel="noopener noreferrer"
        target="_blank"
      >
        {t('footer.terms')}
      </a>
    ),
    PRIVACY_URL && (
      <a
        className={styles.link}
        href={PRIVACY_URL}
        key="privacy"
        rel="noopener noreferrer"
        target="_blank"
      >
        {t('footer.privacy')}
      </a>
    ),
  ].filter(Boolean);

  if (links.length === 0) return null;

  return (
    <Text align={'center'} fontSize={13} type={'secondary'}>
      {links.reduce<React.ReactNode[]>((acc, link, index) => {
        if (index > 0)
          acc.push(
            <span key={`sep-${index}`} style={{ marginInline: 8 }}>
              ·
            </span>,
          );
        acc.push(link);
        return acc;
      }, [])}
    </Text>
  );
});

export default AuthFooterLinks;
