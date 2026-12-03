import type { GoalGraphDecision } from '@lobechat/types';
import type { Command } from 'commander';
import pc from 'picocolors';

import { getTrpcClient } from '../../api/client';
import { outputJson, printTable, truncate } from '../../utils/format';
import { log } from '../../utils/logger';
import { resolveAppUrlBuilder } from '../task/url';
import { hasOperationToken } from './reads';

export function registerGoalTopicAndDecisionCommands(goal: Command) {
  goal
    .command('bind-topic <id>')
    .description(
      'Attach an existing goal to the current topic run: this agent supervises it from this topic, as if it had been created here with create --topic',
    )
    .option('--force', 'Move a goal that is already bound to another topic or task')
    .option(
      '--goal-only',
      'When the goal agent changes, leave existing tasks with their current agent',
    )
    .option('--json [fields]', 'Output JSON')
    .action(
      async (
        id: string,
        options: { force?: boolean; goalOnly?: boolean; json?: boolean | string },
      ) => {
        const operationId = process.env.LOBEHUB_OPERATION_ID;
        if (!operationId)
          throw new Error('bind-topic must run inside an agent topic (LOBEHUB_OPERATION_ID)');
        const client = await getTrpcClient();
        const buildUrl = await resolveAppUrlBuilder(client);
        const input = { force: options.force, goalOnly: options.goalOnly, id, operationId };
        // Same split as `create --topic`: the server takes the agent and
        // topic from the run; a local desktop run, whose operation lives
        // only on the client, also names them for the server to check.
        const result = hasOperationToken()
          ? await client.goal.bindOperationTopic.mutate(input)
          : await client.goal.bindTopic.mutate({
              ...input,
              agentId: process.env.LOBEHUB_AGENT_ID,
              topicId: process.env.LOBEHUB_TOPIC_ID,
            });
        const turnToken = result.turnToken;
        const url = buildUrl(`/goal/${encodeURIComponent(result.data!.goal.id)}`);
        if (options.json !== undefined)
          return outputJson(
            {
              ...result.data,
              previousSubject: result.previousSubject,
              reassignedTaskIds: result.reassignedTaskIds,
              turnToken,
              url,
            },
            options.json,
          );
        log.info(result.message);
        console.log(`${pc.bold('goal')}: ${url}`);
        if (turnToken) {
          console.log(
            `${pc.bold('planning turn')}: lh goal plan ${result.data!.goal.id} --token ${turnToken} --file <plan.json>`,
          );
        }
      },
    );

  goal
    .command('restart <id>')
    .description('Start every unfinished task over (cancel stale runs, reset to backlog)')
    .option(
      '--agent <id>',
      "Also hand the restarted tasks (and the goal's executor slot) to this agent",
    )
    .action(async (id: string, options: { agent?: string }) => {
      const result = await (
        await getTrpcClient()
      ).goal.restart.mutate({ agentId: options.agent, id });
      log.info(`${result.message}. Resume ticking with: lh goal run ${id}`);
    });

  goal
    .command('decisions <id>')
    .description('List durable decision gates')
    .option('--json [fields]', 'Output JSON')
    .action(async (id: string, options) => {
      const graph = (await (await getTrpcClient()).goal.graph.query({ id })).data;
      if (options.json !== undefined) return outputJson(graph.decisions, options.json);
      printTable(
        graph.decisions.map((decision: GoalGraphDecision) => [
          decision.status,
          truncate(decision.question, 60),
          decision.recommendedOptionId ?? '-',
          decision.id,
        ]),
        ['STATUS', 'QUESTION', 'RECOMMENDED', 'DECISION ID'],
      );
    });

  goal
    .command('decide <id> <decision-id>')
    .description('Resolve a durable decision gate')
    .requiredOption('--option <id>', 'Selected option ID')
    .option('--reason <text>', 'Resolution rationale')
    .action(async (id: string, decisionId: string, options) => {
      const result = await (
        await getTrpcClient()
      ).goal.decide.mutate({
        decisionId,
        id,
        optionId: options.option,
        resolution: options.reason,
      });
      log.info(result.message);
    });
}
