import { type PortalImpl } from '../types';
import { Body } from './Body';
import { Title } from './Title';
import { useGoalNorthStarMoreMenu } from './useMoreMenu';

export const GoalNorthStar: PortalImpl = { Body, Title, useMoreMenu: useGoalNorthStarMoreMenu };
