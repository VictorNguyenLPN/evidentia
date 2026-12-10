'use client';

import { cssVar, Flexbox, Icon, Input, Text } from '@lobehub/ui';
import { SignatureIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useUserStore } from '@/store/user';
import { userProfileSelectors } from '@/store/user/selectors';

import { LobeMessage } from '../components/LobeMessage';
import { StepNavigation } from '../components/StepNavigation';

interface FullNameStepProps {
  onBack: () => void;
  onNext: () => void;
}

export const FullNameStep = ({ onBack, onNext }: FullNameStepProps) => {
  const { t } = useTranslation('onboarding');
  const existingFullName = useUserStore(userProfileSelectors.fullName);
  const updateFullName = useUserStore((s) => s.updateFullName);

  const [value, setValue] = useState(existingFullName || '');
  const [saving, setSaving] = useState(false);
  const [hasError, setHasError] = useState(false);
  const submitting = useRef(false);
  const name = value.trim();

  const handleNext = async () => {
    if (submitting.current || !name) return;
    submitting.current = true;
    setSaving(true);
    setHasError(false);
    try {
      if (name !== existingFullName) await updateFullName(name);
      onNext();
    } catch {
      setHasError(true);
      setSaving(false);
      submitting.current = false;
    }
  };

  return (
    <Flexbox gap={16}>
      <LobeMessage sentences={[t('username.title'), t('username.title2'), t('username.title3')]} />
      <Input
        autoFocus
        disabled={saving}
        placeholder={t('username.placeholder')}
        size="large"
        style={{ paddingBlock: 8 }}
        styles={{ input: { fontSize: 28, fontWeight: 'bolder' } }}
        title={t('username.hint')}
        value={value}
        prefix={
          <Icon
            color={cssVar.colorTextDescription}
            icon={SignatureIcon}
            size={32}
            style={{ marginInline: 8 }}
          />
        }
        onChange={(event) => setValue(event.target.value)}
        onPressEnter={handleNext}
      />
      {hasError && (
        <Text role="alert" type="danger">
          {t('stepSaveFailed')}
        </Text>
      )}
      <StepNavigation nextDisabled={!name} saving={saving} onBack={onBack} onNext={handleNext} />
    </Flexbox>
  );
};
