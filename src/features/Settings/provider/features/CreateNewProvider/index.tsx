'use client';

import { createModal, Flexbox, type ModalInstance } from '@lobehub/ui';
import { t } from 'i18next';

import { CreateNewProviderContent } from './Content';

export const createCreateNewProviderModal = (): ModalInstance =>
  createModal({
    content: <CreateNewProviderContent />,
    footer: null,
    maskClosable: true,
    styles: {
      content: { paddingBlock: 16, paddingInline: 24 },
    },
    title: (
      <Flexbox horizontal align={'center'} gap={8}>
        {t('createNewAiProvider.title', { ns: 'modelProvider' })}
      </Flexbox>
    ),
    width: 'min(90vw, 640px)',
  });
