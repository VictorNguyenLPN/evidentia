import type { ComponentProps } from 'react';

import { ProviderMenu } from '../../ProviderMenu';
import { ProviderFrame } from './Frame';

export const Layout = (props: Omit<ComponentProps<typeof ProviderFrame>, 'renderMenu'>) => (
  <ProviderFrame {...props} renderMenu={(menuProps) => <ProviderMenu {...menuProps} />} />
);
