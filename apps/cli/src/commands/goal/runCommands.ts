import type { GoalTickResult } from '@lobechat/types';
import type { Command } from 'commander';

import { getTrpcClient } from '../../api/client';
import { outputJson } from '../../utils/format';
import { log } from '../../utils/logger';
import { printTick } from './format';
import {
  type GoalRunTickResult,
  isSameWaitingState,
  sleep,
  terminalOutcomes,
  tickWithRetry,
} from './utils';

export function registerGoalRunCommands(goal: Command) {
  goal
    .command('tick <id>')
    .description('Advance exactly one deterministic coordinator step')
    .option('--json [fields]', 'Output JSON')
    .action(async (id: string, options) => {
      const result = await (await getTrpcClient()).goal.tick.mutate({ id });
      if (options.json !== undefined) return outputJson(result.data, options.json);
      printTick(result.data);
    });

  goal
    .command('run <id>')
    .description('Tick until the goal reaches a stop condition')
    .option(
      '--max-ticks <n>',
      'Safety limit on ADVANCING ticks; idle polls of an unchanged waiting state do not count',
      '100',
    )
    .option('--poll-ms <ms>', 'Delay while waiting for task execution', '3000')
    .option(
      '--retry-window-ms <ms>',
      'Keep retrying a failing tick for this long before giving up (0 disables retry)',
      '600000',
    )
    .option('--json', 'Output tick results as JSON')
    .action(
      async (
        id: string,
        options: { json?: boolean; maxTicks: string; pollMs: string; retryWindowMs: string },
      ) => {
        const client = await getTrpcClient();
        const results: GoalRunTickResult[] = [];
        const maxTicks = Number.parseInt(options.maxTicks, 10);
        const pollMs = Number.parseInt(options.pollMs, 10);
        const retryWindowMs = Number.parseInt(options.retryWindowMs, 10);
        // Only ticks that CHANGED something count against the budget. Polling an
        // unchanged `waiting_external` state is the coordinator idling while a
        // Task runs — a Task that legitimately takes an hour would otherwise
        // burn the whole allowance on no-ops and stop a healthy goal half-way.
        let advancingTicks = 0;
        let exhaustedBudget = false;
        for (;;) {
          // Pinned explicitly: inferring `T` through the callback collapses the
          // router's return type to `unknown` in the CLI's standalone
          // type-check, which has no built `@lobechat/types` to resolve against.
          const { data } = await tickWithRetry<{ data: GoalTickResult }>(
            () => client.goal.tick.mutate({ id }),
            retryWindowMs,
            (error, delayMs) => {
              if (options.json) return;
              const message = error instanceof Error ? error.message : String(error);
              log.warn(`Tick failed (${message}); retrying in ${delayMs}ms`);
            },
          );
          const previous = results.at(-1);
          const isIdlePoll = isSameWaitingState(previous, data);
          if (isIdlePoll) {
            previous.pollCount = (previous.pollCount ?? 1) + 1;
            previous.waitedMs = (previous.waitedMs ?? pollMs) + pollMs;
          } else {
            advancingTicks++;
            results.push(
              data.outcome === 'waiting_external'
                ? { ...data, pollCount: 1, waitedMs: pollMs }
                : data,
            );
            if (!options.json) printTick(data);
          }
          if (terminalOutcomes.has(data.outcome)) break;
          if (!isIdlePoll && advancingTicks >= maxTicks) {
            exhaustedBudget = true;
            break;
          }
          if (data.outcome === 'waiting_external') await sleep(pollMs);
        }
        if (options.json) outputJson(results);
        if (exhaustedBudget) {
          // A half-finished goal must not look like success to a wrapper script:
          // the whole reason this branch exists is that the run still has work
          // left, so leave a non-zero code behind for the caller to branch on.
          process.exitCode = 1;
          log.warn(
            `Stopped after ${advancingTicks} advancing ticks (--max-ticks ${maxTicks}); the goal is unfinished. Resume with: lh goal run ${id}`,
          );
        }
      },
    );
}
