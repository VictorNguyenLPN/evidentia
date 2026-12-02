import { Block, cssVar, Icon } from '@lobehub/ui';
import { type LucideIcon } from 'lucide-react';
import { memo } from 'react';

export interface ItemCardProps {
  disabled?: boolean;
  href: string;
  icon?: LucideIcon;
  iconFill?: boolean;
  label: string;
  value: string;
}

const ItemCard = memo<ItemCardProps>(({ disabled, label, icon, iconFill = true, href }) => {
  const isDisabled = disabled || !href;
  const content = (
    <Block
      horizontal
      aria-disabled={isDisabled || undefined}
      clickable={!isDisabled}
      gap={12}
      paddingBlock={12}
      paddingInline={18}
      style={isDisabled ? { cursor: 'not-allowed', opacity: 0.5 } : undefined}
    >
      {icon &&
        (iconFill ? (
          <Icon fill={cssVar.colorText} icon={icon} size={18} />
        ) : (
          <Icon color={cssVar.colorText} icon={icon} size={18} />
        ))}
      {label}
    </Block>
  );

  if (isDisabled) return content;

  return (
    <a href={href} rel="noreferrer" style={{ color: 'inherit' }} target="_blank">
      {content}
    </a>
  );
});

export default ItemCard;
