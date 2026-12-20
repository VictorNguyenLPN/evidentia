import type { BuiltinRememberApproval, DynamicInterventionResolver } from '@lobechat/types';
import { safeParseJSON } from '@lobechat/utils';
import { Button, Tooltip } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { CircleStop, Zap } from 'lucide-react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { clientInterventionAudits } from '@/store/chat/slices/agentRun/actions/transports/client/interventionAudits';
import { useToolStore } from '@/store/tool';
import { toolSelectors } from '@/store/tool/selectors';
import { useUserStore } from '@/store/user';
import { useDensity } from '@/styles/density';

import { ApprovalDecisionControls } from '../../../../../components/ApprovalDecisionControls';
import { useConversationResourceAccess } from '../../../../../hooks/useConversationResourceAccess';
import { useConversationStore } from '../../../../../store';
import {
  type ApprovalChoice,
  approveChoiceLabelKeys,
  canRememberViaAllowList,
  canSwitchToAutoRun,
  dynamicAuditType,
  getApprovalChoices,
  isChoiceSubmitBlocked,
  isCoveredByRemember,
  resolveRememberAction,
} from './approvalGate';
import { type ApprovalMode } from './index';

/** The audit this client runs for a tool's dynamic approval, to re-check calls after a remember. */
const rememberAuditFor = (config: unknown) => {
  const type = dynamicAuditType(config);
  return type
    ? (clientInterventionAudits as Record<string, DynamicInterventionResolver>)[type]
    : undefined;
};

interface ApprovalActionsProps {
  apiName: string;
  approvalMode: ApprovalMode;
  /**
   * Hold the approve choices: the intervention cannot show what is being
   * approved yet (see `onApprovalBlockedChange`). Reject and stop stay enabled.
   */
  approveDisabled?: boolean;
  assistantGroupId?: string;
  identifier: string;
  messageId: string;
  /**
   * Callback to be called before approve action
   * Used to flush pending saves (e.g., debounced saves) from intervention components
   */
  onBeforeApprove?: () =>
    Promise<Record<string, unknown> | undefined> | Record<string, unknown> | undefined;
  /** The tool's own "approve and remember" step, when its intervention defines "similar". */
  rememberOption?: BuiltinRememberApproval;
  /** The call's arguments: a call that must always ask cannot be remembered. */
  toolArgs?: Record<string, unknown>;
  toolCallId: string;
}

type Choice = ApprovalChoice;

const styles = stylex.create({
  rejectInput: {
    'flex': '1',
    'minWidth': 0,
    'width': '100%',
    'padding': '0',
    'borderStyle': 'none',
    'borderRadius': '0',
    'fontFamily': 'inherit',
    'fontSize': '14px',
    'lineHeight': 1.4,
    'color': { 'default': cssVar.colorText, ':disabled': cssVar.colorTextSecondary },
    'backgroundColor': 'transparent',
    'backgroundImage': 'none',
    'outlineStyle': { 'default': 'none', ':focus-visible': 'solid' },
    'outlineWidth': '2px',
    'outlineColor': cssVar.colorPrimary,
    'outlineOffset': '2px',
    'cursor': { 'default': null, ':disabled': 'pointer' },
    '::placeholder': { color: cssVar.colorTextTertiary },
  },
  rejectInputCompact: {
    fontSize: '13px',
  },
});

