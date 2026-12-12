import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Avatar, Button, Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { GripVerticalIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { ProviderIcon } from '@/components/LobeIcons';
import { type AiProviderListItem } from '@/types/aiProvider';

interface GroupItemProps extends AiProviderListItem {
  disabled?: boolean;
}

const styles = stylex.create({
  row: {
    backgroundColor: { 'default': cssVar.colorBgElevated, ':hover': cssVar.colorFillTertiary },
    borderRadius: cssVar.borderRadius,
    height: 36,
    paddingInline: 8,
    position: 'relative',
  },
  dragging: {
    backgroundColor: cssVar.colorBgElevated,
    boxShadow: cssVar.boxShadowSecondary,
    zIndex: 1,
  },
  handle: {
    cursor: { 'default': 'grab', ':active': 'grabbing' },
    touchAction: 'none',
  },
});

export const GroupItem = ({ id, name, source, logo, disabled }: GroupItemProps) => {
  const { t } = useTranslation('modelProvider');
  const {
    attributes,
    isDragging,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ disabled, id });

  return (
    <Flexbox
      horizontal
      align={'center'}
      as={'li'}
      className={stylex.props(styles.row, isDragging && styles.dragging).className}
      justify={'space-between'}
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform && { ...transform, x: 0 }), transition }}
    >
      <Flexbox horizontal align={'center'} gap={8}>
        {source === 'custom' && logo ? (
          <Avatar
            alt={name || id}
            avatar={logo}
            shape={'square'}
            size={24}
            style={{ borderRadius: 6 }}
          />
        ) : (
          <ProviderIcon provider={id} size={24} style={{ borderRadius: 6 }} type={'avatar'} />
        )}
        {name}
      </Flexbox>
      <Button
        {...attributes}
        {...listeners}
        aria-label={t('list.reorderProvider', { provider: name || id })}
        className={stylex.props(styles.handle).className}
        disabled={disabled}
        icon={<GripVerticalIcon aria-hidden size={16} />}
        ref={setActivatorNodeRef}
        size={'small'}
        variant={'text'}
      />
    </Flexbox>
  );
};
