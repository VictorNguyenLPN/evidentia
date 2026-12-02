const CC_TODO_WRITE_TOOL_NAME = 'TodoWrite';
const CC_TASK_CREATE_TOOL_NAME = 'TaskCreate';
const CC_TASK_UPDATE_TOOL_NAME = 'TaskUpdate';
const CC_TASK_LIST_TOOL_NAME = 'TaskList';

const TASK_CREATE_RESULT_PATTERN = /^Task #(\d+) created successfully/;
const TASK_UPDATE_RESULT_PATTERN = /^Updated task #\d+/;
const TASK_LIST_LINE_PATTERN = /^#(\d+) \[(pending|in_progress|completed)\] (.+)$/;

type ClaudeCodeTodoStatus = 'pending' | 'in_progress' | 'completed';

interface ClaudeCodeTodoItem {
  activeForm: string;
  content: string;
  status: ClaudeCodeTodoStatus;
}

interface TodoWriteArgs {
  todos: ClaudeCodeTodoItem[];
}

type SynthesizedTodoStatus = 'todo' | 'processing' | 'completed';

interface CachedTaskCreateInput {
  activeForm?: string;
  description?: string;
  subject: string;
}

interface CachedTaskUpdateInput {
  activeForm?: string;
  description?: string;
  status?: ClaudeCodeTodoStatus | 'deleted';
  subject?: string;
  taskId: string;
}

interface ClaudeCodeTaskEntry {
  activeForm?: string;
  description?: string;
  status: ClaudeCodeTodoStatus;
  subject: string;
}

export interface SynthesizedTodoPluginState {
  todos: {
    items: Array<{ id?: string; status: SynthesizedTodoStatus; text: string }>;
    updatedAt: string;
  };
}

const toSynthesizedStatus = (status: ClaudeCodeTodoStatus): SynthesizedTodoStatus =>
  status === 'in_progress' ? 'processing' : status === 'pending' ? 'todo' : 'completed';

const synthesizeTodoWritePluginState = (args: TodoWriteArgs): SynthesizedTodoPluginState => {
  const items = (args.todos || []).map((todo: ClaudeCodeTodoItem) => {
    const text = todo.status === 'in_progress' ? todo.activeForm || todo.content : todo.content;
    return { status: toSynthesizedStatus(todo.status), text } as const;
  });
  return { todos: { items, updatedAt: new Date().toISOString() } };
};

const synthesizeTaskPluginState = (
  tasks: Map<string, ClaudeCodeTaskEntry>,
): SynthesizedTodoPluginState => {
  const items = [...tasks.entries()]
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([id, entry]) => {
      const text =
        entry.status === 'in_progress' ? entry.activeForm || entry.subject : entry.subject;
      return { id, status: toSynthesizedStatus(entry.status), text } as const;
    });
  return { todos: { items, updatedAt: new Date().toISOString() } };
};

/**
 * Accumulates declarative `TodoWrite` and imperative `TaskCreate`/`TaskUpdate`/`TaskList`
 * states per Claude Code session and synthesizes unified `pluginState.todos` snapshots.
 */
export class ClaudeCodeTodoTracker {
  private readonly todoWriteInputs = new Map<string, TodoWriteArgs>();
  private readonly taskCreateInputs = new Map<string, CachedTaskCreateInput>();
  private readonly taskUpdateInputs = new Map<string, CachedTaskUpdateInput>();
  private readonly pendingTaskListCalls = new Set<string>();
  private readonly claudeCodeTasks = new Map<string, ClaudeCodeTaskEntry>();

  cacheToolUse(toolName: string, toolCallId: string, input: unknown, isSubagent: boolean): void {
    if (toolName === CC_TODO_WRITE_TOOL_NAME && input) {
      this.todoWriteInputs.set(toolCallId, input as TodoWriteArgs);
      return;
    }

    if (isSubagent) return;

    if (toolName === CC_TASK_CREATE_TOOL_NAME && input) {
      this.taskCreateInputs.set(toolCallId, input as CachedTaskCreateInput);
    } else if (toolName === CC_TASK_UPDATE_TOOL_NAME && input) {
      this.taskUpdateInputs.set(toolCallId, input as CachedTaskUpdateInput);
    } else if (toolName === CC_TASK_LIST_TOOL_NAME) {
      this.pendingTaskListCalls.add(toolCallId);
    }
  }

  drainTodoWritePluginState(
    toolCallId: string,
    isError: boolean,
  ): SynthesizedTodoPluginState | undefined {
    const cachedTodoArgs = this.todoWriteInputs.get(toolCallId);
    if (cachedTodoArgs) this.todoWriteInputs.delete(toolCallId);
    if (!cachedTodoArgs || isError) return undefined;
    return synthesizeTodoWritePluginState(cachedTodoArgs);
  }

  applyTaskToolResult(
    toolCallId: string,
    isError: boolean,
    resultContent: string,
  ): SynthesizedTodoPluginState | undefined {
    const cachedCreate = this.taskCreateInputs.get(toolCallId);
    if (cachedCreate) this.taskCreateInputs.delete(toolCallId);
    const cachedUpdate = this.taskUpdateInputs.get(toolCallId);
    if (cachedUpdate) this.taskUpdateInputs.delete(toolCallId);
    const wasTaskList = this.pendingTaskListCalls.has(toolCallId);
    if (wasTaskList) this.pendingTaskListCalls.delete(toolCallId);

    if (!cachedCreate && !cachedUpdate && !wasTaskList) return undefined;
    if (isError) return undefined;

    if (cachedCreate) {
      const match = TASK_CREATE_RESULT_PATTERN.exec(resultContent);
      if (match) {
        const taskId = match[1];
        this.claudeCodeTasks.set(taskId, {
          activeForm: cachedCreate.activeForm,
          description: cachedCreate.description,
          status: 'pending',
          subject: cachedCreate.subject,
        });
      }
    } else if (cachedUpdate) {
      if (!TASK_UPDATE_RESULT_PATTERN.test(resultContent)) return undefined;
      if (cachedUpdate.status === 'deleted') {
        this.claudeCodeTasks.delete(cachedUpdate.taskId);
      } else {
        const existing = this.claudeCodeTasks.get(cachedUpdate.taskId);
        const next: ClaudeCodeTaskEntry = existing ?? {
          status: 'pending',
          subject: cachedUpdate.subject ?? `Task #${cachedUpdate.taskId}`,
        };
        if (cachedUpdate.status) next.status = cachedUpdate.status;
        if (cachedUpdate.subject !== undefined) next.subject = cachedUpdate.subject;
        if (cachedUpdate.description !== undefined) next.description = cachedUpdate.description;
        if (cachedUpdate.activeForm !== undefined) next.activeForm = cachedUpdate.activeForm;
        this.claudeCodeTasks.set(cachedUpdate.taskId, next);
      }
    } else if (wasTaskList) {
      for (const rawLine of resultContent.split('\n')) {
        const line = rawLine.trim();
        if (!line) continue;
        const m = TASK_LIST_LINE_PATTERN.exec(line);
        if (!m) continue;
        const [, taskId, status, subject] = m;
        const existing = this.claudeCodeTasks.get(taskId);
        if (existing) {
          existing.status = status as ClaudeCodeTodoStatus;
          existing.subject = subject;
        } else {
          this.claudeCodeTasks.set(taskId, {
            status: status as ClaudeCodeTodoStatus,
            subject,
          });
        }
      }
    }

    return synthesizeTaskPluginState(this.claudeCodeTasks);
  }
}
