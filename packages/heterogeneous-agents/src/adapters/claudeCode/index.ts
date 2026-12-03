/**
 * Claude Code Adapter
 *
 * Converts Claude Code CLI `--output-format stream-json --verbose` (ndjson)
 * events into unified HeterogeneousAgentEvent[] that the executor feeds into
 * LobeHub's Gateway event handler.
 */

import type {
  AgentEventAdapter,
  ExternalSignalContext,
  HeterogeneousAgentEvent,
  HeterogeneousRateLimitInfo,
  StreamChunkData,
  ToolCallPayload,
  UsageData,
} from '../../types';
import { ClaudeCodeBackgroundTasks } from '../claudeCodeBackgroundTasks';
import { ClaudeCodeTaskSignals } from '../claudeCodeTaskSignals';
import {
  buildAbortedRuntimeEndData,
  classifyTerminalError,
  getApiRetryData,
  isAbortedResult,
  isEmptyTaskNotificationResult,
  toRateLimitInfo,
} from './errors';
import {
  CLAUDE_CODE_ADAPTER_PROFILE,
  type ClaudeCodeAdapterOptions,
  type ClaudeCompatibleAdapterProfile,
  DEFAULT_ADAPTER_OPTIONS,
  stripModelBetaMarker,
} from './profile';
import {
  clearStreamedBuffers,
  getTrailingCompletion,
  handleStreamEvent as handleStreamEventImpl,
  type RawTokenUsage,
  toUsageData,
} from './streamEvents';
import { handleSubagentAssistant } from './subagent';
import { ClaudeCodeTodoTracker } from './taskTodos';
import { buildToolEndData, emitToolChunk, parseAssistantBlocks } from './tools';
import { handleUserEvent } from './userEvent';

export type { ClaudeCodeAdapterOptions, ClaudeCompatibleAdapterProfile } from './profile';

export class ClaudeCompatibleStreamAdapter implements AgentEventAdapter {
  private readonly options: Required<ClaudeCodeAdapterOptions>;
  private readonly profile: ClaudeCompatibleAdapterProfile;
  sessionId?: string;
  private pendingRateLimitInfo?: HeterogeneousRateLimitInfo;
  private sessionCostBaseline?: number;

  /** Pending tool_use ids awaiting their tool_result */
  private pendingToolCalls = new Set<string>();
  private started = false;
  private stepIndex = 0;
  private sawStreamEvent = false;
  private currentMessageId: string | undefined;
  private currentTurnHadToolUse = false;
  private currentStreamEventMessageId: string | undefined;
  private currentStreamEventModel: string | undefined;
  private lastApiErrorText?: string;
  /** Cumulative text streamed via partial-message deltas, keyed by message.id. */
  private streamedTextByMessageId = new Map<string, string>();
  /** Cumulative thinking streamed via partial-message deltas, keyed by message.id. */
  private streamedThinkingByMessageId = new Map<string, string>();
  private toolCallsByMessageId = new Map<string, ToolCallPayload[]>();
  private readonly todoTracker = new ClaudeCodeTodoTracker();
  private mainToolInputsById = new Map<string, Record<string, any>>();
  private toolPayloadById = new Map<string, ToolCallPayload>();
  private announcedSpawns = new Set<string>();
  private mainToolNamesById = new Map<string, string>();
  private readonly taskSignals: ClaudeCodeTaskSignals;
  private readonly backgroundTasks: ClaudeCodeBackgroundTasks;
  private hasUnhandledUserInput = false;
  private pendingExternalSignal: ExternalSignalContext | undefined;

  /**
   * Map a raw per-turn usage object into normalized `UsageData`. Subclasses override to
   * surface provider-specific consumption signals (for example Qoder credits).
   */
  protected extractUsage(raw: RawTokenUsage | null | undefined): UsageData | undefined {
    return toUsageData(raw);
  }

  /**
   * Map the terminal `result` event into its session-total `UsageData`.
   */
  protected extractResultUsage(raw: any): UsageData | undefined {
    return toUsageData(raw?.usage);
  }

