import type { MockCase } from '../types';
import { errorMidStream } from './builtins/errorMidStream';
import { longReasoning } from './builtins/longReasoning';
import { mixedTools } from './builtins/mixedTools';
import { todoWriteStress } from './builtins/todoWriteStress';

export const BUILTIN_CASES: MockCase[] = [
  todoWriteStress,
  longReasoning,
  mixedTools,
  errorMidStream,
];
