import { Flexbox } from '@lobehub/ui';
import type { ReactNode } from 'react';

import { useProjectDraftStaging } from '@/features/Projects/Conversation/useProjectDraftStaging';
import { useAgentStore } from '@/store/agent';
import { builtinAgentSelectors } from '@/store/agent/selectors';

const NO_DIRECTORIES: ReadonlySet<string> = new Set();

export const ProjectDraft = ({
  projectId,
  children,
}: {
  projectId: string;
  children: ReactNode;
}) => {
  const agentId = useAgentStore(builtinAgentSelectors.inboxAgentId);
  const restage = useProjectDraftStaging(
    agentId ? { agentId, projectId } : undefined,
    NO_DIRECTORIES,
    projectId,
  );
  return (
    <Flexbox
      flex={1}
      height="100%"
      style={{ minHeight: 0 }}
      onFocusCapture={restage}
      onPointerDownCapture={restage}
    >
      {children}
    </Flexbox>
  );
};
