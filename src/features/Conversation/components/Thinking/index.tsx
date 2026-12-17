import { Accordion, Button, Flexbox, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import type { CSSProperties, ReactNode } from 'react';
import { memo, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ConversationTextLines } from '@/components/Skeleton/Conversation/TextLines';
import { MarkdownMessage } from '@/features/Conversation/Markdown';
import { useDensity } from '@/styles/density';
import { type ChatCitationItem } from '@/types/index';

import { STEP_TRIGGER_STYLES } from '../stepTriggerStyles';
import { ThinkingTitle as Title } from './Title';

const styles = stylex.create({
  content: {
    borderInlineStartColor: cssVar.colorBorderSecondary,
    borderInlineStartStyle: 'solid',
    borderInlineStartWidth: 1,
    color: cssVar.colorTextSecondary,
    marginInlineStart: 16,
    minWidth: 0,
    overflowWrap: 'anywhere',
    paddingBlock: 4,
    paddingInlineStart: 17,
  },
  compact: { marginInlineStart: 8, paddingInlineStart: 13 },
});

interface ThinkingProps {
  citations?: ChatCitationItem[];
  content?: string | ReactNode;
  defaultExpanded?: boolean;
  duration?: number;
  error?: boolean;
  loading?: boolean;
  onOpenChange?: (open: boolean) => void;
  onRetry?: () => void;
  style?: CSSProperties;
  thinking?: boolean;
  thinkingAnimated?: boolean;
}

const Thinking = memo<ThinkingProps>((props) => {
  const {
    content,
    defaultExpanded = false,
    duration,
    error,
    loading,
    onOpenChange,
    onRetry,
    style,
    thinking,
    citations,
    thinkingAnimated,
  } = props;
  const { t } = useTranslation('common');
  const [showDetail, setShowDetail] = useState(defaultExpanded || !!thinking);
  const { compact, density } = useDensity();

  useEffect(() => {
    if (thinking) setShowDetail(true);
  }, [thinking]);

  return (
    <Accordion
      indicatorPlacement="inline"
      style={style}
      styles={{ ...STEP_TRIGGER_STYLES[density], content: { padding: 0 } }}
      value={showDetail ? ['thinking'] : []}
      items={[
        {
          children: (
            <div
              aria-busy={(loading && !content) || undefined}
              {...stylex.props(styles.content, compact && styles.compact)}
            >
              {loading && !content ? (
                <ConversationTextLines widths={['94%', '82%', '62%']} />
              ) : error && !content && onRetry ? (
                <Flexbox horizontal align={'center'} gap={4} paddingBlock={4}>
                  <Text type={'secondary'}>{t('reasoningLoadFailed')}</Text>
                  <Button size={'small'} type={'link'} onClick={onRetry}>
                    {t('retry')}
                  </Button>
                </Flexbox>
              ) : typeof content === 'string' ? (
                <MarkdownMessage
                  animated={thinkingAnimated}
                  citations={citations}
                  enableStream={thinking}
                  variant={'chat'}
                  style={{
                    color: 'inherit',
                  }}
                >
                  {content}
                </MarkdownMessage>
              ) : (
                content
              )}
            </div>
          ),
          key: 'thinking',
          title: <Title duration={duration} thinking={thinking} />,
        },
      ]}
      onValueChange={(keys) => {
        const open = keys.length > 0;
        setShowDetail(open);
        onOpenChange?.(open);
      }}
    />
  );
});

export { Thinking };
