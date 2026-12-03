'use client';

import { memo } from 'react';

import { Header as PortalChromeHeader } from '@/features/Portal/components/Header';

import { Title } from './Title';

const Header = memo<{ onClose?: () => void }>(({ onClose }) => (
  <PortalChromeHeader title={<Title />} onClose={onClose} />
));

Header.displayName = 'AcceptanceCheckPortalHeader';

export { Header };
