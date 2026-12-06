import { Flexbox } from '@lobehub/ui';
import { SquarePen } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { TopicList } from '@/features/AgentSidebar/Topic/List';
import { NavItem } from '@/features/NavPanel/components/NavItem';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';

import { LegalProjects } from './Projects';

export const LegalConversations = () => {
  const { t } = useTranslation('topic');
  const navigate = useWorkspaceAwareNavigate();
  return (
    <Flexbox gap={8}>
      <NavItem icon={SquarePen} title={t('actions.addNewTopic')} onClick={() => navigate('/')} />
      <LegalProjects />
      <div data-topic-list-root="">
        <TopicList />
      </div>
    </Flexbox>
  );
};
