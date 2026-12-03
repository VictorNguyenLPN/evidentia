import { readFile } from 'node:fs/promises';

import { goalSeedDependencyProblem } from '@lobechat/utils/goalSeeds';
import { type Command, Option } from 'commander';
import pc from 'picocolors';

import { getTrpcClient } from '../../api/client';
import { confirm, outputJson } from '../../utils/format';
import { log } from '../../utils/logger';
import { resolveAppUrlBuilder } from '../task/url';
import { ensureCreatedGoalTaskModel, parseGoalModelConfig } from './assignment';
import { printGraph } from './format';
import { hasOperationToken } from './reads';
import { missingSeedDependencies, parseTaskFile } from './seedTasks';
import { parseVariant } from './utils';

export function registerGoalCreateAndStartCommands(goal: Command) {
  goal
    .command('create <title>')
    .option(
      '--max-manager-turns <n>',
      'Add a main Agent with this turn limit; it takes over problems the system planner cannot route',
    )
    .summary('Create a goal and seed its graph')
    .description(
      [
        'Create a goal and seed its graph.',
        '',
        'From a chat, create it with --topic. The goal opens as a draft bound to this topic: nothing is',
        'dispatched until it is started, so arrange it first:',
        '  1. Place the tasks: -t <titles...>, --task-file <json> for briefs and dependsOn order, or later',
        '     `lh goal add-node <id> task <title> -d <brief>` and `lh goal add-edge` (`remove-edge` undoes one).',
        '  2. Check the graph the command prints (or `lh goal show <id>`).',
        '  3. Start it: `lh goal start <id>` (see `lh man goal start`). The owner can also start it from the',
        '     goal page.',
        '',
        'Many tasks that apply one recipe to different units (migrate N stores, cache N resources, update N',
        'callers) should run as a batch: seed every unit as a task, then start with',
        '`--rollout canary --recipe-file <md> --probes <2-5 node ids>`. The probes run first; the other units',
        'are released wave by wave only after the probes ran through without a person.',
        '',
        'Without --topic the goal is standalone and starts at once; omit -t to let the planner decompose it.',
      ].join('\n'),
    )
    .option('-r, --requirement <text>', 'Acceptance requirement')
    .option(
      '-i, --instruction <text>',
      "The ask in the user's own words, shown on the problem node",
    )
    .option('-t, --task <title...>', 'Seed task node titles (omit to let the planner decompose)')
    .option(
      '--task-file <path>',
      'Seed tasks from a JSON array of {"title","description","dependsOn":[titles]}',
    )
    .option(
      '--agent <id>',
      'Goal agent: supervises and plans the goal (defaults to the current agent)',
    )
    .option(
      '--task-agent <id>',
      "Dedicated executor for the goal's tasks (defaults to the goal agent)",
    )
    .option('--task-model <model>', "Model the goal's tasks run on (needs --task-provider)")
    .option('--task-provider <provider>', 'Provider of --task-model')
    .option('--project <id>', 'Project ID')
    .option(
      '--visibility <visibility>',
      'Workspace visibility: private (only you) or public (every member). Defaults to private when the goal or task agent is private, else public',
    )
    .option('--explore <instruction>', 'Explore alternatives using completed experiment results')
    .option('--max-experiments <n>', 'Maximum experiment nodes (requires --explore, default 10)')
    .option(
      '--max-supervision-incidents <n>',
      'Maximum supervised interruptions (supervision is always on; default 10, maximum 100)',
    )
    .option('--max-rounds <n>', 'Maximum goal rounds')
    .option('--max-cost <usd>', 'Maximum total cost in USD')
    .option('--max-attempts-per-task <n>', 'Attempts per Task before opening a decision gate')
    .option(
      '--max-concurrent-tasks <n>',
      "How many of this goal's tasks may run at once (default 3)",
    )
    .option(
      '--rollout <mode>',
      'Batch roll-out policy: canary (probe first, then waves), full, or off to forbid a batch. Omit to decide when starting (lh goal start --rollout) or let the planner decide',
    )
    .option('--canary-size <n>', 'Probe size K for --rollout canary (default 5, maximum 5)')
    .option('--wave-size <n>', 'Units released per wave after the gate passes (default 5)')

    .option('--max-steps-per-run <n>', 'Optional agent step cap per Task run (for example 500)')
    .option(
      '--operation-lease-timeout-ms <n>',
      'Reclaim a Task operation after this idle time (minimum: 60000)',
    )
    .option(
      '--topic',
      "Link the goal to the current topic. Use it whenever you create a goal for the user from a chat, not only for /goal: without it the goal is standalone and never shows on this topic's goal tray. This agent supervises the goal from this topic. The goal opens as a draft: arrange its tasks, then run `lh goal start <id>`",
    )
    // Former name of --topic, kept so existing prompts and scripts keep working.
    .addOption(new Option('--conversation').hideHelp())
    .option('--criterion <text...>', 'Acceptance criterion (repeatable)')
    .option('--json [fields]', 'Output JSON')
    .action(async (title: string, options) => {
      if (options.maxExperiments && !options.explore) {
        throw new Error('--max-experiments requires --explore');
      }
      if (options.rollout && !['canary', 'full', 'off'].includes(options.rollout)) {
        throw new Error('--rollout must be one of: canary, full, off');
      }
      if (options.visibility && !['private', 'public'].includes(options.visibility)) {
        throw new Error('--visibility must be one of: private, public');
      }
      const seedTasks = [
        ...((options.task as string[] | undefined) ?? []),
        ...(options.taskFile ? parseTaskFile(await readFile(options.taskFile, 'utf8')) : []),
      ];
      const taskModel = parseGoalModelConfig(
        { model: options.taskModel, provider: options.taskProvider },
        { model: '--task-model', provider: '--task-provider' },
      );
      const seedProblem = goalSeedDependencyProblem(seedTasks);
      if (seedProblem) throw new Error(`--task-file: ${seedProblem}`);
      const operationId = process.env.LOBEHUB_OPERATION_ID;
      const fromTopic = Boolean(options.topic || options.conversation);
      if (fromTopic && !operationId) {
        throw new Error(
          '--topic must run inside an agent topic (LOBEHUB_OPERATION_ID). If this shell lost it, find the running operation with `lh trace op list --topic <topicId>` and export it',
        );
      }
      const client = await getTrpcClient();
      const buildUrl = await resolveAppUrlBuilder(client);
      const goalInput = {
        // Supervision is stated by the client, not left to the server: this CLI
        // ships on its own and can be pointed at a server that predates the
        // creation invariant, where nothing else would turn supervision on now
        // that `--supervise` is gone.
        config: {
          exploration: options.explore
            ? {
                instruction: options.explore,
                maxExperiments: Number(options.maxExperiments ?? 10),
              }
            : undefined,
          manager: options.maxManagerTurns
            ? { maxTurns: Number(options.maxManagerTurns) }
            : undefined,
          maxConcurrentTasks: options.maxConcurrentTasks
            ? Number.parseInt(options.maxConcurrentTasks, 10)
            : undefined,
          recovery: {
            maxAttemptsPerTask: options.maxAttemptsPerTask
              ? Number.parseInt(options.maxAttemptsPerTask, 10)
              : undefined,
            maxStepsPerRun: options.maxStepsPerRun
              ? Number.parseInt(options.maxStepsPerRun, 10)
              : undefined,
            operationLeaseTimeoutMs: options.operationLeaseTimeoutMs
              ? Number.parseInt(options.operationLeaseTimeoutMs, 10)
              : undefined,
          },
          // Auto-detection is the default: with no `--rollout`, the planner's
          // homogeneity claim decides. `off` forbids a batch outright.
          rollout: options.rollout
            ? {
                canarySize: options.canarySize
                  ? Number.parseInt(options.canarySize, 10)
                  : undefined,
                trigger: options.rollout,
                waveSize: options.waveSize ? Number.parseInt(options.waveSize, 10) : undefined,
              }
            : undefined,
          supervision: {
            enabled: true,
            ...(options.maxSupervisionIncidents
              ? { maxIncidents: Number.parseInt(options.maxSupervisionIncidents, 10) }
              : {}),
          },
          taskAgentId: options.taskAgent,
        },
        criteria: (options.criterion as string[] | undefined)?.map((criterion) => ({
          title: criterion,
        })),
        maxRounds: options.maxRounds ? Number.parseInt(options.maxRounds, 10) : undefined,
        maxTotalCost: options.maxCost ? Number.parseFloat(options.maxCost) : undefined,
        problemDescription: options.instruction,
        projectId: options.project,
        requirement: options.requirement,
        taskModelConfig: taskModel ?? undefined,
        tasks: seedTasks.length ? seedTasks : undefined,
        title,
        visibility: options.visibility,
      };
      // A topic goal takes its agent and topic from the running
      // operation on the server; the CLI only names the run. Device and gateway
      // runs hold an operation token, which only the operation endpoint accepts.
      // A local desktop run keeps its operation client-side, so it also names
      // its topic and agent for the server to check.
      const result = fromTopic
        ? hasOperationToken()
          ? await client.goal.createConversationGoal.mutate({
              ...goalInput,
              draft: true,
              operationId: operationId!,
            })
          : await client.goal.create.mutate({
              ...goalInput,
              agentId: process.env.LOBEHUB_AGENT_ID,
              conversationOperationId: operationId,
              conversationTopicId: process.env.LOBEHUB_TOPIC_ID,
              draft: true,
            })
        : await client.goal.create.mutate({
            ...goalInput,
            agentId: options.agent ?? process.env.LOBEHUB_AGENT_ID,
            createdByAgentId: process.env.LOBEHUB_AGENT_ID,
          });
      const undrawn = missingSeedDependencies(result.data!, seedTasks);
      if (undrawn.length)
        log.warn(
          `The server did not draw these dependsOn edges (it may predate dependsOn); add them with \`lh goal add-edge\`: ${undrawn.join('; ')}`,
        );
      const turnToken = 'turnToken' in result ? result.turnToken : undefined;
      await ensureCreatedGoalTaskModel(client, result.data!.goal, taskModel, turnToken);
      // `goal.create` returns the whole graph snapshot, so the id is on its
      // goal — `result.data.id` is undefined, and the CLI cannot resolve the
      // router's types to catch that, which is how it reached a printed URL.
      const url = buildUrl(`/goal/${encodeURIComponent(result.data!.goal.id)}`);
      if (options.json !== undefined)
        return outputJson({ ...result.data, turnToken, url }, options.json);
      printGraph(result.data!);
      console.log(`${pc.bold('goal')}: ${url}`);
      if (result.data!.goal.status === 'draft')
        console.log(
          `${pc.bold('draft')}: nothing runs yet. Arrange the tasks, then start it: lh goal start ${result.data!.goal.id}`,
        );
      if (turnToken) {
        console.log(
          `${pc.bold('planning turn')}: lh goal plan ${result.data!.goal.id} --token ${turnToken} --file <plan.json>`,
        );
      }
    });

  goal
    .command('start <id>')
    .summary('Start a draft goal')
    .description(
      [
        'Start a draft goal. Until now nothing was dispatched; from here the coordinator runs its tasks.',
        '',
        'Plain start dispatches the arranged tasks under the goal budget. To run many tasks of one recipe as a',
        'batch, pass --rollout with the recipe and 2-5 probe node ids: the probes move into a batch and run',
        'first; every other seed task (or only --units) leaves the graph as a roster unit, its description',
        "kept as that unit's note, and is released wave by wave once the probes ran through without a person.",
        'A rejected release goes back to the main Agent to rewrite the plan for review. Tasks that differ',
        'only in names, files or details are one recipe; steps that differ are not: start those without --rollout.',
        'Inside a batch a seed may depend only on a probe, and folded seeds need distinct titles.',
        '',
        'Starting a draft that holds tasks settles the planning turn that created it: submit any plan with',
        'lh goal plan before starting, not after.',
      ].join('\n'),
    )
    .option('--rollout <mode>', 'Fold the seed tasks into a batch: canary or full')
    .option('--probes <nodeIds...>', 'Seed task node ids that run first (2-5 for canary)')
    .option(
      '--units <nodeIds...>',
      'Seed task node ids that become batch units (default: every other seed)',
    )
    .option('--recipe <text>', 'The procedure every unit follows')
    .option('--recipe-file <path>', 'Read the recipe from a markdown file')
    .option(
      '--variant <axis=values...>',
      'An axis the units differ along, e.g. mechanism=replica,swr (repeatable); the gate holds until the probes cover each value',
    )
    .option('--operation <id>', 'Defaults to LOBEHUB_OPERATION_ID')
    .option('--json', 'Output JSON')
    .action(
      async (
        id: string,
        options: {
          json?: boolean;
          operation?: string;
          probes?: string[];
          recipe?: string;
          recipeFile?: string;
          rollout?: string;
          units?: string[];
          variant?: string[];
        },
      ) => {
        let rollout;
        if (options.rollout) {
          if (!['canary', 'full'].includes(options.rollout))
            throw new Error('--rollout must be canary or full');
          const recipe = options.recipeFile
            ? await readFile(options.recipeFile, 'utf8')
            : options.recipe;
          if (!recipe?.trim()) throw new Error('--rollout needs --recipe or --recipe-file');
          if (!options.probes?.length) throw new Error('--rollout needs --probes <nodeIds...>');
          rollout = {
            probeNodeIds: options.probes,
            recipe,
            trigger: options.rollout as 'canary' | 'full',
            unitNodeIds: options.units,
            variants: options.variant?.map(parseVariant),
          };
        } else if (options.probes || options.units || options.recipe || options.recipeFile) {
          throw new Error('--probes, --units and --recipe only apply with --rollout');
        }
        const client = await getTrpcClient();
        const operationId = options.operation ?? process.env.LOBEHUB_OPERATION_ID;
        const result =
          hasOperationToken() && operationId
            ? await client.goal.startOperation.mutate({ id, operationId, rollout })
            : await client.goal.start.mutate({ id, rollout });
        if (options.json) return outputJson(result.data);
        log.info(
          rollout
            ? `${result.message}: ${rollout.probeNodeIds.length} probes run first, the rest wait behind the batch gate`
            : result.message,
        );
      },
    );
}

export function registerGoalLifecycleCommands(goal: Command) {
  goal
    .command('pause <id>')
    .description('Pause goal coordination')
    .action(async (id: string) => {
      const client = await getTrpcClient();
      const result = await client.goal.pause.mutate({ id });
      log.info(result.message);
    });

  goal
    .command('resume <id>')
    .description('Resume goal coordination')
    .option(
      '--confirm-exit',
      'Confirm the main Agent planning turn the goal paused on has ended, and settle it before resuming',
    )
    .action(async (id: string, options: { confirmExit?: boolean }) => {
      const client = await getTrpcClient();
      const result = await client.goal.resume.mutate({
        id,
        ...(options.confirmExit ? { confirmExit: true } : {}),
      });
      log.info(result.message);
    });

  goal
    .command('delete <id>')
    .description('Delete a goal and its graph')
    .option('--yes', 'Skip confirmation prompt')
    .action(async (id: string, options: { yes?: boolean }) => {
      if (!options.yes && !(await confirm(`Delete goal ${id}? This cannot be undone.`))) {
        console.log('Cancelled.');
        return;
      }
      const client = await getTrpcClient();
      const result = await client.goal.delete.mutate({ id });
      log.info(result.message);
    });
}
