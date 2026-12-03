import type { Command } from 'commander';

import { registerGoalAccessCommands } from './access';
import { registerGoalArchiveCommands } from './archive';
import { registerGoalAssignmentCommands } from './assignment';
import { registerGoalConfigurationCommands } from './configuration';
import { registerGoalTopicAndDecisionCommands } from './decisionCommands';
import { registerGoalGraphEditCommands } from './graphEdit';
import {
  registerGoalCreateAndStartCommands,
  registerGoalLifecycleCommands,
} from './lifecycleCommands';
import { registerGoalMarkCommands } from './mark';
import { registerGoalMetricCommands } from './metric';
import { registerGoalObjectiveCommands } from './objective';
import { registerGoalPlanCommands } from './planCommands';
import { registerGoalQueryCommands } from './queryCommands';
import { registerGoalReportCommand } from './report';
import { registerGoalRunCommands } from './runCommands';

export function registerGoalCommand(program: Command) {
  const goal = program.command('goal').description('Run long-horizon Goal Graphs');

  registerGoalPlanCommands(goal);
  registerGoalReportCommand(goal);
  registerGoalCreateAndStartCommands(goal);
  registerGoalQueryCommands(goal);
  registerGoalRunCommands(goal);
  registerGoalLifecycleCommands(goal);

  registerGoalAccessCommands(goal);
  registerGoalArchiveCommands(goal);
  registerGoalAssignmentCommands(goal);
  registerGoalConfigurationCommands(goal);

  registerGoalTopicAndDecisionCommands(goal);
  registerGoalGraphEditCommands(goal);
  registerGoalMarkCommands(goal);
  registerGoalMetricCommands(goal);
  registerGoalObjectiveCommands(goal);
}
