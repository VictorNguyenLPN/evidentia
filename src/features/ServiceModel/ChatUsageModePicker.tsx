import { type ChatUsageMode, chatUsageModeSchema } from '@lobechat/types';
import { Flexbox, Segmented, Text } from '@lobehub/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

interface ChatUsageModePickerProps {
  disabled?: boolean;
  label?: ReactNode;
  onChange: (value: ChatUsageMode) => void;
  value: ChatUsageMode;
}

export const ChatUsageModePicker = ({
  disabled,
  label,
  onChange,
  value,
}: ChatUsageModePickerProps) => {
  const { t } = useTranslation('setting');

  return (
    <Flexbox gap={8}>
      <Segmented
        block
        disabled={disabled}
        label={label ?? t('chatUsageMode.title')}
        value={value}
        options={chatUsageModeSchema.options.map((mode) => ({
          label: t(`chatUsageMode.${mode}.label`),
          value: mode,
        }))}
        onChange={onChange}
      />
      <Text aria-live={'polite'} type={'secondary'}>
        {t(`chatUsageMode.${value}.desc`)}
      </Text>
    </Flexbox>
  );
};
