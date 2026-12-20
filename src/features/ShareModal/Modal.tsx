'use client';

import { type ConversationContext, type UIChatMessage } from '@lobechat/types';
import { createModal, cssVar, Flexbox, Icon, type ModalInstance, Tabs } from '@lobehub/ui';
import { t } from 'i18next';
import { BracesIcon, FileDownIcon, FileTextIcon, ImageIcon } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { ArticleSkeleton } from '@/components/Skeleton';
import { useIsMobile } from '@/hooks/useIsMobile';

import { ShareDataProvider, SharePairProvider, useShareData } from './ShareDataProvider';
import { loadShareTabRenderer, ShareTab, type ShareTabRenderer } from './tabRegistry';

type ShareTabRendererState =
  | { attempt: number; error: unknown; status: 'error'; tab: ShareTab }
  | { attempt: number; render: ShareTabRenderer; status: 'ready'; tab: ShareTab };

export interface OpenShareModalOptions {
  afterClose?: () => void;
  context?: Partial<ConversationContext>;
  pair?: [UIChatMessage, UIChatMessage];
}

const ShareModalContent = memo(() => {
  const { dbMessages, isLoading, isPair } = useShareData();
  const [tab, setTab] = useState<ShareTab>(isPair ? ShareTab.Text : ShareTab.Screenshot);
  const [rendererAttempt, setRendererAttempt] = useState(0);
  const [rendererState, setRendererState] = useState<ShareTabRendererState>();
  const { t } = useTranslation('chat');
  const isMobile = useIsMobile();

  useEffect(() => {
    let active = true;
    void loadShareTabRenderer(tab).then(
      (render) => {
        if (active) setRendererState({ attempt: rendererAttempt, render, status: 'ready', tab });
      },
      (error: unknown) => {
        if (active) setRendererState({ attempt: rendererAttempt, error, status: 'error', tab });
      },
    );

    return () => {
      active = false;
    };
  }, [rendererAttempt, tab]);

  const retryRenderer = useCallback(() => setRendererAttempt((value) => value + 1), []);
  const currentRenderer =
    rendererState?.tab === tab && rendererState.attempt === rendererAttempt
      ? rendererState
      : undefined;

  const tabItems = useMemo(
    () => [
      {
        icon: isMobile ? undefined : <Icon icon={ImageIcon} size={14} />,
        key: ShareTab.Screenshot,
        label: t('shareModal.format.image'),
      },
      {
        icon: isMobile ? undefined : <Icon icon={FileTextIcon} size={14} />,
        key: ShareTab.Text,
        label: t('shareModal.format.markdown'),
      },
      {
        icon: isMobile ? undefined : <Icon icon={FileDownIcon} size={14} />,
        key: ShareTab.PDF,
        label: t('shareModal.pdf'),
      },
      ...(!isPair
        ? [
            {
              icon: isMobile ? undefined : <Icon icon={BracesIcon} size={14} />,
              key: ShareTab.JSON,
              label: 'JSON',
            },
          ]
        : []),
    ],
    [isMobile, isPair, t],
  );

  const loadingFallback = (
    <Flexbox flex={1} gap={12} padding={24}>
      <ArticleSkeleton rows={8} />
    </Flexbox>
  );

  return (
    <Flexbox height={'100%'} style={{ overflow: 'hidden', position: 'relative' }}>
      <Tabs
        activeKey={tab}
        items={tabItems}
        size={isMobile ? 'small' : 'middle'}
        variant="square"
        styles={{
          list: {
            borderBlockEnd: `1px solid ${cssVar.colorBorderSecondary}`,
            overflowX: 'auto',
            paddingInline: 12,
          },
        }}
        onChange={(key) => setTab(key as ShareTab)}
      />
      {isLoading && dbMessages.length === 0 ? (
        loadingFallback
      ) : currentRenderer?.status === 'error' ? (
        <Flexbox padding={24}>
          <AsyncError error={currentRenderer.error} variant={'block'} onRetry={retryRenderer} />
        </Flexbox>
      ) : currentRenderer?.status === 'ready' ? (
        currentRenderer.render({ mobile: isMobile })
      ) : (
        loadingFallback
      )}
    </Flexbox>
  );
});

ShareModalContent.displayName = 'ShareModalContent';

export const openShareModal = ({
  afterClose,
  context,
  pair,
}: OpenShareModalOptions = {}): ModalInstance =>
  createModal({
    content: pair ? (
      <SharePairProvider context={context} messages={pair}>
        <ShareModalContent />
      </SharePairProvider>
    ) : (
      <ShareDataProvider context={context}>
        <ShareModalContent />
      </ShareDataProvider>
    ),
    footer: null,
    maskClosable: true,
    onOpenChangeComplete: (open) => {
      if (!open) afterClose?.();
    },
    styles: {
      content: { display: 'flex', flexDirection: 'column', height: 'min(80vh, 760px)', padding: 0 },
    },
    title: t(pair ? 'answerActions.export' : 'shareModal.title', { ns: 'chat' }),
    width: 'min(90vw, 1024px)',
  });
