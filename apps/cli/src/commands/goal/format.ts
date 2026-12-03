import type {
  GoalGraphEvent,
  GoalGraphSnapshot,
  GoalPlanContext,
  GoalTickResult,
} from '@lobechat/types';
import pc from 'picocolors';

import { printTable, truncate } from '../../utils/format';
import { inverseEdgeLabel, nodeIcon } from './graphGlyphs';
import { type GoalMetricState, printMetricState } from './metric';
import { admissionHint, shortHash, toIso } from './utils';

/**
 * Recorded receipt against what the server computes now. The snapshot a plan is
 * validated against is server-owned — a client cannot recompute it — so this is
 * the one place the "why was my plan stale" comparison becomes visible.
 */
const compareHash = (recorded: string | null, current?: string) => {
  if (!current) return pc.dim('unavailable');
  if (!recorded) return `${shortHash(current)} ${pc.dim('(no receipt)')}`;
  return current === recorded
    ? `${shortHash(current)} ${pc.dim('matches receipt')}`
    : `${shortHash(recorded)} → ${shortHash(current)} ${pc.yellow('moved')}`;
};

export function printGraph(graph: GoalGraphSnapshot, metrics?: GoalMetricState) {
  const { goal } = graph;
  console.log(
    `\n${pc.bold(goal.title)} ${pc.dim(goal.id)} [${goal.status}${
      goal.config?.pausedBy ? ` · paused by ${goal.config.pausedBy}` : ''
    }]`,
  );
  // Older servers do not send it; personal goals are private whatever the column says.
  if (goal.workspaceId && goal.visibility)
    console.log(`${pc.dim('Visibility:')} ${goal.visibility}`);
  if (goal.subjectType)
    console.log(`${pc.dim('Subject:')} ${`${goal.subjectType} ${goal.subjectId ?? ''}`.trim()}`);
  if (goal.requirement) console.log(`${pc.dim('Requirement:')} ${goal.requirement}`);
  const turn = goal.config?.managerState;
  const pending = graph.decisions.filter((decision) => decision.status === 'pending').length;
  console.log(
    `${pc.dim('Planning:')} ${
      turn
        ? `turn #${turn.turns} · started ${turn.startedAt}${turn.consumed ? ' · settled' : ''}`
        : 'no planning turn'
    }${pending > 0 ? pc.yellow(` · ${pending} decision(s) need you`) : ''}`,
  );
  if (metrics) printMetricState(metrics);
  const incoming = new Map<string, typeof graph.edges>();
  for (const edge of graph.edges) {
    const list = incoming.get(edge.targetNodeId) ?? [];
    list.push(edge);
    incoming.set(edge.targetNodeId, list);
  }
  const rows = graph.nodes.map((node) => {
    const relations = (incoming.get(node.id) ?? [])
      .map((edge) => `${inverseEdgeLabel[edge.kind] ?? edge.kind} ${edge.sourceNodeId.slice(0, 8)}`)
      .join(', ');
    return [
      `${nodeIcon[node.kind]} ${node.kind}`,
      node.status,
      truncate(node.title, 46),
      node.taskId ?? '-',
      relations || '-',
      node.id,
    ];
  });
  console.log();
  printTable(rows, ['TYPE', 'STATUS', 'TITLE', 'TASK', 'RELATIONS', 'NODE ID']);
}

export function printTick(result: GoalTickResult) {
  const icon =
    result.outcome === 'achieved'
      ? pc.green('✓')
      : result.outcome === 'waiting_human'
        ? pc.yellow('◆')
        : result.outcome === 'failed'
          ? pc.red('✗')
          : pc.blue('→');
  console.log(`${icon} ${pc.bold(result.outcome)} ${result.message}`);
  if (result.taskId) console.log(`  ${pc.dim(`task: ${result.taskId}`)}`);
  if (result.nodeId) console.log(`  ${pc.dim(`node: ${result.nodeId}`)}`);
}

export function printGoalState(
  graph: GoalGraphSnapshot,
  context: GoalPlanContext,
  events: GoalGraphEvent[],
) {
  const { goal } = graph;
  const field = (label: string, value: string) =>
    console.log(`  ${pc.dim(label.padEnd(11))} ${value}`);

  console.log(`\n${pc.bold(goal.title)} ${pc.dim(goal.id)}`);
  field(
    'Status',
    `${context.goal.status}${
      context.goal.pausedBy ? pc.yellow(` (paused by ${context.goal.pausedBy})`) : ''
    }`,
  );
  field(
    'Subject',
    goal.subjectType ? `${goal.subjectType} ${goal.subjectId ?? ''}`.trim() : 'standalone',
  );
  field('Agent', context.goal.agentId ?? '—');
  if (goal.requirement) field('Requirement', truncate(goal.requirement, 96));
  if (context.budget) {
    const cap =
      context.budget.maxTotalCost === null
        ? ''
        : `/${Number(context.budget.maxTotalCost).toFixed(2)}`;
    field(
      'Budget',
      `runs ${context.budget.runs}/${context.budget.maxRounds ?? '∞'} · $${context.budget.totalCost.toFixed(2)}${cap}${
        context.budget.deadline ? ` · deadline ${context.budget.deadline}` : ''
      }${context.budget.blocked ? pc.red(' · exhausted') : ''}`,
    );
  }

  if (context.turn) {
    const { turn } = context;
    console.log(
      `\n  ${pc.bold(`Planning turn #${turn.turns}`)} ${pc.dim(`started ${turn.startedAt}`)}`,
    );
    field('token', turn.token);
    field(
      'operation',
      `${turn.operationId ?? '—'}${turn.opStatus ? pc.dim(` (${turn.opStatus})`) : ''}`,
    );
    field(
      'receipt',
      `consumed ${turn.consumed} · failedTurns ${turn.failedTurns} · neverStarted ${turn.dispatchNeverStarted} · adopted ${turn.adopted}`,
    );
    field('snapshot', compareHash(context.snapshot.recorded, context.snapshot.current));
    field('review', compareHash(context.review.recorded, context.review.current));
    if (turn.problem)
      field('problem', `${turn.problemTaskId ?? '—'} · ${truncate(turn.problem, 60)}`);
    if (turn.submitted)
      field('submitted', `${turn.submitted.action} · ${truncate(turn.submitted.reason, 60)}`);
    if (turn.retryAfter) field('retryAfter', turn.retryAfter);
  } else {
    console.log(`\n  ${pc.dim('No planning turn recorded for this Goal.')}`);
  }

  const { admission } = context;
  // `duplicate` is `ok` (nothing is refused) but is NOT an invitation to plan:
  // the turn already holds a submitted plan, and `submit` returns that receipt
  // instead of applying a new one, so it must not read as "accepted".
  const alreadyRecorded = admission.code === 'duplicate';
  console.log(
    `\n  ${pc.bold('Admission')} ${
      alreadyRecorded
        ? pc.yellow('◆ a plan is already recorded for this turn — a new one will not replace it')
        : admission.ok
          ? pc.green('✓ a plan for the current turn would be accepted')
          : pc.red(`✗ refused — ${admission.code}`)
    }`,
  );
  if (!admission.ok) {
    const hint = admissionHint[admission.code];
    if (hint) console.log(`      ${pc.dim(hint)}`);
    if (admission.message) console.log(`      ${admission.message}`);
  }

  if (context.queue)
    field(
      'Queue',
      `${context.queue.unfinishedTasks} unfinished task(s) · ${context.queue.pendingDecisions} pending decision(s)`,
    );

  if (events.length > 0) {
    console.log(`\n  ${pc.bold('Recent events')} ${pc.dim(`(newest ${events.length})`)}`);
    for (const event of events)
      console.log(
        `    ${pc.dim(toIso(event.createdAt))}  ${event.entityType} ${event.eventType}${
          event.reason ? `  ${truncate(event.reason, 76)}` : ''
        }`,
      );
  }
}
