#!/usr/bin/env bun

import { Command } from 'commander';

import { registerCtxLintCommand } from './ctxLint';
import { registerCtxMapCommand } from './ctxMap';
import { registerInspectCommand } from './inspect';
import { registerListCommand } from './list';
import { registerPartialCommand } from './partial';
import { registerReplayCommand } from './replay';
import { registerToolQualityCommand } from './toolQuality';

const program = new Command();

program.name('agent-tracing').description('Local agent execution snapshot viewer').version('1.0.0');

registerInspectCommand(program);
registerListCommand(program);
registerPartialCommand(program);
registerReplayCommand(program);
registerToolQualityCommand(program);
registerCtxLintCommand(program);
registerCtxMapCommand(program);

program.parse();
