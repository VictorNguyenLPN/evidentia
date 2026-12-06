import { type ChatInputActionsProps } from '@lobehub/editor/react';
import { type StyleXStyles } from '@stylexjs/stylex';
import { memo } from 'react';

import { type DropdownPlacement } from './context';

export interface ActionToolbarProps {
  borderRadius?: number;
  disableCollapse?: boolean;
  dropdownPlacement?: DropdownPlacement;
  extraActionItems?: ChatInputActionsProps['items'];
}

interface ActionToolbarComponentProps extends ActionToolbarProps {
  xstyle?: StyleXStyles;
}

const ActionToolbar = memo<ActionToolbarComponentProps>(() => null);

export { ActionToolbar };
