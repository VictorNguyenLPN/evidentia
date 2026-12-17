import { Flexbox, TooltipGroup } from '@lobehub/ui';
import React, { memo, Suspense } from 'react';
import { useSearchParams } from 'react-router';

import { DragUploadZone, useUploadFiles } from '@/components/DragUploadZone';
import { ConversationSegmentSkeleton } from '@/components/Skeleton/Conversation/Segment';
import { delayed } from '@/components/Skeleton/Delayed';
import { useAgentContext } from '@/features/Conversation/useAgentContext';
import { useLocalPathReference } from '@/features/Conversation/useLocalPathReference';
import { useResourceAccess } from '@/features/ResourcePermission/useResourceAccess';
import { useAgentStore } from '@/store/agent';
import { agentByIdSelectors, builtinAgentSelectors } from '@/store/agent/selectors';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';

import { Conversation as ConversationArea } from './ConversationArea';

const wrapperStyle: React.CSSProperties = {
  flex: 1,
  height: '100%',
  minWidth: 0,
  width: '100%',
};

const ChatConversation = memo(({ home }: { home?: boolean }) => {
  const context = useAgentContext();
  const { agentId, topicId } = context;
  const [query] = useSearchParams();
  const model = useAgentStore(agentByIdSelectors.getAgentModelById(agentId));
  const provider = useAgentStore(agentByIdSelectors.getAgentModelProviderById(agentId));
  const isHeterogeneousAgent = useAgentStore(agentByIdSelectors.isAgentHeterogeneousById(agentId));
  const compactHome = Boolean(home && !query.get('project') && !isHeterogeneousAgent);

  // Drag-drop upload bypasses the (view-only-disabled) input editor, so the
  // drop zone itself follows the same per-resource General-access rules as the
  // chat input: inbox and private agents are never gated.
  const inboxAgentId = useAgentStore(builtinAgentSelectors.inboxAgentId);
  const agentVisibility = useAgentStore((s) =>
    agentId ? s.agentMap[agentId]?.visibility : undefined,
  );
  const gatedResourceId =
    agentId && agentId !== inboxAgentId && agentVisibility !== 'private' ? agentId : undefined;
  const { canUseResource } = useResourceAccess('agent', gatedResourceId);

  const { handleUploadFiles } = useUploadFiles({
    agentId,
    contextKey: messageMapKey(context),
    model,
    provider,
  });
  const { enableLocalPathReference, handleLocalPaths } = useLocalPathReference(agentId, topicId);

  const content = (
    <Flexbox flex={1} height={'100%'} style={{ minWidth: 0 }}>
      <TooltipGroup>
        <ConversationArea
          compactHome={compactHome}
          home={home}
          isHeterogeneousAgent={isHeterogeneousAgent}
        />
      </TooltipGroup>
    </Flexbox>
  );

  return (
    <Suspense fallback={delayed(<ConversationSegmentSkeleton compact={compactHome} />)}>
      {canUseResource ? (
        <DragUploadZone
          enableLocalPathReference={enableLocalPathReference}
          style={wrapperStyle}
          onLocalPaths={enableLocalPathReference ? handleLocalPaths : undefined}
          onUploadFiles={handleUploadFiles}
        >
          {content}
        </DragUploadZone>
      ) : (
        <div style={wrapperStyle}>{content}</div>
      )}
    </Suspense>
  );
});

ChatConversation.displayName = 'ChatConversation';

export { ChatConversation };
