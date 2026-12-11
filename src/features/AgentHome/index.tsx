'use client';

import { Flexbox } from '@lobehub/ui';
import isEqual from 'fast-deep-equal';
import { memo } from 'react';

import { ToolAuthAlert } from '@/features/Conversation/AgentWelcome/ToolAuthAlert';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { useAgentStore } from '@/store/agent';
import { agentSelectors } from '@/store/agent/selectors';

import { AgentInfo } from './AgentInfo';
import { OpeningQuestions } from './OpeningQuestions';
import { StagedProjectHint } from './StagedProjectHint';
import { useWelcomeExtra } from './WelcomeExtraContext';

const AgentHome = memo(() => {
  const openingQuestions = useAgentStore(agentSelectors.openingQuestions, isEqual);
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
        {openingQuestions.length > 0 && <OpeningQuestions questions={openingQuestions} />}
        <ToolAuthAlert />
      </Flexbox>
      {mobile && <Flexbox flex={1} />}
    </>
  );
});

export { AgentHome };
