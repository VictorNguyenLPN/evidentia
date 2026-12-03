import { type ConversationContext } from '@lobechat/types';

import { type ResolveAgentInterventionBySourceResult } from '@/services/aiAgent';
import { type OptimisticUpdateContext } from '@/store/chat/slices/message/actions/optimisticUpdate';
import { dbMessageSelectors } from '@/store/chat/slices/message/selectors';
import { type ChatStore } from '@/store/chat/store';

import { submitRemoteHeteroIntervention } from '../remoteHeteroIntervention';
import {
  canonicalizeResolutionPayload,
  type ChatStoreGetter,
  discardAlreadyResolvedSource,
  discardSettledHeteroQuestion,
  type InterventionProjection,
  resolveEffectiveContext,
  resolveHeteroInterventionExecutionOperation,
  toHeterogeneousSourceAction,
  type TryResolveAgentInterventionBySourceFn,
} from './utils';

export interface HeteroInterventionDeps {
  get: ChatStoreGetter;
  heteroResolutionRequestIds: Map<string, string>;
  interventions: InterventionProjection;
  setInterventionAnswers: ChatStore['setInterventionAnswers'];
  tryResolveAgentInterventionBySource: TryResolveAgentInterventionBySourceFn;
}

/**
 * Resolve a heterogeneous-runtime intervention (CC AskUserQuestion, …).
 *
 * Why this action exists separately from `submitToolInteraction`:
 * - The CC subprocess is already running and blocked on an MCP call —
 *   we need to feed the answer back through the IPC bridge, not spawn
 *   a fresh `executeClientAgent` turn.
 * - Once the answer ships, CC's existing stream emits `tool_result` and
 *   keeps going on its own; no synthetic user message, no new op.
 *
 * The framework's intervention surface still drives the UI: we just
 * keep submissions `pending + resolving` until the producer echoes its ACK, so the
 * form stays visible and disabled across remounts without claiming success.
 *
 * `actionType`:
 *   - `'submit'` → ship `payload` as the answer
 *   - `'skip' | 'cancel'` → ship `cancelled: true` so the
 *     bridge resolves with `cancelReason` and CC sees an isError result
 *     (it'll fall back to plain-text questioning)
 */
