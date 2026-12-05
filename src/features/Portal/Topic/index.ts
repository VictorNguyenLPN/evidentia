import { type PortalImpl } from '../types';
import { TopicChat as Chat } from './Chat';
import { Header } from './Header';
import { useTopicMoreMenu } from './useMoreMenu';

export const Topic: PortalImpl = {
  Body: Chat,
  Header,
  Title: () => null,
  useMoreMenu: useTopicMoreMenu,
};
