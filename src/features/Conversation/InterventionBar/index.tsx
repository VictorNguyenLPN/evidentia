import { ChatInput } from '@lobehub/editor/react';
import * as stylex from '@stylexjs/stylex';
import { memo, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useDensity } from '@/styles/density';

import { useConversationResourceAccess } from '../hooks/useConversationResourceAccess';
import { useConversationStore } from '../store';
import {
  canApproveInterventionBatch,
  getInterventionBatch,
  type PendingIntervention,
} from '../store/slices/data/pendingInterventions';
import { WebSearchApprovalCard } from '../webSearchConsent/ApprovalCard';
import type { PendingWebSearchConsent } from '../webSearchConsent/request';
import { InterventionContent } from './InterventionContent';
import { InterventionTabBar } from './InterventionTabBar';
import { styles } from './style';
import { interventionTabLabelKey } from './tabLabel';

interface InterventionBarProps {
  interventions: PendingIntervention[];
  webSearchApprovals: PendingWebSearchConsent[];
}

const InterventionBar = memo<InterventionBarProps>(({ interventions, webSearchApprovals }) => {
  const [activeId, setActiveId] = useState<string | null>(null);
  const { compact } = useDensity();
  const { t } = useTranslation(['chat', 'plugin']);
  const [actionsPortalTarget, setActionsPortalTarget] = useState<HTMLDivElement | null>(null);
  const [approveAllLoading, setApproveAllLoading] = useState(false);

  const approveAllToolCalls = useConversationStore((s) => s.approveAllToolCalls);
  // Workspace topics are shared: a view-only member can be looking at a
  // teammate's run and must not drive its approvals — same gate the per-card
  // actions apply.
  const { canUseResource } = useConversationResourceAccess();

  const tabIds = [
    ...interventions.map(({ toolCallId }) => `tool:${toolCallId}`),
    ...webSearchApprovals.map(({ ticket }) => `web:${ticket}`),
  ];
  const activeIndex = activeId ? Math.max(0, tabIds.indexOf(activeId)) : 0;
  const activeIntervention = interventions[activeIndex];
  const activeWebSearch = webSearchApprovals[activeIndex - interventions.length];

  // The active card's own parallel batch. `interventions` spans the whole
  // conversation, so approve-all must never act on the raw list.
  const batch = useMemo(
    () => getInterventionBatch(interventions, activeIntervention),
    [interventions, activeIntervention],
  );

  const handleApproveAll = useCallback(async () => {
    if (approveAllLoading) return;
    setApproveAllLoading(true);
    try {
      await approveAllToolCalls(batch.map((i) => i.toolMessageId));
    } finally {
      setApproveAllLoading(false);
    }
  }, [approveAllLoading, approveAllToolCalls, batch]);

  if (!activeIntervention && !activeWebSearch) return null;

  // Tabs still list every pending call so nothing is hidden; only the batch
  // action is scoped to the active turn.
  const hasMultipleCards = tabIds.length > 1;
  const canApproveBatch = canApproveInterventionBatch(batch);

  return (
    <ChatInput
      data-pending-hotkey-scope
      aria-label={t('workflow.awaitingConfirmation')}
      className={stylex.props(styles.container).className}
      // The card's action row — Stop sits beside Submit inside `ApprovalActions`
      // and the whole row portals in here.
      maxHeight={'50vh' as any}
      // The editor body's 64px minimum is sized for the composer this bar
      // replaces. Inherited here, a one-line status leaves ~11px of empty tray
      // below it, which parks that status above the tray's center. Let the tray
      // size to its content: a card taller than the old minimum is unaffected.
      minHeight={0}
      resize={false}
      role="region"
      footer={
        <div
          {...stylex.props(styles.actions, compact && styles.actionsCompact)}
          ref={setActionsPortalTarget}
        />
      }
    >
      {hasMultipleCards && (
        <InterventionTabBar
          activeIndex={activeIndex}
          approveAll={
            canUseResource && canApproveBatch
              ? { count: batch.length, loading: approveAllLoading, onApprove: handleApproveAll }
              : undefined
          }
          labels={[
            ...interventions.map((item) => {
              const labelKey = interventionTabLabelKey(item);
              return labelKey
                ? t(labelKey, { defaultValue: item.apiName, ns: 'plugin' })
                : item.apiName;
            }),
            ...webSearchApprovals.map(() => t('webSearchConsent.toolLabel')),
          ]}
          onTabChange={(index) => setActiveId(tabIds[index] ?? null)}
        />
      )}
      {activeWebSearch ? (
        <WebSearchApprovalCard
          actionsPortalTarget={actionsPortalTarget}
          key={activeWebSearch.ticket}
          pending={activeWebSearch}
        />
      ) : (
        <InterventionContent
          actionsPortalTarget={actionsPortalTarget}
          intervention={activeIntervention}
          key={activeIntervention.toolCallId}
        />
      )}
    </ChatInput>
  );
});

export { InterventionBar };
