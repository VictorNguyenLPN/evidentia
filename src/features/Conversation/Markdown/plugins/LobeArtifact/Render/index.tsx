import { memo, useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { PortalResourceCard } from '@/features/Conversation/components/PortalResourceCard';
import { artifactTriggerId } from '@/features/Portal/Artifacts/triggerId';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { useChatStore } from '@/store/chat';
import { chatPortalSelectors, messageStateSelectors } from '@/store/chat/selectors';

import { type MarkdownElementProps } from '../../types';
import { ArtifactIcon } from './Icon';
import { useArtifactCodeLength } from './useArtifactCodeLength';

interface ArtifactProps extends MarkdownElementProps {
  identifier: string;
  language?: string;
  title: string;
  type: string;
}

const Render = memo<ArtifactProps>(({ identifier, title, type, language, children, id }) => {
  const { t } = useTranslation('chat');
  const mobile = useIsMobileWeb();
  const artifactTitle = title || t('artifact.unknownTitle');
  const hasChildren = !!children;
  const codeLength = useArtifactCodeLength(id, identifier);

  const [isGenerating, isArtifactTagClosed, isOpen, openArtifact, closeArtifact] = useChatStore(
    (s) => [
      messageStateSelectors.isMessageGenerating(id)(s),
      chatPortalSelectors.isArtifactTagClosed(id, identifier)(s),
      s.showPortal &&
        chatPortalSelectors.artifactMessageId(s) === id &&
        chatPortalSelectors.artifactIdentifier(s) === identifier,
      s.openArtifact,
      s.closeArtifact,
    ],
  );

  const openArtifactUI = useCallback(() => {
    openArtifact({ id, identifier, language, title, type });
  }, [openArtifact, id, identifier, language, title, type]);

  useEffect(() => {
    // On narrow screens, opening the modal during a reply would take over the composer.
    if (mobile || !hasChildren || !isGenerating) return;

    openArtifactUI();
  }, [isGenerating, hasChildren, codeLength, mobile, openArtifactUI]);

  return (
    <PortalResourceCard
      description={isGenerating && !isArtifactTagClosed ? t('artifact.generating') : undefined}
      expanded={isOpen}
      icon={<ArtifactIcon type={type} />}
      title={artifactTitle}
      tooltip={artifactTitle}
      triggerId={artifactTriggerId(id, identifier)}
      onOpen={isOpen ? closeArtifact : openArtifactUI}
    />
  );
});

export { Render };