export const submitHeteroInterventionAction = async (
  deps: HeteroInterventionDeps,
  toolMessageId: string,
  actionType: 'submit' | 'skip' | 'cancel',
  payload?: Record<string, unknown>,
  context?: ConversationContext,
): Promise<void> => {
  const {
    get,
    heteroResolutionRequestIds,
    interventions,
    setInterventionAnswers,
    tryResolveAgentInterventionBySource,
  } = deps;

  const toolMessage = dbMessageSelectors.getDbMessageById(toolMessageId)(get());
  if (!toolMessage) throw new Error('Question message is unavailable');
  if (discardSettledHeteroQuestion(get, toolMessageId)) return;

  const toolCallId = toolMessage.tool_call_id;
  if (!toolCallId) {
    throw new Error('Question has no tool call identity');
  }

  const effectiveContext = resolveEffectiveContext(get, context);
  const originalIntervention = toolMessage.pluginIntervention;
  const interventionState = (
    toolMessage.pluginState as
      { heterogeneousIntervention?: { interactionKind?: unknown } } | undefined
  )?.heterogeneousIntervention;
  const sourceAction = toHeterogeneousSourceAction(
    actionType,
    interventionState?.interactionKind,
    payload ?? {},
  );

  // A persisted v2 card carries everything the server needs to locate and
  // authorize the intervention. Resolve it before consulting ephemeral
  // operation memory so refresh/cold-start submissions still reach the
  // durable first-winner claim. The message/runtime ids are locators only;
  // the source endpoint remains responsible for ACL and token authority.
  if (originalIntervention?.batchId && originalIntervention.operationId && sourceAction) {
    let sourceResolution: ResolveAgentInterventionBySourceResult;
    try {
      sourceResolution = await tryResolveAgentInterventionBySource({
        action: sourceAction,
        context: effectiveContext,
        toolMessageIds: [toolMessageId],
      });
    } catch (error) {
      if (discardSettledHeteroQuestion(get, toolMessageId)) return;
      if (await get().checkQuestionSubmission(toolMessageId, effectiveContext)) {
        discardSettledHeteroQuestion(get, toolMessageId);
        return;
      }
      throw error;
    }
    if (discardSettledHeteroQuestion(get, toolMessageId)) return;
    if (discardAlreadyResolvedSource(get, sourceResolution)) return;

    if (sourceResolution.handled) {
      const sourceOptimisticContext: OptimisticUpdateContext = { context: effectiveContext };
      interventions.dispatch(
        toolMessageId,
        { resolving: true, skipped: actionType === 'skip', status: 'pending' },
        sourceOptimisticContext,
      );
      if (actionType === 'submit') {
        await setInterventionAnswers(toolMessageId, payload ?? {}, sourceOptimisticContext);
      }
      return;
    }
  }

  // Walk up to the assistant that owns this tool. `messageOperationMap` is a
  // most-granular pointer, so it may reference a transient child op
  // (`reasoning`, `toolCalling`, ...), not the runtime owning the AskUser bridge.
  // Prefer live IPC provenance; on OSS reload, the persisted op locates the
  // remote callback. The server still authorizes the operation independently.
  const { messageOperationMap } = get();
  const candidateOperationId =
    (toolMessage.parentId && messageOperationMap?.[toolMessage.parentId]) ??
    messageOperationMap?.[toolMessageId] ??
    originalIntervention?.operationId;

  if (!candidateOperationId) {
    if (await get().checkQuestionSubmission(toolMessageId, effectiveContext)) {
      discardSettledHeteroQuestion(get, toolMessageId);
      return;
    }
    throw new Error('Question runtime is unavailable');
  }

  // Resolve the runtime execution op before choosing IPC vs remote transport.
  // For local CC this is `execHeterogeneousAgent`; for gateway/device runs
  // this is `execServerAgentRuntime`.
  const { operation, operationId } = resolveHeteroInterventionExecutionOperation(
    get,
    candidateOperationId,
  );

  // A cold/GC'd run still uses the card's captured context, never the active tab.
  const operationAlive = !!operation;
  if (!operationAlive) {
    console.warn(
      '[submitHeteroIntervention] operation already gone, using card context:',
      operationId,
    );
  }
  const optimisticContext: OptimisticUpdateContext = operationAlive
    ? { operationId }
    : { context: effectiveContext };
  const isLocalDesktopHetero = operation?.type === 'execHeterogeneousAgent';

  // Both transports wait for the producer's result event. Local IPC delivery
  // does not prove that an already-ended bridge consumed the answer.
  interventions.dispatch(
    toolMessageId,
    { resolving: true, skipped: actionType === 'skip', status: 'pending' },
    optimisticContext,
  );
  if (actionType === 'submit') {
    // A share visitor cannot write the creator's rows; the tool result persists it.
    await setInterventionAnswers(toolMessageId, payload ?? {}, optimisticContext, {
      persist: !effectiveContext.agentShareId,
    });
  }
  if (discardSettledHeteroQuestion(get, toolMessageId)) return;

  // Forward the answer to the producer over the transport THIS op actually
  // ran on — read from the op itself, not re-derived from the current agent
  // config (which drifts if the user changed the execution target after
  // dispatch, or answers while a different agent is active).
  //
  // A local desktop CC run is an `execHeterogeneousAgent` op whose producer
  // lives in the Electron main → resolve the bridge over IPC. Anything else —
  // a gateway-dispatched remote sandbox/device run (`execServerAgentRuntime`),
  // or an op already GC'd after its waiting-for-human signal — is remote:
  // publish the answer via tRPC → Redis stream → the exec's long-poll →
  // `bridge.resolve()`. Local hetero ops stay `running` while CC is blocked on
  // the question, so they are never GC'd out from under this check; that makes
  // "not an alive execHeterogeneousAgent op" a safe signal for "remote".
  // Both paths are idempotent on an unknown / already-settled toolCallId.
  try {
    if (isLocalDesktopHetero) {
      // Dynamic import keeps `@/services/electron/*` out of non-Electron bundles.
      const { heterogeneousAgentService } = await import('@/services/electron/heterogeneousAgent');
      await heterogeneousAgentService.submitIntervention(
        actionType === 'submit'
          ? { operationId, result: payload ?? {}, toolCallId }
          : { cancelReason: 'user_cancelled', cancelled: true, operationId, toolCallId },
      );
    } else {
      // The producer long-polls the server operation's stream. A gateway run's
      // local op id is client-only, so an answer published under it never
      // reaches the producer.
      const remoteOperationId = operation?.metadata?.serverOperationId ?? operationId;
      const resolutionIntent = JSON.stringify(
        canonicalizeResolutionPayload({ actionType, payload: payload ?? {} }),
      );
      const resolutionKey = `${remoteOperationId}:${toolCallId}:${resolutionIntent}`;
      const resolutionRequestId =
        heteroResolutionRequestIds.get(resolutionKey) ?? globalThis.crypto.randomUUID();
      heteroResolutionRequestIds.set(resolutionKey, resolutionRequestId);
      await submitRemoteHeteroIntervention(effectiveContext, {
        actionType,
        operationId: remoteOperationId,
        payload,
        resolutionRequestId,
        toolCallId,
      });
    }
  } catch (err) {
    if (discardSettledHeteroQuestion(get, toolMessageId)) return;
    console.error('[submitHeteroIntervention] submitIntervention failed:', err);
    // Only the client-owned in-flight hint needs undoing. Writing pending
    // back to the server could overwrite a producer result racing this error.
    interventions.dispatch(
      toolMessageId,
      { resolving: false, skipped: originalIntervention?.skipped ?? false, status: 'pending' },
      optimisticContext,
    );
    if (await get().checkQuestionSubmission(toolMessageId, effectiveContext)) {
      discardSettledHeteroQuestion(get, toolMessageId);
      return;
    }
    throw err;
  }

  // Sidebar topic row was swapped to the `waitingForHuman` hand icon when
  // the intervention was raised; once the user submits/skips/cancels the
  // CC stream resumes so flip it back to `running`. The natural completion
  // (`runtime_end` → `writeTopicStatus('active')`) takes over from there.
  if (isLocalDesktopHetero && effectiveContext.topicId) {
    void get().updateTopicStatus?.({
      agentId: effectiveContext.agentId,
      groupId: effectiveContext.groupId,
      status: 'running',
      topicId: effectiveContext.topicId,
    });
  }
};

