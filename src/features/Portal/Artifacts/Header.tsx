import { Text } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';

import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { useChatStore } from '@/store/chat';
import { chatPortalSelectors } from '@/store/chat/selectors';

import { Header as PortalHeader } from '../components/Header';
import { artifactTriggerId } from './triggerId';

export const ArtifactTitle = () => {
  const { t } = useTranslation('chat');
  const title = useChatStore(chatPortalSelectors.artifactTitle);

  return (
    <Text ellipsis={{ rows: 2, tooltipWhenOverflow: true }} type="secondary">
      {title || t('artifact.unknownTitle')}
    </Text>
  );
};

export const ArtifactHeader = ({ onClose }: { onClose?: () => void }) => {
  const mobile = useIsMobileWeb();
  const [messageId, identifier] = useChatStore((s) => [
    chatPortalSelectors.artifactMessageId(s),
    chatPortalSelectors.artifactIdentifier(s),
  ]);

  return (
    <PortalHeader
      title={<ArtifactTitle />}
      onClose={onClose}
      onBeforeClose={() => {
        if (mobile || !messageId || !identifier) return;
        // Move focus before the panel removes the focused Close button.
        document.getElementById(artifactTriggerId(messageId, identifier))?.focus();
      }}
    />
  );
};
