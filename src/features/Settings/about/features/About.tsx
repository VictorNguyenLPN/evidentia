'use client';

import SiDiscord from '@icons-pack/react-simple-icons/icons/SiDiscord';
import SiGithub from '@icons-pack/react-simple-icons/icons/SiGithub';
import SiYoutube from '@icons-pack/react-simple-icons/icons/SiYoutube';
import { BRANDING_EMAIL, BRANDING_NAME, SOCIAL_URL } from '@lobechat/business-const';
import { Divider, Flexbox } from '@lobehub/ui';
import { Form } from '@lobehub/ui/form';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { Globe } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { ABOUT, mailTo, PRIVACY_URL, TERMS_URL } from '@/const/url';
import { densityTokens } from '@/styles/density.stylex';

import { AboutList } from './AboutList';
import { ItemCard } from './ItemCard';
import { ItemLink } from './ItemLink';
import { Version } from './Version';

const styles = stylex.create({
  title: {
    fontSize: densityTokens['--lobe-density-font-size'],
    fontWeight: 'bold',
    margin: 0,
    color: cssVar.colorTextSecondary,
  },
});

const About = memo<{ mobile?: boolean }>(({ mobile }) => {
  const { t } = useTranslation('common');

  const socialItems = [
    {
      href: SOCIAL_URL.github,
      icon: SiGithub,
      label: 'GitHub',
      value: 'feedback',
    },
    {
      href: ABOUT,
      icon: Globe,
      iconFill: false,
      label: t('officialSite'),
      value: 'officialSite',
    },
    {
      href: SOCIAL_URL.discord,
      icon: SiDiscord,
      label: 'Discord',
      value: 'discord',
    },
    {
      href: SOCIAL_URL.youtube,
      icon: SiYoutube,
      label: 'YouTube',
      value: 'youtube',
    },
  ].filter((item) => Boolean(item.href));

  const contactItems = [
    {
      href: mailTo(BRANDING_EMAIL.support),
      label: t('mail.support'),
      value: 'support',
    },
    {
      href: mailTo(BRANDING_EMAIL.business),
      label: t('mail.business'),
      value: 'business',
    },
  ].filter((item) => Boolean(item.href));

  const legalItems = [
    {
      href: TERMS_URL,
      label: t('terms'),
      value: 'terms',
    },
    {
      href: PRIVACY_URL,
      label: t('privacy'),
      value: 'privacy',
    },
  ].filter((item) => Boolean(item.href));

  return (
    <Form.Group
      collapsible={false}
      style={{ maxWidth: '1024px', width: '100%' }}
      title={`${t('about')} ${BRANDING_NAME}`}
      variant={'filled'}
    >
      <Flexbox gap={20} paddingBlock={20} width={'100%'}>
        <Version mobile={mobile} />
        {socialItems.length > 0 && (
          <>
            <Divider style={{ marginBlock: 0 }} />
            <AboutList ItemRender={ItemCard} gap={8} items={socialItems} />
          </>
        )}
        {contactItems.length > 0 && (
          <>
            <Divider style={{ marginBlock: 0 }} />
            <h3 {...stylex.props(styles.title)}>{t('contact')}</h3>
            <AboutList ItemRender={ItemLink} items={contactItems} />
          </>
        )}
        {legalItems.length > 0 && (
          <>
            <Divider style={{ marginBlock: 0 }} />
            <h3 {...stylex.props(styles.title)}>{t('legal')}</h3>
            <AboutList ItemRender={ItemLink} items={legalItems} />
          </>
        )}
      </Flexbox>
    </Form.Group>
  );
});

export { About };
