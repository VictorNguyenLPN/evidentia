import {
  type ActivateToolsParams,
  ActivatorApiName,
  LobeActivatorIdentifier,
} from '@lobechat/builtin-tool-activator';
import { builtinToolIdentifiers } from '@lobechat/builtin-tools/identifiers';
import { safeParseJSON } from '@lobechat/utils';
import { ActionIcon, Avatar, Button, Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import isEqual from 'fast-deep-equal';
import { ChevronDown, ChevronRight, Edit3Icon } from 'lucide-react';
import { memo, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { pluginHelpers, useToolStore } from '@/store/tool';
import { toolSelectors } from '@/store/tool/selectors';
import { useUserStore } from '@/store/user';
import { toolInterventionSelectors } from '@/store/user/selectors';
import { densityTokens } from '@/styles/density.stylex';

import { dataSelectors, useConversationStore } from '../../../../../store';
import { Arguments } from '../Arguments';
import { useConnectorAccountNames } from '../useConnectorAccountNames';
import { ApprovalActions } from './ApprovalActions';
import { KeyValueEditor } from './KeyValueEditor';

const styles = stylex.create({
  description: {
    paddingBlock: '8px',
    paddingInline: densityTokens['--lobe-density-card-padding'],
    fontSize: cssVar.fontSize,
    fontWeight: 600,
    color: cssVar.colorText,
    overflowWrap: 'anywhere',
  },
  reason: {
    marginBlockStart: '-4px',
    paddingBlockEnd: '8px',
    paddingInline: densityTokens['--lobe-density-card-padding'],
    fontSize: cssVar.fontSizeSM,
    lineHeight: 1.45,
    color: cssVar.colorTextSecondary,
    overflowWrap: 'anywhere',
  },
});

interface FallbackInterventionProps {
  actionsPortalTarget?: HTMLDivElement | null;
  apiName: string;
  assistantGroupId?: string;
  id: string;
  identifier: string;
  requestArgs: string;
  toolCallId: string;
}

const FallbackIntervention = memo<FallbackInterventionProps>(
  ({ requestArgs, id, identifier, apiName, toolCallId, assistantGroupId, actionsPortalTarget }) => {
    const { t } = useTranslation(['chat', 'plugin', 'tool']);
    const approvalMode = useUserStore(toolInterventionSelectors.approvalMode);
    const [isEditing, setIsEditing] = useState(false);
    const [showArgs, setShowArgs] = useState(false);
    const argsId = useId();
    const editButtonRef = useRef<HTMLButtonElement>(null);
    const restoreEditFocus = useRef(false);
    useEffect(() => {
      if (isEditing || !restoreEditFocus.current) return;
      restoreEditFocus.current = false;
      editButtonRef.current?.focus();
    }, [isEditing]);
    const updatePluginArguments = useConversationStore((s) => s.updatePluginArguments);
    const message = useConversationStore((s) => dataSelectors.getDbMessageById(id)(s));
    const usesDurableServerClaim = Boolean(
      message?.pluginIntervention?.operationId && message.pluginIntervention.batchId,
    );
    const [pendingEditedArguments, setPendingEditedArguments] = useState<
      Record<string, unknown> | undefined
    >();
    const pendingEditedArgumentsRef = useRef<Record<string, unknown> | undefined>(undefined);

    const pluginMeta = useToolStore(toolSelectors.getMetaById(identifier));
    const isBuiltin = builtinToolIdentifiers.includes(identifier);

    const toolTitle = isBuiltin
      ? t(`builtins.${identifier}.title`, { defaultValue: identifier, ns: 'plugin' })
      : (pluginHelpers.getPluginTitle(pluginMeta) ?? identifier);

    const actionTitle = isBuiltin
      ? t(`builtins.${identifier}.apiName.${apiName}`, { defaultValue: apiName, ns: 'plugin' })
      : apiName;

    const parsedArgs = useMemo(
      () => pendingEditedArguments ?? safeParseJSON(requestArgs || '') ?? {},
      [pendingEditedArguments, requestArgs],
    );
    const renderedArgs = useMemo(
      () =>
        pendingEditedArguments ? JSON.stringify(pendingEditedArguments, null, 2) : requestArgs,
      [pendingEditedArguments, requestArgs],
    );
    const argCount = typeof parsedArgs === 'object' ? Object.keys(parsedArgs).length : 0;
    // The parameters start collapsed, so the account a connector call acts as
    // is named next to the action: approving "send email" must say from where.
    const accountName = Object.values(
      useConnectorAccountNames(parsedArgs, { identifier, messageId: id }),
    )[0];
    const isActivateToolsIntervention =
      identifier === LobeActivatorIdentifier && apiName === ActivatorApiName.activateTools;
    const requestedToolIdentifiers = useMemo(() => {
      if (!isActivateToolsIntervention) return [];

      const identifiers = (parsedArgs as ActivateToolsParams | undefined)?.identifiers;
      if (!Array.isArray(identifiers)) return [];

      return identifiers.filter(
        (item): item is string => typeof item === 'string' && !!item.trim(),
      );
    }, [isActivateToolsIntervention, parsedArgs]);
    const activationReason = useMemo(() => {
      if (!isActivateToolsIntervention) return;

      const reason = (parsedArgs as ActivateToolsParams | undefined)?.reason;

      return typeof reason === 'string' && reason.trim() ? reason.trim() : undefined;
    }, [isActivateToolsIntervention, parsedArgs]);
    const requestedToolNames = useToolStore(
      (s) =>
        requestedToolIdentifiers.map((toolIdentifier) => {
          const meta = toolSelectors.getMetaById(toolIdentifier)(s);
          return pluginHelpers.getPluginTitle(meta) ?? meta?.title ?? toolIdentifier;
        }),
      isEqual,
    );
    const actionTitleSuffix =
      requestedToolNames.length > 0 ? ` (${requestedToolNames.join(', ')})` : '';

    const handleCancel = useCallback(() => {
      setIsEditing(false);
    }, []);

    const handleFinish = useCallback(
      async (editedObject: Record<string, unknown>) => {
        if (!toolCallId) return;

        if (JSON.stringify(editedObject, null, 2) !== requestArgs) {
          if (usesDurableServerClaim) {
            pendingEditedArgumentsRef.current = editedObject;
            setPendingEditedArguments(editedObject);
          } else {
            await updatePluginArguments(toolCallId, editedObject, true);
          }
        }
        setIsEditing(false);
      },
      [requestArgs, toolCallId, updatePluginArguments, usesDurableServerClaim],
    );

    if (isEditing)
      return (
        <Suspense
          fallback={<Arguments arguments={renderedArgs} identifier={identifier} messageId={id} />}
        >
          <KeyValueEditor
            initialValue={parsedArgs}
            onCancel={handleCancel}
            onFinish={handleFinish}
          />
        </Suspense>
      );

    const actions = (
      <Flexbox horizontal justify={'flex-end'}>
        <ApprovalActions
          apiName={apiName}
          approvalMode={approvalMode}
          assistantGroupId={assistantGroupId}
          identifier={identifier}
          messageId={id}
          toolArgs={parsedArgs}
          toolCallId={toolCallId}
          onBeforeApprove={() => pendingEditedArgumentsRef.current}
        />
      </Flexbox>
    );

    return (
      <Flexbox gap={4}>
        <Flexbox
          horizontal
          align="center"
          className={stylex.props(styles.description).className}
          gap={6}
        >
          {pluginMeta?.avatar && (
            <Avatar
              avatar={pluginMeta.avatar}
              shape={'square'}
              size={16}
              style={{ flex: 'none' }}
              title={toolTitle}
            />
          )}
          <span>
            {toolTitle} → {actionTitle}
            {actionTitleSuffix}
          </span>
        </Flexbox>

        {activationReason && <div {...stylex.props(styles.reason)}>{activationReason}</div>}
        {accountName && (
          <div {...stylex.props(styles.reason)}>
            {t('connector.account.usingAccount', { name: accountName, ns: 'tool' })}
          </div>
        )}

        {argCount > 0 && (
          <>
            <Flexbox horizontal align="center" gap={4} paddingInline={4} wrap="wrap">
              <Button
                aria-controls={argsId}
                aria-expanded={showArgs}
                icon={showArgs ? ChevronDown : ChevronRight}
                size="small"
                variant="text"
                onClick={() => setShowArgs((open) => !open)}
              >
                {showArgs
                  ? t('tool.intervention.hideParameters')
                  : t('tool.intervention.viewParameters', { count: argCount })}
              </Button>
              {showArgs && (
                <ActionIcon
                  aria-label={t('tool.intervention.editParameters')}
                  icon={Edit3Icon}
                  ref={editButtonRef}
                  title={t('tool.intervention.editParameters')}
                  onClick={() => {
                    restoreEditFocus.current = true;
                    setIsEditing(true);
                  }}
                />
              )}
            </Flexbox>
            <div hidden={!showArgs} id={argsId}>
              {showArgs && (
                <Arguments arguments={renderedArgs} identifier={identifier} messageId={id} />
              )}
            </div>
          </>
        )}

        {actionsPortalTarget ? createPortal(actions, actionsPortalTarget) : actions}
      </Flexbox>
    );
  },
);

export { FallbackIntervention };
