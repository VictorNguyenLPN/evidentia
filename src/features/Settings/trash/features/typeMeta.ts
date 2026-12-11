import type { TrashResourceType } from '@lobechat/types';
import {
  BotIcon,
  ChartNoAxesColumnIcon,
  FileIcon,
  FileTextIcon,
  FolderKanbanIcon,
  GitBranchIcon,
  HashIcon,
  LayoutDashboardIcon,
  LibraryBigIcon,
  ListTodoIcon,
  MessageSquareIcon,
} from 'lucide-react';

/** Icon per recycle-bin resource kind — mirrors the sidebar / recents glyphs. */
export const TRASH_TYPE_ICON: Record<TrashResourceType, typeof HashIcon> = {
  agent: BotIcon,
  channel: HashIcon,
  channelThread: GitBranchIcon,
  dashboard: LayoutDashboardIcon,
  document: FileTextIcon,
  file: FileIcon,
  knowledgeBase: LibraryBigIcon,
  message: MessageSquareIcon,
  project: FolderKanbanIcon,
  task: ListTodoIcon,
  topic: HashIcon,
  widget: ChartNoAxesColumnIcon,
};

/** Order the type filter shows kinds in — most-deleted first. */
export const TRASH_TYPE_ORDER: TrashResourceType[] = [
  'topic',
  'agent',
  'task',
  'file',
  'document',
  'knowledgeBase',
  'project',
  'message',
  'widget',
  'dashboard',
  'channel',
  'channelThread',
];
