import type { Command } from 'commander';

import { execHetero } from './exec';
import {
  collectAgentArg,
  collectImage,
  SUPPORTED_AGENT_COMMANDS,
  SUPPORTED_AGENT_TITLES,
  SUPPORTED_AGENT_TYPES,
} from './utils';

export { buildAgentProcessEnv, SUPPORTED_AGENT_TYPES } from './utils';

export function registerHeteroCommand(program: Command) {
  const hetero = program
    .command('hetero')
    .description(
      `Run heterogeneous agent CLIs (${SUPPORTED_AGENT_TITLES}) and stream their output`,
    );

  hetero
    .command('exec')
    .description(
      'Spawn a heterogeneous agent CLI and stream its events as JSONL on stdout. Standalone mode (no server ingest).',
    )
    .requiredOption('-t, --type <type>', `Agent type: ${[...SUPPORTED_AGENT_TYPES].join(' | ')}`)
    .option('-p, --prompt [text]', 'Prompt text. Pass `-` (or omit the value) to read from stdin.')
    .option(
      '-i, --image <path|url>',
      'Attach an image (repeatable). Accepts a local path, http(s) URL, or data: URL.',
      collectImage,
    )
    .option(
      '--input-json <path>',
      'Read full multimodal prompt as JSON content blocks from a file. Use `-` for stdin.',
    )
    .option('--codex-app-server', 'Run Codex through its native app-server protocol')
    .option('-r, --resume <sessionId>', 'Resume an existing agent session by its native id')
    .option('-d, --cwd <path>', 'Working directory for the spawned agent (default: process.cwd())')
    .option('--mode <mode>', 'Forward a resolved Amp agent mode selection to the agent CLI')
    .option('--model <model>', 'Forward a resolved model selection to the agent CLI')
    .option('--effort <level>', 'Forward a resolved reasoning effort selection to the agent CLI')
    .option(
      '--speed <mode>',
      'Forward a resolved speed selection to the agent CLI (codex only; `normal`, `fast`, or `ultrafast` selects the service tier)',
    )
    .option(
      '--agent-arg <arg>',
      'Forward one native agent CLI argument after wrapper parsing (repeatable)',
      collectAgentArg,
    )
    .option(
      '-c, --command <bin>',
      `Override the agent runtime binary (CLI defaults: ${SUPPORTED_AGENT_COMMANDS}; DeepSeek Harness defaults to 'dsh --profile acp')`,
    )
    .option(
      '--operation-id <id>',
      'Operation id stamped onto every emitted event. Required in server-ingest mode (--topic). Generated as a UUID if omitted (standalone).',
    )
    .option(
      '--topic <topicId>',
      'Server topic id. Enables server-ingest mode: events are batch-POSTed to aiAgent.heteroIngest. Requires --operation-id.',
    )
    .option(
      '--render <mode>',
      'Output mode: jsonl (emit events as JSONL on stdout) | none (suppress stdout). Defaults to jsonl in standalone, none in server-ingest mode.',
    )
    .option(
      '--raw-dump <dir>',
      'Persist the agent process RAW stdout/stderr (pre-adapter stream-json) under <dir>/<timestamp>-<operationId>/ for debugging. Each spawn attempt writes its own .stdout.jsonl / .stderr.log. Best-effort; never affects the run.',
    )
    .action(execHetero);
}
