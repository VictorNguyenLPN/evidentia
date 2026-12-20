import { ArtifactType } from '@lobechat/types';
import { Flexbox, Icon, TabsIndicator, TabsList, TabsRoot, TabsTab } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { CodeIcon, EyeIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import ArtifactDeploymentActions from '@/business/client/features/ArtifactDeploymentActions';
import { useChatStore } from '@/store/chat';
import { chatPortalSelectors } from '@/store/chat/selectors';
import { ArtifactDisplayMode } from '@/store/chat/slices/portal/initialState';

const styles = stylex.create({ toolbar: { display: { 'default': null, ':empty': 'none' } } });

const DisplayToolbar = () => {
  const { t } = useTranslation('portal');

  const [
    messageId,
    artifactIdentifier,
    topicId,
    displayMode,
    artifactType,
    artifactTitle,
    isArtifactTagClosed,
  ] = useChatStore((s) => {
    const messageId = chatPortalSelectors.artifactMessageId(s) || '';
    const identifier = chatPortalSelectors.artifactIdentifier(s);

    return [
      messageId,
      identifier,
      s.activeTopicId,
      s.portalArtifactDisplayMode,
      chatPortalSelectors.artifactType(s),
      chatPortalSelectors.artifactTitle(s),
      chatPortalSelectors.isArtifactTagClosed(messageId, identifier)(s),
    ];
  });

  // show switch only when artifact is closed and the type is not code
  const showSwitch = isArtifactTagClosed && artifactType !== ArtifactType.Code;

  return (
    <Flexbox
      horizontal
      align="center"
      className={stylex.props(styles.toolbar).className}
      flex="none"
      gap={4}
      justify="space-between"
      wrap="wrap"
    >
      {showSwitch && (
        <TabsRoot
          size="small"
          value={displayMode}
          onValueChange={(key) => {
            useChatStore.setState({ portalArtifactDisplayMode: key as ArtifactDisplayMode });
          }}
        >
          <TabsList aria-label={t('artifacts.display.label')}>
            <TabsIndicator />
            <TabsTab value={ArtifactDisplayMode.Preview}>
              <Icon aria-hidden icon={EyeIcon} />
              {t('artifacts.display.preview')}
            </TabsTab>
            <TabsTab value={ArtifactDisplayMode.Code}>
              <Icon aria-hidden icon={CodeIcon} />
              {t('artifacts.display.code')}
            </TabsTab>
          </TabsList>
        </TabsRoot>
      )}
      <ArtifactDeploymentActions
        artifactIdentifier={artifactIdentifier}
        artifactTitle={artifactTitle}
        artifactType={artifactType}
        displayMode={displayMode}
        isArtifactTagClosed={isArtifactTagClosed}
        messageId={messageId}
        topicId={topicId}
      />
    </Flexbox>
  );
};

export { DisplayToolbar };
