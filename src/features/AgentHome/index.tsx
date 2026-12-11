'use client';

import { Flexbox } from '@lobehub/ui';
import isEqual from 'fast-deep-equal';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { ToolAuthAlert } from '@/features/Conversation/AgentWelcome/ToolAuthAlert';
import { contextSelectors, useConversationStore } from '@/features/Conversation/store';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { useAgentStore } from '@/store/agent';
import { agentSelectors, builtinAgentSelectors } from '@/store/agent/selectors';

import { AgentInfo } from './AgentInfo';
import { OpeningQuestions } from './OpeningQuestions';
import { StagedProjectHint } from './StagedProjectHint';
import { useWelcomeExtra } from './WelcomeExtraContext';

const AgentHome = memo(() => {
  const { t } = useTranslation('home');
  const agentId = useConversationStore(contextSelectors.agentId);
  const inboxAgentId = useAgentStore(builtinAgentSelectors.inboxAgentId);
  const openingQuestions = useAgentStore(agentSelectors.openingQuestions, isEqual);
  const questions =
    openingQuestions.length === 0 && agentId && agentId === inboxAgentId
      ? [t('legal.askAboutApplicability'), t('legal.askForSources')]
      : openingQuestions;
  const extra = useWelcomeExtra();
  const mobile = useIsMobileWeb();

  return (
    <>
      <Flexbox flex={1} />
      <Flexbox
        gap={mobile ? 16 : 32}
        style={{ paddingBlock: mobile ? 16 : '0 max(4vh, 16px)' }}
        width={'100%'}
      >
        <Flexbox gap={16}>
          <AgentInfo />
          <StagedProjectHint />
        </Flexbox>
        {extra}
        {questions.length > 0 && <OpeningQuestions questions={questions} />}
        <ToolAuthAlert />
      </Flexbox>
      {mobile && <Flexbox flex={1} />}
    </>
  );
});

export { AgentHome };
