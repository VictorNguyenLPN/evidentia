'use client';

import { AccordionRoot, Flexbox } from '@lobehub/ui';
import { type ComponentType, memo, useEffect, useMemo, useRef } from 'react';

import { useTopicGroupCollapse } from '@/hooks/useTopicGroupCollapse';
import { useChatStore } from '@/store/chat';
import { type GroupedTopic } from '@/types/topic';

import { useScrollActiveTopicIntoView } from '../hooks/useScrollActiveTopicIntoView';
import { useSidebarTopicGroups } from '../hooks/useSidebarTopicGroups';
import { SidebarMoreChats } from '../SidebarMoreChats';

export interface GroupItemComponentProps {
  expanded: boolean;
  group: GroupedTopic;
}

interface GroupedAccordionProps {
  GroupItem: ComponentType<GroupItemComponentProps>;
}

const GroupedAccordion = memo<GroupedAccordionProps>(({ GroupItem }) => {
  const { groups: groupTopics, scoped, topicGroupMode } = useSidebarTopicGroups();

  const agentActiveTopicId = useChatStore((s) => s.activeTopicId);

  const activeTopicId = scoped.scope ? scoped.activeTopicId : agentActiveTopicId;
  const groupIds = useMemo(() => groupTopics.map((group) => group.id), [groupTopics]);
  const { expandedKeys, setExpandedKeys } = useTopicGroupCollapse(topicGroupMode, groupIds);
  const activeGroupId = useMemo(
    () =>
      activeTopicId
        ? groupTopics.find((group) => group.children.some((topic) => topic.id === activeTopicId))
            ?.id
        : undefined,
    [activeTopicId, groupTopics],
  );
  const expandedActiveTargetRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!activeTopicId || !activeGroupId) return;

    const target = `${activeTopicId}:${activeGroupId}`;
    if (expandedActiveTargetRef.current === target) return;
    expandedActiveTargetRef.current = target;

    if (!expandedKeys.includes(activeGroupId)) {
      setExpandedKeys([...expandedKeys, activeGroupId]);
    }
  }, [activeGroupId, activeTopicId, expandedKeys, setExpandedKeys]);

  const listReady = useMemo(
    () => `${groupIds.join(':')}|${expandedKeys.join(':')}`,
    [expandedKeys, groupIds],
  );
  const listRef = useScrollActiveTopicIntoView(activeTopicId, listReady);

  return (
    <Flexbox gap={1} ref={listRef}>
      <AccordionRoot
        indicatorPlacement="inline"
        style={{ gap: 1 }}
        value={expandedKeys}
        onValueChange={(next) => setExpandedKeys(next as string[])}
      >
        {groupTopics.map((group) => (
          <GroupItem expanded={expandedKeys.includes(group.id)} group={group} key={group.id} />
        ))}
      </AccordionRoot>
      <SidebarMoreChats scoped={scoped.scope ? scoped : undefined} />
    </Flexbox>
  );
});

GroupedAccordion.displayName = 'GroupedAccordion';

export { GroupedAccordion };
