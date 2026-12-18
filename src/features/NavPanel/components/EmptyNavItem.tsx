import { PlusIcon } from 'lucide-react';

import { NavItem } from './NavItem';

interface EmptyStatusProps {
  className?: string;
  disabled?: boolean;
  onClick: () => void;
  title: string;
}

const EmptyNavItem = ({ title, onClick, className, disabled }: EmptyStatusProps) => {
  return (
    <NavItem
      className={className}
      disabled={disabled}
      icon={PlusIcon}
      role="button"
      tabIndex={disabled ? -1 : 0}
      title={title}
      onClick={onClick}
      onKeyDown={(event) => {
        if (disabled || event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onClick();
        }
      }}
    />
  );
};

export { EmptyNavItem };