const ApprovalActions = memo<ApprovalActionsProps>(
  ({
    approvalMode,
    approveDisabled,
    apiName,
    assistantGroupId,
    identifier,
    messageId,
    onBeforeApprove,
    rememberOption,
    toolArgs,
  }) => {
    const { t } = useTranslation(['chat', 'plugin']);
    const { compact } = useDensity();
    const buttonSize = compact ? 'small' : 'middle';
    const [choice, setChoice] = useState<Choice>('approve');
    const [reason, setReason] = useState('');
    const [loading, setLoading] = useState(false);
    const optionListRef = useRef<HTMLDivElement>(null);
    const rejectInputRef = useRef<HTMLInputElement>(null);

    const isMessageCreating = messageId.startsWith('tmp_');
    // Workspace topics are shared: a view-only member can be LOOKING at a
    // teammate's running conversation — they must not drive its tool approvals.
    const { canUseResource } = useConversationResourceAccess();

    // "Approve, and don't ask again for similar actions" is one shared choice
    // for every tool. A tool may define "similar" itself (its own remember
    // step); otherwise the tool joins the allow-list, which only helps when
    // this call is not one that must always ask.
    const interventionConfig = useToolStore(
      (s) =>
        toolSelectors
          .getManifestById(identifier)(s)
          ?.api?.find((api) => api.name === apiName)?.humanIntervention,
    );
    const allowListRememberable = useMemo(
      () => canRememberViaAllowList({ config: interventionConfig, toolArgs }),
      [interventionConfig, toolArgs],
    );
    const hasToolRemember = !!rememberOption;
    // Ordered choices drive both the numbered rows and the 1/2/3 shortcuts.
    const choices = useMemo<Choice[]>(
      () =>
        getApprovalChoices({
          allowListRememberable,
          approvalMode,
          toolRemember: hasToolRemember,
        }),
      [allowListRememberable, approvalMode, hasToolRemember],
    );
    // A tool's choice can be withdrawn while the card is open; fall back to plain approve.
    const effectiveChoice: Choice = choices.includes(choice) ? choice : 'approve';
    const rememberAction = resolveRememberAction({ toolRemember: hasToolRemember });

    const [
      approveToolCall,
      approveToolCallAndCovered,
      rejectAndContinueToolCall,
      stopPendingApprovalForCard,
    ] = useConversationStore((s) => [
      s.approveToolCall,
      s.approveToolCallAndCovered,
      s.rejectAndContinueToolCall,
      s.stopPendingApprovalForCard,
    ]);
    const [stopping, setStopping] = useState(false);
    const isShare = useConversationStore((s) => !!s.context.agentShareId);
    const updateHumanIntervention = useUserStore((s) => s.updateHumanIntervention);
    const showSwitchToAutoRun = canSwitchToAutoRun({
      allowListRememberable,
      approvalMode,
      isShare,
    });

    /**
     * "Stop here — don't continue." Sits beside Submit because it answers the
     * same question the card is asking; splitting the two across the bar makes
     * the user hunt for the one they want.
     *
     * Not a rejection: rejecting writes a reason and lets the model respond,
     * stopping ends the turn outright and executes nothing.
     */
    const handleStop = useCallback(async () => {
      if (stopping || loading || isMessageCreating || !canUseResource) return;
      setStopping(true);
      try {
        await stopPendingApprovalForCard(messageId);
      } finally {
        setStopping(false);
      }
    }, [
      stopping,
      loading,
      isMessageCreating,
      canUseResource,
      stopPendingApprovalForCard,
      messageId,
    ]);
    const submitBlocked = isChoiceSubmitBlocked(effectiveChoice, approveDisabled);
    const handleSubmit = useCallback(async () => {
      if (loading || stopping || isMessageCreating || !canUseResource || submitBlocked) return;
      setLoading(true);
      try {
        if (effectiveChoice === 'reject') {
          await rejectAndContinueToolCall(messageId, reason.trim() || undefined);
        } else {
          const remember = effectiveChoice === 'approve-remember';
          // The tool's own remember step runs first, so the very next call
          // after this approval already sees it.
          if (remember && rememberAction === 'tool') await rememberOption?.onRemember();
          const editedArguments = await onBeforeApprove?.();
          if (remember) {
            const audit = rememberAuditFor(interventionConfig);
            await approveToolCallAndCovered(messageId, assistantGroupId ?? '', {
              editedArguments,
              isCovered: (sibling) =>
                isCoveredByRemember({
                  audit,
                  config: interventionConfig,
                  rememberAction,
                  toolArgs: safeParseJSON(sibling.requestArgs) ?? {},
                }),
              ...(rememberAction === 'allow-list'
                ? { rememberToolKey: `${identifier}/${apiName}` }
                : {}),
            });
          } else {
            await approveToolCall(messageId, assistantGroupId ?? '', { editedArguments });
          }
        }
      } finally {
        setLoading(false);
      }
    }, [
      apiName,
      approveToolCall,
      approveToolCallAndCovered,
      assistantGroupId,
      canUseResource,
      effectiveChoice,
      identifier,
      interventionConfig,
      isMessageCreating,
      loading,
      messageId,
      onBeforeApprove,
      reason,
      rejectAndContinueToolCall,
      rememberAction,
      rememberOption,
      stopping,
      submitBlocked,
    ]);

    /**
     * "Switch to auto approve": the one-click way out of being asked call after
     * call. Approves this call (and the same tool's covered siblings in its
     * batch) and moves the approval mode to auto-run, so the rest of this run
     * and later runs stop asking — except for calls that must always ask.
     * The mode is persisted first: the server continuation reads it.
     */
    const handleSwitchToAutoRun = useCallback(async () => {
      if (loading || stopping || isMessageCreating || !canUseResource || approveDisabled) return;
      setLoading(true);
      try {
        await updateHumanIntervention({ approvalMode: 'auto-run' });
        const editedArguments = await onBeforeApprove?.();
        await approveToolCallAndCovered(messageId, assistantGroupId ?? '', {
          editedArguments,
          isCovered: async (sibling) =>
            canRememberViaAllowList({
              config: interventionConfig,
              toolArgs: safeParseJSON(sibling.requestArgs) ?? {},
            }),
        });
      } finally {
        setLoading(false);
      }
    }, [
      approveDisabled,
      approveToolCallAndCovered,
      assistantGroupId,
      canUseResource,
      interventionConfig,
      isMessageCreating,
      loading,
      messageId,
      onBeforeApprove,
      stopping,
      updateHumanIntervention,
    ]);

    const selectChoice = (next: Choice) => {
      setChoice(next);
      if (next === 'reject') rejectInputRef.current?.focus();
    };

    const handleRejectInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
      if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Enter' && !e.shiftKey && !e.repeat) {
        e.preventDefault();
        void handleSubmit();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const idx = choices.indexOf('reject');
        const prev = choices[idx - 1];
        if (prev) setChoice(prev);
        optionListRef.current?.focus();
      }
    };

    const approveLabelFor = (c: 'approve' | 'approve-remember') => {
      const keys = approveChoiceLabelKeys({ apiName, choice: c, identifier });
      return t(keys.tool, { defaultValue: t(keys.shared), ns: 'plugin' });
    };

    // View-only members see the pending intervention but get no approval
    // controls — the run belongs to a member who can use the agent.
    if (!canUseResource) return null;

    const actions = (
      <>
        {showSwitchToAutoRun && (
          <Tooltip title={t('tool.intervention.switchToAutoRunDesc')}>
            <Button
              disabled={loading || stopping || isMessageCreating || approveDisabled}
              icon={Zap}
              size={buttonSize}
              type={'default'}
              onClick={handleSwitchToAutoRun}
            >
              {t('tool.intervention.switchToAutoRun')}
            </Button>
          </Tooltip>
        )}
        <Button
          disabled={loading || isMessageCreating}
          icon={CircleStop}
          loading={stopping}
          size={buttonSize}
          type={'text'}
          onClick={handleStop}
        >
          {t('tool.intervention.stop')}
        </Button>
      </>
    );
    const options = choices.map((option) =>
      option === 'reject'
        ? {
            details: (
              <input
                aria-label={t('tool.intervention.rejectReasonLabel')}
                {...stylex.props(styles.rejectInput, compact && styles.rejectInputCompact)}
                disabled={loading || stopping || isMessageCreating}
                placeholder={t('tool.intervention.rejectReasonPlaceholder')}
                ref={rejectInputRef}
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onFocus={() => setChoice('reject')}
                onKeyDown={handleRejectInputKeyDown}
              />
            ),
            id: option,
            label: t('tool.intervention.reject'),
          }
        : {
            disabled: approveDisabled,
            id: option,
            label: approveLabelFor(option),
          },
    );

    return (
      <ApprovalDecisionControls
        actions={actions}
        choice={effectiveChoice}
        choices={options}
        disabled={isMessageCreating || stopping}
        label={t('tool.intervention.reviewAction')}
        optionListRef={optionListRef}
        submitDisabled={submitBlocked}
        submitting={loading}
        submitLabel={t(
          effectiveChoice === 'reject'
            ? 'tool.intervention.rejectAndContinue'
            : 'tool.intervention.approve',
        )}
        onChoiceChange={selectChoice}
        onSubmit={handleSubmit}
      />
    );
  },
);

export { ApprovalActions };
