'use client';

import { createModal, ScrollArea } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { t } from 'i18next';
import { useTranslation } from 'react-i18next';

import { densityTokens } from '@/styles/density.stylex';

const styles = stylex.create({
  content: {
    padding: densityTokens['--lobe-density-card-padding'],
    color: cssVar.colorText,
    lineHeight: 1.7,
  },
  intro: { marginBlockStart: 0, color: cssVar.colorTextSecondary },
  steps: { margin: 0, paddingInlineStart: 24 },
  step: {
    'paddingInlineStart': 8,
    'marginBlockEnd': 24,
    '::marker': { color: cssVar.colorPrimary },
  },
  title: {
    fontSize: densityTokens['--lobe-density-page-title-font-size'],
    marginBlock: 0,
    color: cssVar.colorText,
  },
  description: { marginBlockStart: 8, marginBlockEnd: 0, color: cssVar.colorTextSecondary },
});

export const UserGuideContent = () => {
  const { t } = useTranslation('common');
  return (
    <ScrollArea scrollFade style={{ maxHeight: 'min(70vh, 720px)' }}>
      <div {...stylex.props(styles.content)}>
        <p {...stylex.props(styles.intro)}>{t('userGuide.intro')}</p>
        <ol {...stylex.props(styles.steps)}>
          {(['ask', 'laws', 'projects', 'appearance'] as const).map((section) => (
            <li key={section} {...stylex.props(styles.step)}>
              <h2 {...stylex.props(styles.title)}>{t(`userGuide.${section}.title`)}</h2>
              <p {...stylex.props(styles.description)}>{t(`userGuide.${section}.description`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </ScrollArea>
  );
};

export const openUserGuideModal = () =>
  createModal({
    content: <UserGuideContent />,
    footer: null,
    maskClosable: true,
    styles: { content: { padding: 0 } },
    title: t('userGuide.title', { ns: 'common' }),
    width: 720,
  });
