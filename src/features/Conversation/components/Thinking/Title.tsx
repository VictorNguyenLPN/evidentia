import { Flexbox, Text } from '@lobehub/ui';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { StatusIndicator } from './StatusIndicator';

interface ThinkingTitleProps {
  duration?: number;
  thinking?: boolean;
}

const ThinkingTitle = memo<ThinkingTitleProps>(({ thinking, duration }) => {
  const { t } = useTranslation('components');

  return (
    <Flexbox horizontal align={'center'} gap={6}>
      <StatusIndicator thinking={thinking} />
      <Text type={'secondary'}>
        {thinking
          ? t('Thinking.thinking')
          : duration
            ? t('Thinking.thought', { duration: (duration / 1000).toFixed(1) })
            : t('Thinking.thoughtWithDuration')}
      </Text>
    </Flexbox>
  );
});

export { ThinkingTitle };
