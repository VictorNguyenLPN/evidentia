'use client';

import { createModal, type ModalInstance } from '@lobehub/ui';
import { t } from 'i18next';

import { dynamicContent } from '@/components/Loading/dynamicContent';

const Content = dynamicContent(() =>
  import('./Content').then((module) => ({ default: module.Content })),
);

export const openGroupAgentSettingsModal = (): ModalInstance =>
  createModal({
    content: <Content />,
    footer: null,
    maskClosable: true,
    styles: {
      content: {
        height: '60vh',
        overflow: 'scroll',
        padding: 0,
        position: 'relative',
      },
      header: {
        clipPath: 'inset(50%)',
        height: 1,
        overflow: 'hidden',
        padding: 0,
        position: 'absolute',
        width: 1,
      },
    },
    title: t('group.profile.groupSettings', { ns: 'chat' }),
    width: 960,
  });
