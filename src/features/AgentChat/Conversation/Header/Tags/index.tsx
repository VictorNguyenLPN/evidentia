import { LOADING_FLAT } from '@lobechat/const';
import { Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { useRenameTopic } from '@/features/AgentSidebar/Topic/List/Item/useRenameTopic';
import { useAgentContext } from '@/features/Conversation/useAgentContext';
import { useFetchActiveTopicDetail } from '@/hooks/useFetchActiveTopicDetail';
import { useChatStore } from '@/store/chat';
import { topicSelectors } from '@/store/chat/selectors';
import { useSessionStore } from '@/store/session';
import { sessionSelectors } from '@/store/session/selectors';

import { MemberCountTag } from './MemberCountTag';
import { ThreadSwitcher } from './ThreadSwitcher';

const styles = stylex.create({
  title: {
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  trigger: {
    appearance: 'none',
    backgroundColor: { 'default': 'transparent', ':hover': cssVar.colorFillTertiary },
    borderWidth: 0,
    borderRadius: cssVar.borderRadiusSM,
    color: 'inherit',
    cursor: 'pointer',
    font: 'inherit',
    minHeight: '28px',
    paddingBlock: 0,
    paddingInline: '4px',
    marginInlineStart: '-4px',
    textAlign: 'start',
    outline: { ':focus-visible': `2px solid ${cssVar.colorPrimary}` },
    outlineOffset: '-2px',
  },
  threadParent: { color: cssVar.colorTextSecondary, maxWidth: '200px' },
});

const TitleTags = memo(() => {
  const { t } = useTranslation(['topic', 'chat', 'common']);
  const { agentId, threadId, topicId } = useAgentContext();
  const threadTitle = useChatStore((s) =>
    threadId && topicId
      ? s.threadMaps[topicId]?.find((thread) => thread.id === threadId)?.title
      : undefined,
  );
  const topic = useChatStore((s) =>
    topicId ? topicSelectors.getTopicById(topicId)(s) : undefined,
  );
  const isGroupSession = useSessionStore(sessionSelectors.isCurrentSessionGroupSession);

  // Archived topics fall out of the sidebar list fetch — pull their detail by
  // id so the title doesn't degrade to the "new topic" placeholder.
  useFetchActiveTopicDetail();

  const topicTitle = topic?.title === LOADING_FLAT ? '' : (topic?.title ?? '');
  const { canRename, openRename } = useRenameTopic(
    topic?.id,
    topicTitle,
    agentId,
    topic?.projectId ?? undefined,
  );

  if (isGroupSession) {
    return (
      <Flexbox allowShrink horizontal align={'center'} gap={12} style={{ minWidth: 0 }}>
        <MemberCountTag />
      </Flexbox>
    );
  }

  const fallbackTopicTitle = topicTitle || t('newTopic');
  const fallbackThreadTitle = threadTitle || t('thread.title', { ns: 'chat' });
  const titleStyles = [styles.title, !!threadId && styles.threadParent] as const;

  return (
    <Flexbox
      allowShrink
      horizontal
      align={'center'}
      gap={6}
      style={{ marginInlineStart: 8, minWidth: 0 }}
    >
      {topic && canRename ? (
        <button
          {...stylex.props(...titleStyles, styles.trigger)}
          aria-label={`${t('rename', { ns: 'common' })}: ${fallbackTopicTitle}`}
          title={fallbackTopicTitle}
          type="button"
          onClick={openRename}
        >
          {fallbackTopicTitle}
        </button>
      ) : (
        <span {...stylex.props(...titleStyles)}>{fallbackTopicTitle}</span>
      )}
      {threadId && (
        <>
          <span
            style={{
              color: cssVar.colorTextQuaternary,
              flexShrink: 0,
              fontSize: 14,
            }}
          >
            {'/'}
          </span>
          <ThreadSwitcher title={fallbackThreadTitle} />
        </>
      )}
    </Flexbox>
  );
});

export { TitleTags };
