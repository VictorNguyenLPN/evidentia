'use client';

import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { FavoriteItem as FavoriteItemType } from '@lobechat/types';
import { Flexbox, toast } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { memo, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { NavItem } from '@/features/NavPanel/components/NavItem';
import { useHomeStore } from '@/store/home';
import { isOptimisticId } from '@/store/home/slices/favorite/action';

import {
  RowKeyboardSensor,
  RowMouseSensor,
  RowTouchSensor,
  sortableRowDropAnimation,
  suppressNextClick,
} from '../sortableRow';
import { FavoriteItem } from './FavoriteItem';
import { FavoriteItemIcon } from './FavoriteItemIcon';
import { useFavoriteItemTitle } from './useFavoriteItemTitle';
import { useTaskFavoritesRefresh } from './useTaskFavoritesRefresh';

const styles = stylex.create({
  overlay: {
    backgroundColor: cssVar.colorBgElevated,
    borderRadius: cssVar.borderRadius,
    boxShadow: cssVar.boxShadowSecondary,
    cursor: 'grabbing',
  },
});

const SortableFavoriteItem = memo<{ item: FavoriteItemType }>(({ item }) => {
  const { attributes, isDragging, listeners, setNodeRef, transform, transition } = useSortable({
    // A row still being added has no server id, so its position could not be saved.
    disabled: isOptimisticId(item.id),
    id: item.id,
  });

  return (
    <div
      ref={setNodeRef}
      style={{
        // The floating copy follows the pointer; the row itself marks where it will land.
        opacity: isDragging ? 0.4 : undefined,
        transform: CSS.Translate.toString(transform),
        transition,
        // Holding the press before the drag starts would otherwise select the title.
        userSelect: 'none',
      }}
      {...attributes}
      {...listeners}
      // Stop the browser's native link drag from hijacking the pointer.
      onDragStart={(e) => e.preventDefault()}
    >
      <FavoriteItem item={item} />
    </div>
  );
});

SortableFavoriteItem.displayName = 'SortableFavoriteItem';

const SortableFavoriteList = memo<{ items: FavoriteItemType[] }>(({ items }) => {
  const { t } = useTranslation('common');
  const reorderFavorites = useHomeStore((s) => s.reorderFavorites);
  useTaskFavoritesRefresh();
  const [activeId, setActiveId] = useState<string>();
  const ids = useMemo(() => items.map((item) => item.id), [items]);

  const sensors = useSensors(
    useSensor(RowMouseSensor, { activationConstraint: { distance: 5 } }),
    // A press-and-hold picks a row up on touch, so a vertical swipe still scrolls the sidebar.
    useSensor(RowTouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(RowKeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const activeItem = activeId ? items.find((item) => item.id === activeId) : undefined;
  const activeTitle = useFavoriteItemTitle(activeItem);

  const handleDragStart = ({ active }: DragStartEvent) => setActiveId(String(active.id));

  const handleDragEnd = async ({ active, over }: DragEndEvent) => {
    setActiveId(undefined);
    suppressNextClick();
    if (!over || active.id === over.id) return;

    try {
      await reorderFavorites(
        arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))),
      );
    } catch (error) {
      console.error('[favorite] failed to save the order', error);
      toast.error(t('favorite.reorderError'));
    }
  };

  return (
    <DndContext
      collisionDetection={closestCenter}
      sensors={sensors}
      onDragCancel={() => setActiveId(undefined)}
      onDragEnd={handleDragEnd}
      onDragStart={handleDragStart}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <Flexbox gap={1}>
          {items.map((item) => (
            <SortableFavoriteItem item={item} key={item.id} />
          ))}
        </Flexbox>
      </SortableContext>
      {createPortal(
        <DragOverlay dropAnimation={sortableRowDropAnimation}>
          {activeItem ? (
            <div {...stylex.props(styles.overlay)}>
              <NavItem
                icon={<FavoriteItemIcon item={activeItem} />}
                // The card itself is the surface: no hover tint on top of the white.
                style={{ backgroundColor: 'transparent' }}
                title={activeTitle}
              />
            </div>
          ) : null}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
});

SortableFavoriteList.displayName = 'SortableFavoriteList';

export { SortableFavoriteList };
