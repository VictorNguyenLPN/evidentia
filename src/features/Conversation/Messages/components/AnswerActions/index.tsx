import type { UIChatMessage } from '@lobechat/types';
import { ActionIcon, copyToClipboard, Flexbox, toast } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import { Copy, Download, RotateCcw, Share2, ThumbsUp } from 'lucide-react';
import { use, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { openShareResourcePanel } from '@/features/ResourceLibraries/ShareResourcePanel';
import { openShareModal } from '@/features/ShareModal/loader';
import { usePermission } from '@/hooks/usePermission';
import { cleanBotPromptTags } from '@/store/chat/utils/parseReferencedMessage';
import { unescapeMarkdown } from '@/store/chat/utils/unescapeMarkdown';
import { useUserStore } from '@/store/user';
import { userProfileSelectors } from '@/store/user/selectors';

import { usePrintMode } from '../../../components/PrintModeContext';
import { useConversationResourceAccess } from '../../../hooks/useConversationResourceAccess';
import {
  dataSelectors,
  messageStateSelectors,
  useConversationStore,
  useConversationStoreApi,
} from '../../../store';
import { AnswerActionsContext, type AnswerActionsOptions, LIKE_REACTION } from './context';
import { getAnswerMarkdown, getAnswerQuestion } from './utils';

const size = { blockSize: 32, size: 16 };

const AnswerActions = ({ answer }: { answer: UIChatMessage }) => {
  const options = use(AnswerActionsContext);
  const printMode = usePrintMode();
  if (!options || printMode) return null;

  return <AnswerControls answer={answer} options={options} />;
};

const AnswerControls = ({
  answer,
  options,
}: {
  answer: UIChatMessage;
  options: AnswerActionsOptions;
}) => {
  const { t } = useTranslation(['chat', 'common']);
  const { allowed: canEdit } = usePermission('edit_own_content');
  const { canUseResource } = useConversationResourceAccess();
  const storeApi = useConversationStoreApi();
  const userId = useUserStore(userProfileSelectors.userId);
  const topicId = useConversationStore((s) =>
    s.context.temporary ? undefined : s.context.topicId,
  );
  const isSelecting = useConversationStore(messageStateSelectors.isSelectionMode);
  const isGenerating = useConversationStore(messageStateSelectors.isRowGenerating(answer.id));
  const question = useConversationStore((s) =>
    getAnswerQuestion(answer, (id) => dataSelectors.getDisplayMessageById(id)(s)),
  );
  const isBusy = useConversationStore(messageStateSelectors.isAIGenerating);
  const pending = useRef(false);
  const [retrying, setRetrying] = useState(false);
  const [liking, setLiking] = useState(false);

  if (isSelecting || isGenerating) return null;

  const markdown = getAnswerMarkdown(answer);
  const liked =
    !!userId &&
    !!answer.metadata?.reactions?.some(
      (reaction) => reaction.emoji === LIKE_REACTION && reaction.users.includes(userId),
    );
  const canWrite = canEdit && canUseResource;
  const likeLabel = t('answerActions.like');
  const copyLabel = t('answerActions.copyMarkdown');
  const exportLabel = t('answerActions.export');
  const shareLabel = t('answerActions.share');
  const retryLabel = t('answerActions.retry');
  const showError = () => toast.error(t('operationFailed', { ns: 'common' }));

  const toggleLike = async () => {
    if (!userId || pending.current) return;
    pending.current = true;
    setLiking(true);
    try {
      if (options.setLiked) options.setLiked(answer.id, userId, !liked);
      else {
        const { addReaction, removeReaction } = storeApi.getState();
        await (liked ? removeReaction : addReaction)(answer.id, LIKE_REACTION);
      }
    } catch {
      showError();
    } finally {
      pending.current = false;
      setLiking(false);
    }
  };

  return (
    <Flexbox horizontal align="center" gap={2}>
      {canWrite && userId && markdown && (
        <ActionIcon
          aria-label={likeLabel}
          aria-pressed={liked}
          color={liked ? cssVar.colorInfo : undefined}
          disabled={liking}
          fill={liked ? cssVar.colorInfo : undefined}
          icon={ThumbsUp}
          size={size}
          title={likeLabel}
          onClick={toggleLike}
        />
      )}
      {markdown && (
        <ActionIcon
          aria-label={copyLabel}
          icon={Copy}
          size={size}
          title={copyLabel}
          onClick={async () => {
            try {
              await copyToClipboard(markdown);
              toast.success(t('copySuccess', { ns: 'common' }));
            } catch {
              showError();
            }
          }}
        />
      )}
      {topicId && question && markdown && (
        <ActionIcon
          aria-haspopup="dialog"
          aria-label={shareLabel}
          icon={Share2}
          size={size}
          title={shareLabel}
          onClick={() =>
            openShareResourcePanel(
              { answerId: answer.id, id: topicId, kind: 'conversation' },
              shareLabel,
            )
          }
        />
      )}
      {question && markdown && (
        <ActionIcon
          aria-haspopup="dialog"
          aria-label={exportLabel}
          icon={Download}
          size={size}
          title={exportLabel}
          onClick={() => {
            const { context } = storeApi.getState();
            const toText = ({ createdAt, id, updatedAt }: UIChatMessage) => ({
              createdAt,
              id,
              updatedAt,
            });
            const reply: UIChatMessage = {
              ...toText(answer),
              content: markdown,
              role: 'assistant',
            };
            const prompt: UIChatMessage = {
              ...toText(question),
              content: unescapeMarkdown(cleanBotPromptTags(question.content)),
              role: 'user',
            };
            void openShareModal({
              context,
              pair: [prompt, reply],
            }).catch(showError);
          }}
        />
      )}
      {canWrite && question && (
        <ActionIcon
          aria-label={retryLabel}
          disabled={isBusy || retrying}
          icon={RotateCcw}
          size={size}
          title={retryLabel}
          onClick={async () => {
            setRetrying(true);
            try {
              if (options.retry) await options.retry(answer.id);
              else await storeApi.getState().regenerateUserMessage(question.id);
            } catch {
              showError();
            } finally {
              setRetrying(false);
            }
          }}
        />
      )}
    </Flexbox>
  );
};

export { AnswerActions };
