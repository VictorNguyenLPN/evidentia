'use client';

import type { ComponentType, ReactNode } from 'react';
import { createContext, use, useMemo, useState } from 'react';

// The host supplies the conversation panel; its open state belongs to this page.
export interface OriginTopicPanelProps {
  agentAvatar?: string | null;
  agentBackgroundColor?: string | null;
  agentId: string;
  onCollapse: () => void;
  title: string;
  topicId: string;
}

export interface OriginConversationSlot {
  closeTopicDrawer: () => void;
  isOpen: boolean;
  openTopicDrawer: (topicId: string, topic?: { agentId?: string; title?: string }) => void;
  TopicPanel: ComponentType<OriginTopicPanelProps>;
}

export const originTopicPanelProps = ({
  isOpen,
  origin,
  subjectTitle,
}: {
  isOpen: boolean;
  origin?: {
    agent?: { avatar?: string | null; backgroundColor?: string | null; id: string } | null;
    topic?: { id: string; title?: string | null } | null;
  } | null;
  subjectTitle?: string | null;
}): Omit<OriginTopicPanelProps, 'onCollapse'> | null => {
  if (!isOpen || !origin?.agent?.id || !origin.topic) return null;
  return {
    agentAvatar: origin.agent.avatar,
    agentBackgroundColor: origin.agent.backgroundColor,
    agentId: origin.agent.id,
    title: origin.topic.title ?? subjectTitle ?? origin.topic.id,
    topicId: origin.topic.id,
  };
};

const OriginConversationContext = createContext<OriginConversationSlot | null>(null);

export const OriginConversationProvider = ({
  TopicPanel,
  children,
}: {
  TopicPanel: ComponentType<OriginTopicPanelProps>;
  children: ReactNode;
}) => {
  const [isOpen, setOpen] = useState(false);
  const value = useMemo<OriginConversationSlot>(
    () => ({
      TopicPanel,
      isOpen,
      closeTopicDrawer: () => setOpen(false),
      openTopicDrawer: () => setOpen(true),
    }),
    [TopicPanel, isOpen],
  );

  return <OriginConversationContext value={value}>{children}</OriginConversationContext>;
};

export const useOriginConversation = () => use(OriginConversationContext);
