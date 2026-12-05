'use client';

import SiDiscord from '@icons-pack/react-simple-icons/icons/SiDiscord';
import SiGithub from '@icons-pack/react-simple-icons/icons/SiGithub';
import SiHuggingface from '@icons-pack/react-simple-icons/icons/SiHuggingface';
import SiYoutube from '@icons-pack/react-simple-icons/icons/SiYoutube';
import { BRANDING_EMAIL, BRANDING_NAME, SOCIAL_URL } from '@lobechat/business-const';
import { isDesktop } from '@lobechat/const';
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
import { UpdateChannel } from './UpdateChannel';
import { Version } from './Version';

const styles = stylex.create({
  title: {
    fontSize: densityTokens['--lobe-density-font-size'],
    fontWeight: 'bold',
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
      icon: Globe as any,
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
    {
      href: '',
      icon: SiHuggingface,
      label: 'Hugging Face',
      value: 'huggingface',
    },
  ];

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
        {isDesktop && <UpdateChannel mobile={mobile} />}
        {socialItems.length > 0 && (
          <>
            <Divider style={{ marginBlock: 0 }} />
            <AboutList grid ItemRender={ItemCard} items={socialItems} />
          </>
        )}
        {contactItems.length > 0 && (
          <>
            <Divider style={{ marginBlock: 0 }} />
            <div {...stylex.props(styles.title)}>{t('contact')}</div>
            <AboutList ItemRender={ItemLink} items={contactItems} />
          </>
        )}
        {legalItems.length > 0 && (
          <>
            <Divider style={{ marginBlock: 0 }} />
            <div {...stylex.props(styles.title)}>{t('legal')}</div>
            <AboutList ItemRender={ItemLink} items={legalItems} />
          </>
        )}
      </Flexbox>
    </Form.Group>
  );
});

export { About };
