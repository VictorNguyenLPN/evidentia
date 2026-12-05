import { type PortalImpl } from '../types';
import { Body } from './Body';
import { TaskDetailHeader as Header } from './Header';
import { Title } from './Title';
import { useTaskDetailMoreMenu } from './useMoreMenu';

export const TaskDetail: PortalImpl = { Body, Header, Title, useMoreMenu: useTaskDetailMoreMenu };