/**
 * In-memory draft store for an intervention form. Backs the renderer's
 * "remember what I'd partially answered" behaviour without paying for a
 * DB round-trip on every keystroke — drafts only matter while the
 * intervention is pending (10 min cap), and the canonical pluginState
 * mirror is enough to survive HMR / panel re-mounts.
 *
 * `askUserDraft` is irrelevant after submit (the form unmounts), so we
 * don't bother clearing it — it stays buried under `askUserAnswers` in
 * `pluginState` and never affects the completed Render.
 */
export const setInterventionDraftAction = (
  get: ChatStoreGetter,
  toolMessageId: string,
  draft: Record<string, unknown>,
): void => {
  get().internal_dispatchMessage({
    id: toolMessageId,
    key: 'askUserDraft',
    type: 'updatePluginState',
    value: draft,
  });
};

/**
 * Persist the structured intervention answers (`{ questionText:
 * selectedLabel | selectedLabel[] }`) to the tool message's
 * `pluginState.askUserAnswers`. Drives structured Q&A rendering on the
 * `Render` component without re-parsing the bridge's prose tool_result.
 *
 * Both writes are merge-style by key — the in-memory `updatePluginState`
 * reducer (`message/reducer.ts:142`) and the DB
 * `messageModel.updatePluginState` shallow-merge so co-existing keys
 * (`askUserDraft` etc.) survive. DB write is best-effort: a slow lambda
 * must not strand the IPC submit that follows.
 */
export const setInterventionAnswersAction = async (
  get: ChatStoreGetter,
  toolMessageId: string,
  answers: Record<string, unknown>,
  context?: OptimisticUpdateContext,
  { persist = true }: { persist?: boolean } = {},
): Promise<void> => {
  get().internal_dispatchMessage(
    { id: toolMessageId, key: 'askUserAnswers', type: 'updatePluginState', value: answers },
    context,
  );
  if (!persist) return;
  try {
    const { messageService } = await import('@/services/message');
    const ctx = get().internal_getConversationContext(context);
    await messageService.updateMessagePluginState(toolMessageId, { askUserAnswers: answers }, ctx);
  } catch (err) {
    console.warn('[setInterventionAnswers] persist failed:', err);
  }
};
