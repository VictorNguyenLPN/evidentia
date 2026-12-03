import { readFile } from 'node:fs/promises';

import type { Command } from 'commander';

import { getTrpcClient } from '../../api/client';
import { outputJson } from '../../utils/format';
import { hasOperationToken } from './reads';
import { explainPlanRefusal } from './utils';

export function registerGoalPlanCommands(goal: Command) {
  goal
    .command('wake <id>')
    .description('Deliver an external result to a specific Goal wait')
    .requiredOption('--token <token>', 'managerState.token from the waiting Goal')
    .requiredOption('--event <id>', 'Stable delivery ID')
    .requiredOption('--type <type>', 'Event type declared by the wait')
    .requiredOption('--key <key>', 'Event correlation key declared by the wait')
    .option('--summary <text>', 'Short observation')
    .option('--reference <reference>', 'Evidence reference, not an inline dataset')
    .option('--json', 'Output JSON')
    .action(
      async (
        id: string,
        options: {
          event: string;
          json?: boolean;
          key: string;
          reference?: string;
          summary?: string;
          token: string;
          type: string;
        },
      ) => {
        const client = await getTrpcClient();
        const result = await client.goal.wake.mutate({
          eventId: options.event,
          id,
          key: options.key,
          reference: options.reference,
          summary: options.summary,
          type: options.type,
          waitToken: options.token,
        });
        if (options.json) outputJson(result.data);
        else
          console.log(
            result.data.accepted
              ? 'Event recorded; Goal continuation queued.'
              : `Event not applied: ${result.data.reason}`,
          );
      },
    );
  goal
    .command('plan <id>')
    .summary('Atomically submit the current main Agent plan')
    .description(
      [
        'Atomically submit the current main Agent plan.',
        '',
        'A tasks plan lists 1-10 tasks, each a title, a self-contained description and an optional dependsOn.',
        'When the work applies one recipe to many units (migrate N stores to one mechanism, give N resources',
        'the same caching, update N callers), declare a batch instead of listing every unit: add "rollout" with',
        '"recipe" (the procedure every unit follows), "units" (every unit beyond the probes, as a title or',
        '{"title","description"}), optional "skillName" (kebab-case, what the recipe does) and "variants"',
        '([{"axis","values"}]); "tasks" then hold 2-5 representative probes. The probes run first; once they',
        'ran through without a person the owner approves the first wave, and each later wave is handed to this agent to release or escalate; a rejected',
        'release comes back to this agent to rewrite the plan for review. Units that differ',
        'only in names, files or details are still one mould; work whose steps differ per task is not.',
      ].join('\n'),
    )
    .requiredOption(
      '--file <path>',
      'JSON plan: action tasks/wait/verify/retry/escalate/release/revise_plan, reason and action fields; a tasks plan may add "rollout" to run its units as a batch; release answers a batch release handed to this turn; revise_plan answers a plan the owner sent back, with "recipe" the full revised plan and optional "rerun" the experiment unit ids to run again on it (omitted: all), and answers settled probes to distill with "recipe" and optional "rerun" the probe ids that fall short of it (omitted: none)',
    )
    .requiredOption('--token <token>', 'Current server-issued planning turn token')
    .option('--operation <id>', 'Defaults to LOBEHUB_OPERATION_ID')
    .option('--json', 'Output JSON')
    .action(
      async (
        id: string,
        options: { file: string; json?: boolean; operation?: string; token: string },
      ) => {
        const operationId = options.operation ?? process.env.LOBEHUB_OPERATION_ID;
        if (!operationId) throw new Error('Current manager operation ID required');
        // Read and parse the plan BEFORE any network call: a missing or malformed
        // file is a local error, and must not be dressed up as a server refusal
        // just because the Goal's own admission happens to be non-OK.
        const plan = JSON.parse(await readFile(options.file, 'utf8'));
        const client = await getTrpcClient();
        const endpoint = hasOperationToken()
          ? client.goal.submitOperationPlan
          : client.goal.submitPlan;
        try {
          const result = await endpoint.mutate({ id, operationId, plan, token: options.token });
          if (options.json) outputJson(result.data);
          else
            console.log(
              'Plan recorded; the coordinator will continue after this Agent turn exits.',
            );
        } catch (error) {
          // A refusal is a verdict about this turn, so print the server's own
          // admission before the error propagates: the bare message ("Stale
          // planning input") cannot say which precondition failed. The plan
          // travels with it — the read is only as specific as the plan it sees.
          // stderr, not stdout: `--json` callers parse stdout, and a refusal
          // must not turn it into prose.
          const explanation = await explainPlanRefusal(id, {
            operation: options.operation,
            plan,
            token: options.token,
          });
          if (explanation) console.error(explanation);
          throw error;
        }
      },
    );
}