  constructor(
    options: ClaudeCodeAdapterOptions = {},
    profile: ClaudeCompatibleAdapterProfile = CLAUDE_CODE_ADAPTER_PROFILE,
  ) {
    this.options = { ...DEFAULT_ADAPTER_OPTIONS, ...options };
    this.profile = profile;
    this.taskSignals = new ClaudeCodeTaskSignals(this.options.signalBackgroundTaskCompletion);
    // Claude Code only: other Claude-compatible CLIs take no stop_task control request.
    this.backgroundTasks = new ClaudeCodeBackgroundTasks(
      profile.agentType === 'claude-code',
      (data) => this.makeEvent('background_task', data),
    );
  }

  adapt(raw: any): HeterogeneousAgentEvent[] {
    if (!raw || typeof raw !== 'object') return [];

    switch (raw.type) {
      case 'rate_limit_event': {
        if (!this.profile.enableClaudeErrorClassifiers) return [];
        this.pendingRateLimitInfo = toRateLimitInfo(raw.rate_limit_info);
        return [];
      }
      case 'system': {
        return this.handleSystem(raw);
      }
      case 'assistant': {
        return this.handleAssistant(raw);
      }
      case 'user': {
        return handleUserEvent(
          {
            backgroundTasks: this.backgroundTasks,
            enableClaudeTaskState: this.profile.enableClaudeTaskState,
            makeEvent: (type, data) => this.makeEvent(type, data),
            markUnhandledUserInput: () => {
              this.hasUnhandledUserInput = true;
            },
            pendingToolCalls: this.pendingToolCalls,
            taskSignals: this.taskSignals,
            todoTracker: this.todoTracker,
            toolPayloadById: this.toolPayloadById,
          },
          raw,
        );
      }
      case 'stream_event': {
        return handleStreamEventImpl(
          {
            extractUsage: (usageRaw) => this.extractUsage(usageRaw),
            getCurrentStreamEventMessageId: () => this.currentStreamEventMessageId,
            getCurrentStreamEventModel: () => this.currentStreamEventModel,
            makeChunkEvent: (data) => this.makeChunkEvent(data),
            makeEvent: (type, data) => this.makeEvent(type, data),
            markSawStreamEvent: () => {
              this.sawStreamEvent = true;
            },
            openMainMessage: (msgId, model) => this.openMainMessage(msgId, model),
            profileAgentType: this.profile.agentType,
            setCurrentStreamEventMessageId: (msgId) => {
              this.currentStreamEventMessageId = msgId;
            },
            setCurrentStreamEventModel: (model) => {
              this.currentStreamEventModel = model;
            },
            streamedTextByMessageId: this.streamedTextByMessageId,
            streamedThinkingByMessageId: this.streamedThinkingByMessageId,
          },
          raw,
        );
      }
      case 'result': {
        return this.handleResult(raw);
      }
      case 'session_configured': {
        if (typeof raw.initialSessionCostUsd === 'number') {
          this.sessionCostBaseline = raw.initialSessionCostUsd;
        }
        return [];
      }
      default: {
        return [];
      }
    }
  }

  flush(): HeterogeneousAgentEvent[] {
    const events = [...this.pendingToolCalls].map((id) =>
      this.makeEvent('tool_end', buildToolEndData(this.toolPayloadById, id, false)),
    );
    this.pendingToolCalls.clear();
    return [...events, ...this.backgroundTasks.flush()];
  }

  private handleSystem(raw: any): HeterogeneousAgentEvent[] {
    if (raw.subtype === 'api_retry') {
      return [this.makeEvent('stream_retry', getApiRetryData(raw, this.profile.agentType))];
    }

    if (ClaudeCodeBackgroundTasks.isTaskEvent(raw)) {
      return this.backgroundTasks.onSystem(raw, {
        mainToolInput: (id) => this.mainToolInputsById.get(id),
        mainToolName: (id) => this.mainToolNamesById.get(id),
        taskSignals: this.taskSignals,
      });
    }

    if (raw.subtype !== 'init') return [];
    this.sessionId = raw.session_id;
    if (this.profile.ignoreDuplicateInit && this.started) return [];
    this.started = true;
    return [
      this.makeEvent('stream_start', {
        model: stripModelBetaMarker(raw.model),
        provider: this.profile.agentType,
        sessionId: this.sessionId,
      }),
    ];
  }

