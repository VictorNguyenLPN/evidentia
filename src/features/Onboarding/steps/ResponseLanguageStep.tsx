'use client';

import { resolveChatUsageMode } from '@lobechat/types';
import { Flexbox, Select, Text } from '@lobehub/ui';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ChatUsageModePicker } from '@/features/ServiceModel/ChatUsageModePicker';
import { localeOptions } from '@/locales/resources';
import { useUserStore } from '@/store/user';

import { LobeMessage } from '../components/LobeMessage';
import { StepNavigation } from '../components/StepNavigation';

interface ResponseLanguageStepProps {
  onBack: () => void;
  onNext: () => Promise<void> | void;
}

const ResponseLanguageStep = memo<ResponseLanguageStepProps>(({ onBack, onNext }) => {
  const { t } = useTranslation(['onboarding', 'common', 'setting']);
  const setSettings = useUserStore((s) => s.setSettings);

  const [value, setValue] = useState(
    () => useUserStore.getState().settings?.general?.responseLanguage || 'auto',
  );
  const [chatUsageMode, setChatUsageMode] = useState(() =>
    resolveChatUsageMode(useUserStore.getState().settings?.general),
  );
  const [isNavigating, setIsNavigating] = useState(false);
  const [hasError, setHasError] = useState(false);
  const isNavigatingRef = useRef(false);

  const handleNext = useCallback(async () => {
    if (isNavigatingRef.current) return;
    isNavigatingRef.current = true;
    setIsNavigating(true);
    setHasError(false);
    try {
      // This write is the sole gate for the whole onboarding flow
      // (`commonStepsCompleted` keys off `responseLanguage`), so it must be able
      // to fail: on error reset the navigating lock so the user can retry
      // instead of being stuck with both buttons permanently disabled
      //
      await setSettings({
        general: { chatUsageMode, responseLanguage: value === 'auto' ? '' : value },
      });
      await onNext();
    } catch {
      setHasError(true);
      isNavigatingRef.current = false;
      setIsNavigating(false);
    }
  }, [chatUsageMode, value, setSettings, onNext]);

  const sentences = useMemo(
    () => [t('responseLanguage.title'), t('responseLanguage.title2'), t('responseLanguage.title3')],
    [t],
  );

  return (
    <Flexbox gap={16}>
      <LobeMessage sentences={sentences} />
      <Select
        showSearch
        disabled={isNavigating}
        size="large"
        style={{ fontSize: 20, fontWeight: 'bold', width: '100%' }}
        value={value}
        optionRender={(item) => (
          <Flexbox key={item.value}>
            <Text>{item.label}</Text>
            {item.value !== 'auto' && (
              <Text fontSize={12} type={'secondary'}>
                {t(`lang.${item.value}` as any, { ns: 'common' })}
              </Text>
            )}
          </Flexbox>
        )}
        options={[
          { label: t('settingCommon.responseLanguage.auto', { ns: 'setting' }), value: 'auto' },
          ...localeOptions,
        ]}
        onChange={setValue}
      />
      <Text style={{ fontSize: 12 }} type="secondary">
        {t('responseLanguage.hint')}
      </Text>
      <ChatUsageModePicker
        disabled={isNavigating}
        value={chatUsageMode}
        onChange={setChatUsageMode}
      />
      {hasError && (
        <Text role="alert" type="danger">
          {t('responseLanguage.saveFailed')}
        </Text>
      )}
      <StepNavigation saving={isNavigating} onBack={onBack} onNext={handleNext} />
    </Flexbox>
  );
});

ResponseLanguageStep.displayName = 'ResponseLanguageStep';

export { ResponseLanguageStep };
