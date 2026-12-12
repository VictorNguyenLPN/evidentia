import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Button, Flexbox, Text, toast } from '@lobehub/ui';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ImperativeModal } from '@/components/ImperativeModal';
import { usePermission } from '@/hooks/usePermission';
import { useAiInfraStore } from '@/store/aiInfra';
import { type AiProviderListItem } from '@/types/aiProvider';

import { GroupItem } from './GroupItem';

interface ConfigGroupModalProps {
  defaultItems: AiProviderListItem[];
  onCancel: () => void;
  open: boolean;
}
const ConfigGroupModal = memo<ConfigGroupModalProps>(({ open, onCancel, defaultItems }) => {
  const { t } = useTranslation('modelProvider');
  const { allowed: canManageProvider } = usePermission('manage_provider_key');
  const updateAiProviderSort = useAiInfraStore((s) => s.updateAiProviderSort);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState(defaultItems);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const reorder = ({ active, over }: DragEndEvent) => {
    if (!canManageProvider || loading || !over || active.id === over.id) return;
    setItems((current) => {
      const from = current.findIndex(({ id }) => id === active.id);
      const to = current.findIndex(({ id }) => id === over.id);
      return from < 0 || to < 0 ? current : arrayMove(current, from, to);
    });
  };

  return (
    <ImperativeModal
      allowFullscreen
      footer={null}
      open={open}
      title={t('sortModal.title')}
      width={400}
      onCancel={onCancel}
    >
      <Flexbox gap={16}>
        <Text type="secondary">{t('sortModal.priorityDescription')}</Text>
        <DndContext collisionDetection={closestCenter} sensors={sensors} onDragEnd={reorder}>
          <SortableContext items={items} strategy={verticalListSortingStrategy}>
            <Flexbox as={'ul'} gap={8} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {items.map((item) => (
                <GroupItem {...item} disabled={!canManageProvider || loading} key={item.id} />
              ))}
            </Flexbox>
          </SortableContext>
        </DndContext>
        <Button
          block
          disabled={!canManageProvider}
          loading={loading}
          style={{ bottom: 0, position: 'sticky' }}
          type={'primary'}
          onClick={async () => {
            if (!canManageProvider) return;

            const sortMap = items.map((item, index) => ({
              id: item.id,
              sort: index,
            }));
            setLoading(true);
            try {
              await updateAiProviderSort(sortMap);
              toast.success(t('sortModal.success'));
              onCancel();
            } catch {
              toast.error(t('list.reorderFailed'));
            } finally {
              setLoading(false);
            }
          }}
        >
          {t('sortModal.update')}
        </Button>
      </Flexbox>
    </ImperativeModal>
  );
});

export { ConfigGroupModal };
