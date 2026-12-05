import type { PortalImpl } from '../types';
import { Body } from './Body';
import { AcceptanceHeader as Header } from './Header';
import { Title } from './Title';
import { useAcceptanceMoreMenu } from './useMoreMenu';

export const Acceptance: PortalImpl = { Body, Header, Title, useMoreMenu: useAcceptanceMoreMenu };
