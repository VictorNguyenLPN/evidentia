import * as stylex from '@stylexjs/stylex';
import { useTranslation } from 'react-i18next';

import { useChatStore } from '@/store/chat';
import { operationSelectors } from '@/store/chat/selectors';

import { contextSelectors, useConversationStore } from '../../store';
import { type ActivityKey, resolveOperationActivity } from '../../utils/operationActivity';

const styles = stylex.create({
  hidden: {
    clipPath: 'inset(50%)',
    height: 1,
    overflow: 'hidden',
    position: 'absolute',
    whiteSpace: 'nowrap',
    width: 1,
  },
});

export const ConversationStatus = () => {
  const { t } = useTranslation('chat');
  const context = useConversationStore(contextSelectors.context);
  const activity = useChatStore((s) => {
    let phase: ActivityKey | 'retrying' | undefined;
    let latestStart = -Infinity;

    for (const operation of operationSelectors.getOperationsByContext(context)(s)) {
      const { isAborting, startTime, streamRetry, visibleLoadingDone } = operation.metadata;
      if (operation.status !== 'running' || isAborting || visibleLoadingDone) continue;
      if (streamRetry || operation.type === 'autoRetryPending') return 'retrying';

      const candidate =
        operation.type === 'regenerate' ? 'retrying' : resolveOperationActivity(operation.type);
      if (candidate && startTime >= latestStart) {
        phase = candidate;
        latestStart = startTime;
      }
    }
    return phase;
  });

  // Keep elapsed time, streamed content, and decorative copy outside this live region.
  return (
    <span role="status" {...stylex.props(styles.hidden)}>
      {activity && t(`opStatusTray.status.${activity}`)}
    </span>
  );
};
