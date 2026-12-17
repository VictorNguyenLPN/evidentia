import { LOADING_FLAT } from '@lobechat/const';
import { isRemoteHeterogeneousType } from '@lobechat/heterogeneous-agents';
import { type ModelPerformance, type ModelUsage } from '@lobechat/types';
import { Flexbox, Text } from '@lobehub/ui';
import { memo } from 'react';

import { useUserStore } from '@/store/user';
import { userGeneralSettingsSelectors } from '@/store/user/selectors';
import { authSelectors } from '@/store/user/slices/auth/selectors';

import { messageStateSelectors, useConversationStore } from '../../../store';
import { ExtraContainer } from '../../components/Extras/ExtraContainer';
import { Translate } from '../../components/Extras/Translate';
import { Usage } from '../../components/Extras/Usage';

interface AssistantMessageExtraProps {
  content: string;
  extra?: any;
  id: string;
  model?: string;
  performance?: ModelPerformance;
  provider?: string;
  tools?: any[];
  usage?: ModelUsage;
}

export const AssistantMessageExtra = memo<AssistantMessageExtraProps>(
  ({ extra, id, content, performance, usage, tools, provider, model }) => {
    const loading = useConversationStore(messageStateSelectors.isAssistantGroupItemGenerating(id));
    const isLogin = useUserStore(authSelectors.isLogin);
    const showMessageUsage = useUserStore(userGeneralSettingsSelectors.showMessageUsage);

    // Local CLI hetero agents (claude-code, codex) only report `model` after
    // turn_metadata lands mid-stream, so gating on `!!model` alone would skip
    // showing Usage at all. Remote hetero (openclaw, hermes) never expose a
    // real model id and rely on the brand label fallback in Usage — only those
    // should bypass the model check, otherwise local agents render a lone
    // empty-model ModelIcon while streaming.
    const showUsage =
      showMessageUsage &&
      content !== LOADING_FLAT &&
      (!!model || (!!provider && isRemoteHeterogeneousType(provider)));
    const showTranslate = isLogin && !!extra?.translate;
    const showModel = !showUsage && !loading && content !== LOADING_FLAT && !!model;

    if (!showUsage && !showTranslate && !showModel) return null;

    return (
      <Flexbox gap={8} style={{ marginTop: !!tools?.length ? 8 : 4 }}>
        {showUsage && (
          <Usage model={model!} performance={performance} provider={provider!} usage={usage} />
        )}
        {showModel && (
          <Text fontSize={12} type="secondary">
            {model}
          </Text>
        )}
        {showTranslate && (
          <ExtraContainer>
            <Translate id={id} loading={loading} {...extra?.translate} />
          </ExtraContainer>
        )}
      </Flexbox>
    );
  },
);
