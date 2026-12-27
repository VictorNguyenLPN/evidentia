import { Accordion, Button, Flexbox, Text } from '@lobehub/ui';
import type { CSSProperties, ReactNode } from 'react';
import { memo, use, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ConversationTextLines } from '@/components/Skeleton/Conversation/TextLines';
import { MarkdownMessage } from '@/features/Conversation/Markdown';
import { useDensity } from '@/styles/density';
import { type ChatCitationItem } from '@/types/index';

import { ActivityPanel } from '../ActivityStep';
import { ConversationResponseActiveContext } from '../ConversationStepDetailsContext';
import { STEP_TRIGGER_STYLES } from '../stepTriggerStyles';
import { ThinkingTitle as Title } from './Title';

interface ThinkingProps {
  citations?: ChatCitationItem[];
  content?: string | ReactNode;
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
  const responseActive = use(ConversationResponseActiveContext);
  const autoExpand = responseActive ?? (thinking ? true : undefined);
  const [state, setState] = useState({ autoExpand, showDetail: autoExpand ?? false });
  if (state.autoExpand !== autoExpand) {
    setState({ autoExpand, showDetail: autoExpand ?? state.showDetail });
  }
  const { density } = useDensity();

  return (
    <Accordion
      indicatorPlacement="inline"
      style={style}
      styles={{ ...STEP_TRIGGER_STYLES[density], content: { padding: 0 } }}
      value={state.showDetail ? ['thinking'] : []}
      items={[
        {
          children: (
            <ActivityPanel>
              <div aria-busy={(loading && !content) || undefined}>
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
            </ActivityPanel>
          ),
          key: 'thinking',
          title: <Title duration={duration} thinking={thinking} />,
        },
      ]}
      onValueChange={(keys) => {
        const open = keys.length > 0;
        setState({ autoExpand, showDetail: open });
        onOpenChange?.(open);
      }}
    />
  );
});

export { Thinking };
