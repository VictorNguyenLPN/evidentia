'use client';

import { Flexbox, Text } from '@lobehub/ui';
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

const SimpleWelcome = () => {
  const { t } = useTranslation('home');

  return (
    <Flexbox align="center" gap={12} paddingBlock={'0 34px'} width="100%">
      <Text as="h1" fontSize={26} style={{ margin: 0, textAlign: 'center' }} weight={400}>
        {t('legal.mode.chatHeading')}
      </Text>
      <ToolAuthAlert />
    </Flexbox>
  );
};

const FullWelcome = ({ landing = false }: { landing?: boolean }) => {
  const { t } = useTranslation('home');
  const agentId = useConversationStore(contextSelectors.agentId);
  const inboxAgentId = useAgentStore(builtinAgentSelectors.inboxAgentId);
  const openingQuestions = useAgentStore(agentSelectors.openingQuestions, isEqual);
  const questions =
    openingQuestions.length === 0 && agentId && agentId === inboxAgentId
      ? [
          {
            label: landing ? t('legal.checkEffectiveDate') : t('legal.askAboutApplicability'),
            prompt: t('legal.askAboutApplicability'),
          },
          {
            label: landing ? t('legal.findOfficialSources') : t('legal.askForSources'),
            prompt: t('legal.askForSources'),
          },
        ]
      : openingQuestions.map((prompt) => ({ label: prompt, prompt }));
  const extra = useWelcomeExtra();
  const mobile = useIsMobileWeb();

  return (
    <>
      {!landing && <Flexbox flex={1} />}
      <Flexbox
        gap={landing ? 16 : mobile ? 16 : 32}
        style={{ paddingBlock: landing ? '0 24px' : mobile ? 16 : '0 max(4vh, 16px)' }}
        width={'100%'}
      >
        <Flexbox gap={16}>
          <AgentInfo landing={landing} />
          <StagedProjectHint />
        </Flexbox>
        {extra}
        {questions.length > 0 && <OpeningQuestions landing={landing} questions={questions} />}
        <ToolAuthAlert />
      </Flexbox>
      {mobile && !landing && <Flexbox flex={1} />}
    </>
  );
};

const AgentHome = memo(({ simple, landing }: { landing?: boolean; simple?: boolean }) =>
  simple ? <SimpleWelcome /> : <FullWelcome landing={landing} />,
);

export { AgentHome };
