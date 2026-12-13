import { toast } from '@lobehub/ui';
import { t } from 'i18next';

import { openRenameModal } from '@/components/RenameModal';
import { useHomeStore } from '@/store/home';
import { homeAgentListSelectors } from '@/store/home/selectors';

export const openRenameGroupModal = (id: string) => {
  const state = useHomeStore.getState();
  const group = [
    ...homeAgentListSelectors.agentGroups(state),
    ...homeAgentListSelectors.privateAgentGroups(state),
  ].find((group) => group.id === id);

  return openRenameModal({
    defaultValue: group?.name ?? '',
    maxLength: 20,
    onSave: async (name) => {
      try {
        await useHomeStore.getState().updateGroupName(id, name);
        toast.success(t('sessionGroup.renameSuccess', { ns: 'chat' }));
      } catch (error) {
        console.error('Failed to rename agent group', error);
        return t('operationFailed', { ns: 'common' });
      }
    },
    placeholder: t('sessionGroup.inputPlaceholder', { ns: 'chat' }),
    title: t('sessionGroup.rename', { ns: 'chat' }),
  });
};
