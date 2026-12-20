import { Center, Flexbox, Highlighter, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useReducedMotion } from 'motion/react';
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { dynamicContent } from '@/components/Loading/dynamicContent';
import { useChatStore } from '@/store/chat';
import { chatPortalSelectors, messageStateSelectors } from '@/store/chat/selectors';
import { ArtifactDisplayMode } from '@/store/chat/slices/portal/initialState';
import { ArtifactType } from '@/types/artifact';

import { DisplayToolbar } from '../DisplayToolbar';

const Renderer = dynamicContent(() =>
  import('./Renderer').then((module) => ({ default: module.Renderer })),
);

const styles = stylex.create({
  source: {
    minHeight: 0,
    overflow: 'auto',
    outlineStyle: { 'default': null, ':focus-visible': 'solid' },
    outlineWidth: { 'default': null, ':focus-visible': '2px' },
    outlineColor: cssVar.colorPrimary,
    outlineOffset: '-2px',
  },
});

const ArtifactsUI = memo(() => {
  const { t } = useTranslation('portal');
  const reducedMotion = useReducedMotion();
  const [
    messageId,
    identifier,
    displayMode,
    isMessageGenerating,
    artifactType,
    artifactContent,
    artifactCodeLanguage,
    isArtifactTagClosed,
  ] = useChatStore((s) => {
    const messageId = chatPortalSelectors.artifactMessageId(s) || '';
    const identifier = chatPortalSelectors.artifactIdentifier(s);

    return [
      messageId,
      identifier,
      s.portalArtifactDisplayMode,
      messageStateSelectors.isMessageGenerating(messageId)(s),
      chatPortalSelectors.artifactType(s),
      chatPortalSelectors.artifactCode(messageId, identifier)(s),
      chatPortalSelectors.artifactCodeLanguage(s),
      chatPortalSelectors.isArtifactTagClosed(messageId, identifier)(s),
    ];
  });

  const previous = useRef<{ closed: boolean; key: string }>(undefined);
  useLayoutEffect(() => {
    const key = JSON.stringify([messageId, identifier]);
    const justClosed =
      previous.current?.key === key && !previous.current.closed && isArtifactTagClosed;
    previous.current = { closed: isArtifactTagClosed, key };

    if (
      justClosed &&
      artifactType !== ArtifactType.Code &&
      displayMode === ArtifactDisplayMode.Code
    ) {
      useChatStore.setState({ portalArtifactDisplayMode: ArtifactDisplayMode.Preview });
    }
  }, [artifactType, displayMode, identifier, isArtifactTagClosed, messageId]);

  const language = useMemo(() => {
    switch (artifactType) {
      case ArtifactType.React: {
        return 'tsx';
      }

      case ArtifactType.Code: {
        return artifactCodeLanguage;
      }

      case ArtifactType.Python: {
        return 'python';
      }

      default: {
        return 'html';
      }
    }
  }, [artifactType, artifactCodeLanguage]);

  // Keep incomplete artifacts in code mode so users can inspect and scroll the generated source.
  const showCode =
    artifactType === ArtifactType.Code ||
    !isArtifactTagClosed ||
    displayMode === ArtifactDisplayMode.Code;
  const isStreamingCode = !reducedMotion && isMessageGenerating && showCode && !isArtifactTagClosed;

  // make sure the message and id is valid
  if (!messageId) return;

  return (
    <Flexbox
      className={'portal-artifact'}
      flex={1}
      gap={8}
      height={'100%'}
      paddingInline={12}
      style={{ overflow: 'hidden' }}
    >
      <DisplayToolbar />
      {!artifactContent.trim() ? (
        <Center flex={1} paddingInline={16} role="status">
          <Text align="center" type="secondary">
            {t(isMessageGenerating ? 'artifacts.loadingSource' : 'artifacts.empty')}
          </Text>
        </Center>
      ) : showCode ? (
        <Flexbox
          aria-label={t('artifacts.display.code')}
          className={stylex.props(styles.source).className}
          flex={1}
          role="region"
          tabIndex={0}
        >
          <Highlighter
            animated={isStreamingCode}
            language={language || 'txt'}
            style={{ fontSize: 12, minHeight: '100%', overflow: 'visible' }}
          >
            {artifactContent}
          </Highlighter>
        </Flexbox>
      ) : (
        <Renderer content={artifactContent} type={artifactType} />
      )}
    </Flexbox>
  );
});

export { ArtifactsUI };
