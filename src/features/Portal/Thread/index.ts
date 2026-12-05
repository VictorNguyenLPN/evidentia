import { type PortalImpl } from '../types';
import { ThreadChat as Chat } from './Chat';
import { Header } from './Header';
import { useThreadMoreMenu } from './useMoreMenu';

export const Thread: PortalImpl = {
  Body: Chat,
  Header,
  Title: () => null,
  useMoreMenu: useThreadMoreMenu,
};