  private handleAssistant(raw: any): HeterogeneousAgentEvent[] {
    if (raw.error === 'rate_limit') return [];

    const content = raw.message?.content;
    if (!Array.isArray(content)) return [];

    const parentToolUseId: string | undefined = raw.parent_tool_use_id;
    if (parentToolUseId) {
      return handleSubagentAssistant(
        {
          announcedSpawns: this.announcedSpawns,
          extractUsage: (usageRaw) => this.extractUsage(usageRaw),
          mainToolInputsById: this.mainToolInputsById,
          makeChunkEvent: (data) => this.makeChunkEvent(data),
          makeEvent: (type, data) => this.makeEvent(type, data),
          onApiErrorText: (trimmed) => {
            this.lastApiErrorText = trimmed;
          },
          pendingToolCalls: this.pendingToolCalls,
          profile: this.profile,
          todoTracker: this.todoTracker,
          toolCallsByMessageId: this.toolCallsByMessageId,
          toolPayloadById: this.toolPayloadById,
        },
        raw,
        parentToolUseId,
      );
    }

    const events: HeterogeneousAgentEvent[] = [];
    const rawMessageId: string | undefined = raw.message?.id;
    const messageId = this.resolveMainTurnMessageId(rawMessageId);

    const hasTextBlock = content.some((b: any) => b?.type === 'text' && b.text);
    const hasToolUseBlock = content.some((b: any) => b?.type === 'tool_use');
    const isPostToolTextReusingId =
      this.profile.assistantMessageIdsDefineTurns &&
      hasTextBlock &&
      !hasToolUseBlock &&
      messageId !== undefined &&
      messageId === this.currentMessageId &&
      this.currentTurnHadToolUse;

    events.push(...this.openMainMessage(messageId, raw.message?.model, isPostToolTextReusingId));

    if (raw.message?.model) this.currentStreamEventModel = raw.message.model;

    const { textParts, reasoningParts, newToolCalls } = parseAssistantBlocks(content, {
      enableClaudeTaskState: this.profile.enableClaudeTaskState,
      isSubagent: false,
      mainToolInputsById: this.mainToolInputsById,
      mainToolNamesById: this.mainToolNamesById,
      onApiErrorText: (trimmed) => {
        this.lastApiErrorText = trimmed;
      },
      pendingToolCalls: this.pendingToolCalls,
      profileAgentType: this.profile.agentType,
      todoTracker: this.todoTracker,
      toolPayloadById: this.toolPayloadById,
    });

    if (newToolCalls.length > 0) {
      this.pendingExternalSignal = undefined;
      this.currentTurnHadToolUse = true;
    }

    const textCompletion = getTrailingCompletion(
      messageId,
      textParts.join(''),
      this.streamedTextByMessageId,
    );
    const thinkingCompletion = getTrailingCompletion(
      messageId,
      reasoningParts.join(''),
      this.streamedThinkingByMessageId,
    );

    if (thinkingCompletion) {
      events.push(this.makeChunkEvent({ chunkType: 'reasoning', reasoning: thinkingCompletion }));
    }
    if (textCompletion) {
      events.push(this.makeChunkEvent({ chunkType: 'text', content: textCompletion }));
    }
    if (messageId) {
      clearStreamedBuffers(
        messageId,
        {
          text: textParts.length > 0,
          thinking: reasoningParts.length > 0,
        },
        this.streamedTextByMessageId,
        this.streamedThinkingByMessageId,
      );
    }
    events.push(
      ...emitToolChunk({
        makeChunkEvent: (data) => this.makeChunkEvent(data),
        makeEvent: (type, data) => this.makeEvent(type, data),
        messageId,
        newToolCalls,
        toolCallsByMessageId: this.toolCallsByMessageId,
      }),
    );

    if (!this.sawStreamEvent) {
      const usage = this.extractUsage(raw.message?.usage);
      if (usage) {
        events.push(
          this.makeEvent('step_complete', {
            model: raw.message?.model,
            phase: 'turn_metadata',
            provider: this.profile.agentType,
            usage,
          }),
        );
      }
    }

    return events;
  }

  private resolveMainTurnMessageId(rawMessageId: string | undefined): string | undefined {
    if (this.profile.assistantMessageIdsDefineTurns) return rawMessageId;

    if (this.sawStreamEvent && this.currentMessageId) return this.currentMessageId;
    if (this.currentMessageId === undefined || this.hasUnhandledUserInput) return rawMessageId;
    return this.currentMessageId;
  }

