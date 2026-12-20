import { memo } from 'react';

import { usePendingInterventions } from '../hooks/usePendingInterventions';
import { useWebSearchApprovals } from '../webSearchConsent/useWebSearchApprovals';
import { InterventionBar } from './index';

/**
 * The conversation's pending approval / question cards, self-selected from the
 * ConversationStore. For surfaces that render their own composer instead of
 * `ChatInput` (which mounts the bar itself), e.g. the Agent Share visitor page.
 */
const PendingInterventionBar = memo(() => {
  const interventions = usePendingInterventions();
  const webSearchApprovals = useWebSearchApprovals();

  if (interventions.length === 0 && webSearchApprovals.length === 0) return null;

  return <InterventionBar interventions={interventions} webSearchApprovals={webSearchApprovals} />;
});

PendingInterventionBar.displayName = 'PendingInterventionBar';

export { PendingInterventionBar };
