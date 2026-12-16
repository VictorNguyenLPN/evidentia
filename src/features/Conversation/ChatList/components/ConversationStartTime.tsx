import { type UIChatMessage } from '@lobechat/types';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useTranslation } from 'react-i18next';

const styles = stylex.create({
  time: {
    color: cssVar.colorTextSecondary,
    display: 'block',
    fontSize: 12,
    paddingBlock: 8,
    textAlign: 'center',
  },
});

const ConversationStartTime = ({ time }: { time: UIChatMessage['createdAt'] }) => {
  const { i18n } = useTranslation('chat');
  if (time == null) return null;
  const date = new Date(time);
  if (!Number.isFinite(date.getTime())) return null;

  return (
    <time dateTime={date.toISOString()} {...stylex.props(styles.time)}>
      {date.toLocaleString(i18n.resolvedLanguage, { dateStyle: 'medium', timeStyle: 'short' })}
    </time>
  );
};

export { ConversationStartTime };
