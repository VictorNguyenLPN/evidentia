import { Flexbox } from '@lobehub/ui';
import { MessagesSquare } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { NavItem } from '@/features/NavPanel/components/NavItem';
import { resourcePermissionActions, useResourcePermissionStore } from '@/store/resourcePermission';

import { SidebarSection } from './SidebarSection';

export const SharedConversations = () => {
  const { t } = useTranslation(['chat', 'file']);
  const shares = useResourcePermissionStore((s) => s.receivedConversationSharesMap.all);
  resourcePermissionActions.useFetchReceivedConversationShares();
  if (!shares?.length) return null;

  return (
    <SidebarSection title={t('libraries.sharedWithMe', { ns: 'file' })}>
      <Flexbox gap={1}>
        {shares.map(({ answerId, id, title }) => (
          <NavItem
            icon={MessagesSquare}
            key={id}
            title={title || t(answerId ? 'shareModal.sharedAnswer' : 'shareModal.sharedChat')}
            workspaceLink={{ reloadDocument: true, to: `/share/conversation/${id}` }}
          />
        ))}
      </Flexbox>
    </SidebarSection>
  );
};
