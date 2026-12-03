import type { GoalEventEntityType, GoalEventType } from '@lobechat/types';
import type { Command } from 'commander';
import pc from 'picocolors';

import { getTrpcClient } from '../../api/client';
import { outputJson, printTable, truncate } from '../../utils/format';
import { log } from '../../utils/logger';
import { printGoalState, printGraph } from './format';
import { readMetricState } from './metric';
import { goalReads } from './reads';
import { GOAL_EVENT_TAIL_DEFAULT, goalUrlBuilder, toIso } from './utils';

export function registerGoalQueryCommands(goal: Command) {
  goal
    .command('list')
    .description('List goals with their graph roll-up')
    .option('--agent <id>', 'Filter by responsible agent')
    .option('--project <id>', 'Filter by project')
    .option('--status <status...>', 'Filter by lifecycle status')
    .option('--archived', 'List only archived goals (hidden otherwise)')
    .option('--limit <n>', 'Maximum rows', '50')
    .option('--json [fields]', 'Output JSON')
    .action(async (options) => {
      const result = await (
        await getTrpcClient()
      ).goal.list.query({
        agentId: options.agent,
        archived: options.archived || undefined,
        limit: Number.parseInt(options.limit, 10),
        projectId: options.project,
        statuses: options.status,
      });
      if (options.json !== undefined) {
        const goalUrl = await goalUrlBuilder();
        const goals = result.goals.map((item: { goal: { id: string } }) => ({
          ...item,
          url: goalUrl(item.goal.id),
        }));
        return outputJson(goals, options.json);
      }
      if (result.goals.length === 0) return log.info('No goals yet.');
      printTable(
        result.goals.map((item) => [
          item.goal.status,
          truncate(item.goal.title, 44),
          `${item.taskDone}/${item.taskTotal}`,
          String(item.findingCount),
          item.pendingDecisions > 0 ? pc.yellow(String(item.pendingDecisions)) : '-',
          `$${item.totalRunCost.toFixed(2)}`,
          item.goal.id,
        ]),
        ['STATUS', 'TITLE', 'TASKS', 'FINDINGS', 'NEEDS YOU', 'COST', 'GOAL ID'],
      );
    });

  const show = async (id: string, options: { json?: boolean | string }) => {
    const reads = await goalReads();
    const result = await reads.graph.query({ id });
    const url = (await goalUrlBuilder())(result.data.goal.id);
    const metrics = await readMetricState(reads, result.data);
    if (options.json !== undefined)
      return outputJson({ ...result.data, metrics, url }, options.json);
    printGraph(result.data, metrics);
    if (url) console.log(`${pc.bold('goal')}: ${url}`);
  };
  goal
    .command('show <id>')
    .description('Show goal and graph')
    .option('--json [fields]', 'Output JSON')
    .action(show);
  goal
    .command('graph <id>')
    .description('Show the Goal Graph')
    .option('--json [fields]', 'Output JSON')
    .action(show);

  goal
    .command('state <id>')
    .alias('inspect')
    .description('Explain why this Goal will or will not accept a plan right now')
    .option(
      '--events <n>',
      'Recent events to include (0 disables)',
      String(GOAL_EVENT_TAIL_DEFAULT),
    )
    .option('--json [fields]', 'Output JSON')
    .action(async (id: string, options: { events: string; json?: boolean | string }) => {
      const reads = await goalReads();
      const tail = Math.max(0, Number.parseInt(options.events, 10) || 0);
      const [graph, context] = await Promise.all([
        reads.graph.query({ id }),
        reads.planContext.query({ id }),
      ]);
      const events = tail > 0 ? (await reads.events.query({ id, limit: tail })).data.events : [];
      if (options.json !== undefined) return outputJson({ ...context.data, events }, options.json);
      printGoalState(graph.data, context.data, events);
    });

  goal
    .command('events <id>')
    .description("List this Goal's audit trail, newest first")
    .option('-L, --limit <n>', 'Events to fetch', '50')
    .option('--cursor <token>', 'Continue from the previous page (the token it printed)')
    .option('--entity <type>', 'Filter by entity: goal | node | edge | decision | task')
    .option(
      '--type <type>',
      'Filter by event: created | updated | activated | resolved | rejected | retired | linked | unlinked',
    )
    .option('--json [fields]', 'Output JSON')
    .action(
      async (
        id: string,
        options: {
          cursor?: string;
          entity?: GoalEventEntityType;
          json?: boolean | string;
          limit: string;
          type?: GoalEventType;
        },
      ) => {
        const reads = await goalReads();
        const result = await reads.events.query({
          cursor: options.cursor,
          entityType: options.entity,
          eventType: options.type,
          id,
          limit: Number.parseInt(options.limit, 10),
        });
        if (options.json !== undefined) return outputJson(result.data, options.json);
        if (result.data.events.length === 0) return log.info('No events.');
        printTable(
          result.data.events.map((event) => [
            toIso(event.createdAt),
            `${event.entityType} ${event.eventType}`,
            event.actorType,
            truncate(event.reason ?? '-', 64),
            event.id,
          ]),
          ['TIME', 'EVENT', 'ACTOR', 'REASON', 'EVENT ID'],
        );
        if (result.data.nextCursor)
          console.log(
            pc.dim(`\nMore may follow — continue with --cursor "${result.data.nextCursor}"`),
          );
      },
    );

  goal
    .command('supervision <id>')
    .description('Inspect recovery incidents, diagnostic topic and effective recovery rate')
    .action(async (id: string) => {
      const result = await (await getTrpcClient()).goal.supervision.query({ id });
      outputJson(result.data);
    });
}
