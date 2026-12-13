'use client';

import { Button, Flexbox, Text, toast, Tooltip } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import {
  contextSelectors,
  useConversationStore,
  useConversationStoreApi,
} from '@/features/Conversation/store';
import { useResourceAccess } from '@/features/ResourcePermission/useResourceAccess';
import { usePermission } from '@/hooks/usePermission';
import { useAgentStore } from '@/store/agent';
import { builtinAgentSelectors } from '@/store/agent/selectors';
import { densityTokens } from '@/styles/density.stylex';

const styles = stylex.create({
  card: {
    borderRadius: 48,
    height: 'auto',
    maxWidth: '100%',
    paddingBlock: 8,
    paddingInline: densityTokens['--lobe-density-card-padding'],
    textAlign: 'start',
    whiteSpace: 'normal',
  },
});

interface OpeningQuestionsProps {
  landing?: boolean;
  questions: { label: string; prompt: string }[];
}

const OpeningQuestions = memo<OpeningQuestionsProps>(({ landing, questions }) => {
  const { t } = useTranslation(['welcome', 'chat', 'home']);
  const store = useConversationStoreApi();
  const agentId = useConversationStore(contextSelectors.agentId);
  const inboxAgentId = useAgentStore(builtinAgentSelectors.inboxAgentId);
  const agentVisibility = useAgentStore((s) =>
    agentId ? s.agentMap[agentId]?.visibility : undefined,
  );
  const resourceId =
    agentId && agentId !== inboxAgentId && agentVisibility !== 'private' ? agentId : undefined;
  const { canUseResource } = useResourceAccess('agent', resourceId);
  const { allowed, reason } = usePermission('create_content');
  const disabled = !canUseResource || !allowed;
  const disabledHint = !allowed ? reason : t('input.viewOnlyAgent', { ns: 'chat' });

  const insertQuestion = (prompt: string) => {
    const { editor, fillInputMessage, inputMessage } = store.getState();
    // The editor's debounced change callback can lag the live draft.
    const current = editor?.getMarkdownContent?.() ?? inputMessage;
    if (landing && current.trim()) {
      toast.info(t('legal.suggestionNeedsEmptyDraft', { ns: 'home' }));
      editor?.focus();
      return;
    }
    fillInputMessage(prompt);
  };

  return (
    <Flexbox aria-label={t('guide.questions.title')} gap={8} role="group">
      {!landing && <Text type="secondary">{t('guide.questions.title')}</Text>}
      <Flexbox horizontal gap={8} justify={landing ? 'center' : undefined} wrap="wrap">
        {questions.slice(0, 5).map(({ label, prompt }) => {
          const card = (
            <Button
              className={stylex.props(styles.card).className}
              disabled={disabled}
              key={prompt}
              size={landing ? 'small' : undefined}
              type="fill"
              onClick={() => insertQuestion(prompt)}
            >
              {label}
            </Button>
          );

          return disabled ? (
            <Tooltip key={prompt} title={disabledHint}>
              {card}
            </Tooltip>
          ) : (
            card
          );
        })}
      </Flexbox>
    </Flexbox>
  );
});

export { OpeningQuestions };
