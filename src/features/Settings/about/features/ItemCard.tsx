import { Block, cssVar, Icon } from '@lobehub/ui';
import { type LucideIcon } from 'lucide-react';
import { memo } from 'react';

export interface ItemCardProps {
  href: string;
  icon?: LucideIcon;
  iconFill?: boolean;
  label: string;
  value: string;
}

const ItemCard = memo<ItemCardProps>(({ label, icon, iconFill = true, href }) => (
  <a href={href} rel="noreferrer" style={{ color: 'inherit' }} target="_blank">
    <Block clickable horizontal gap={8} paddingBlock={8} paddingInline={12}>
      {icon && (
        <Icon
          aria-hidden
          color={cssVar.colorText}
          fill={iconFill ? cssVar.colorText : undefined}
          icon={icon}
          size={16}
        />
      )}
      {label}
    </Block>
  </a>
));

export { ItemCard };