  private toRunCost(sessionTotal: unknown): number | undefined {
    if (typeof sessionTotal !== 'number') return undefined;
    const baseline = this.sessionCostBaseline;
    return baseline !== undefined && baseline <= sessionTotal
      ? sessionTotal - baseline
      : sessionTotal;
  }

  private handleResult(raw: any): HeterogeneousAgentEvent[] {
    if (isEmptyTaskNotificationResult(raw)) return [];

    const events: HeterogeneousAgentEvent[] = [];
    const usage = this.extractResultUsage(raw);
    if (usage) {
      events.push(
        this.makeEvent('step_complete', {
          costUsd: this.toRunCost(raw.total_cost_usd),
          phase: 'result_usage',
          usage,
        }),
      );
    }

    const aborted = isAbortedResult(raw);
    const finalEvent: HeterogeneousAgentEvent | undefined =
      raw.is_error && !aborted
        ? this.makeEvent(
            'error',
            classifyTerminalError(
              raw,
              this.profile,
              this.pendingRateLimitInfo,
              this.lastApiErrorText,
            ),
          )
        : this.options.runtimeEndStrategy === 'on-result'
          ? this.makeEvent('agent_runtime_end', aborted ? buildAbortedRuntimeEndData(raw) : {})
          : undefined;

    this.pendingRateLimitInfo = undefined;
    this.lastApiErrorText = undefined;
    this.streamedTextByMessageId.clear();
    this.streamedThinkingByMessageId.clear();
    this.taskSignals.clearPendingCompletion();
    this.hasUnhandledUserInput = false;

    const shouldEmitVisibleOutputEnd =
      this.options.runtimeEndStrategy === 'on-result' || !this.taskSignals.hasActiveTasks;

    return [
      ...events,
      this.makeEvent('stream_end', {}),
      ...(shouldEmitVisibleOutputEnd ? [this.makeEvent('visible_output_end', {})] : []),
      ...(finalEvent ? [finalEvent] : []),
    ];
  }

  private openMainMessage(
    messageId: string | undefined,
    model: string | undefined,
    forcePostToolBoundary = false,
  ): HeterogeneousAgentEvent[] {
    if (!messageId) return [];

    if (!this.started) {
      this.started = true;
      this.currentMessageId = messageId;
      this.currentTurnHadToolUse = false;
      return [
        this.makeEvent('stream_start', {
          model,
          provider: this.profile.agentType,
          sessionId: this.sessionId,
        }),
      ];
    }

    if (messageId === this.currentMessageId) {
      if (!forcePostToolBoundary) return [];
      this.stepIndex++;
      this.currentTurnHadToolUse = false;
      this.hasUnhandledUserInput = false;
      this.pendingExternalSignal = this.taskSignals.openTurn(true);
      return [
        this.makeEvent('stream_end', {}),
        this.makeEvent('stream_start', {
          messageId: `${messageId}:s${this.stepIndex}`,
          model,
          newStep: true,
          provider: this.profile.agentType,
          sessionId: this.sessionId,
        }),
      ];
    }

    if (this.currentMessageId === undefined) {
      this.currentMessageId = messageId;
      this.currentTurnHadToolUse = false;
      return [
        this.makeEvent('stream_start', {
          messageId,
          model,
          provider: this.profile.agentType,
          sessionId: this.sessionId,
        }),
      ];
    }

    this.currentMessageId = messageId;
    this.currentTurnHadToolUse = false;
    this.stepIndex++;
    this.pendingExternalSignal = this.taskSignals.openTurn(this.hasUnhandledUserInput);
    this.hasUnhandledUserInput = false;

    return [
      this.makeEvent('stream_end', {}),
      this.makeEvent('stream_start', {
        externalSignal: this.pendingExternalSignal,
        messageId,
        model,
        newStep: true,
        provider: this.profile.agentType,
        sessionId: this.sessionId,
      }),
    ];
  }

  private makeEvent(type: HeterogeneousAgentEvent['type'], data: any): HeterogeneousAgentEvent {
    return { data, stepIndex: this.stepIndex, timestamp: Date.now(), type };
  }

  private makeChunkEvent(data: StreamChunkData): HeterogeneousAgentEvent {
    return { data, stepIndex: this.stepIndex, timestamp: Date.now(), type: 'stream_chunk' };
  }
}

export class ClaudeCodeAdapter extends ClaudeCompatibleStreamAdapter {}
