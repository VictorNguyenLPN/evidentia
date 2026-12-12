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
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Button, Grid, Tag, toast } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { GripVerticalIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { usePermission } from '@/hooks/usePermission';
import { useAiInfraStore } from '@/store/aiInfra';
import type { AiProviderListItem } from '@/types/aiProvider';

import { PROVIDER_SWITCH_WIDTH } from '../../constants';
import { ProviderCard } from './Card';
import { styles } from './style';

interface SortableProviderCardProps {
  disabled: boolean;
  onProviderSelect: (provider: string) => void;
  priority: number;
  provider: AiProviderListItem;
}

const SortableProviderCard = ({
  disabled,
  onProviderSelect,
  priority,
  provider,
}: SortableProviderCardProps) => {
  const { t } = useTranslation('modelProvider');
  const {
    attributes,
    isDragging,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ disabled, id: provider.id });
  const handleLabel = t('list.reorderProvider', { provider: provider.name || provider.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={
        stylex.props(styles.sortableCard, isDragging && styles.sortableCardDragging).className
      }
    >
      <ProviderCard
        {...provider}
        dragHandle={
          <Button
            {...attributes}
            {...listeners}
            aria-label={handleLabel}
            className={stylex.props(styles.dragHandle).className}
            disabled={disabled}
            icon={<GripVerticalIcon aria-hidden size={16} />}
            ref={setActivatorNodeRef}
            style={{ width: PROVIDER_SWITCH_WIDTH }}
            variant={'text'}
            onClick={(event) => event.stopPropagation()}
          />
        }
        priorityBadge={
          <Tag
            className={stylex.props(styles.priorityBadge).className}
            shape={'round'}
            size={'small'}
            title={t('list.priority', { priority })}
          >
            {priority}
          </Tag>
        }
        onProviderSelect={onProviderSelect}
      />
    </div>
  );
};

interface SortableProviderGridProps {
  columns: number;
  onProviderSelect: (provider: string) => void;
  providers: AiProviderListItem[];
}

export const SortableProviderGrid = ({
  columns,
  onProviderSelect,
  providers,
}: SortableProviderGridProps) => {
  const { t } = useTranslation('modelProvider');
  const { allowed } = usePermission('manage_provider_key');
  const updateAiProviderSort = useAiInfraStore((s) => s.updateAiProviderSort);
  const [saving, setSaving] = useState(false);
  const order = providers.map(({ id }) => id);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = async ({ active, over }: DragEndEvent) => {
    if (!allowed || saving || !over || active.id === over.id) return;
    const from = order.indexOf(String(active.id));
    const to = order.indexOf(String(over.id));
    if (from < 0 || to < 0) return;

    setSaving(true);
    try {
      await updateAiProviderSort(arrayMove(order, from, to).map((id, sort) => ({ id, sort })));
    } catch {
      toast.error(t('list.reorderFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <DndContext collisionDetection={closestCenter} sensors={sensors} onDragEnd={onDragEnd}>
      <SortableContext items={order} strategy={rectSortingStrategy}>
        <Grid aria-busy={saving} gap={16} rows={columns}>
          {providers.map((provider, index) => (
            <SortableProviderCard
              disabled={!allowed || saving || providers.length < 2}
              key={provider.id}
              priority={index + 1}
              provider={provider}
              onProviderSelect={onProviderSelect}
            />
          ))}
        </Grid>
      </SortableContext>
    </DndContext>
  );
};
