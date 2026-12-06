import { Block, Center, Icon, Text } from '@lobehub/ui';
import { PlusIcon } from 'lucide-react';
import { memo } from 'react';

import { useNavItemMetrics } from '../density';

interface EmptyStatusProps {
  className?: string;
  disabled?: boolean;
  onClick: () => void;
  title: string;
}

const EmptyNavItem = memo<EmptyStatusProps>(({ title, onClick, className, disabled }) => {
  const metrics = useNavItemMetrics();
  const mergedStyle =
    disabled || metrics.radius !== undefined
      ? {
          ...(metrics.radius === undefined ? undefined : { borderRadius: metrics.radius }),
          ...(disabled ? { cursor: 'not-allowed', opacity: 0.5 } : undefined),
        }
      : undefined;

  return (
    <Block
      horizontal
      align={'center'}
      aria-disabled={disabled || undefined}
      className={className}
      clickable={!disabled}
      gap={metrics.gap}
      height={metrics.rowHeight}
      paddingInline={metrics.paddingInline}
      role="button"
      style={mergedStyle}
      tabIndex={disabled ? -1 : 0}
      variant={'borderless'}
      onClick={disabled ? undefined : onClick}
      onKeyDown={(event) => {
        if (disabled || event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onClick();
        }
      }}
    >
      <Center flex={'none'} height={metrics.iconBox} width={metrics.iconBox}>
        <Icon icon={PlusIcon} size={'small'} />
      </Center>
      {/* One line like a NavItem: a long title (e.g. in a narrow sidebar) truncates
          instead of wrapping out of the fixed-height row. */}
      <Text
        ellipsis
        fontSize={metrics.fontSize}
        style={{ flex: 1, minWidth: 0 }}
        type={'secondary'}
      >
        {title}
      </Text>
    </Block>
  );
});

export { EmptyNavItem };
