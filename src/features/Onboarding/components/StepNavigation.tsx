import { Button, Flexbox } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';

interface StepNavigationProps {
  nextDisabled?: boolean;
  onBack?: () => void;
  onNext: () => void;
  saving?: boolean;
}

export const StepNavigation = ({ nextDisabled, onBack, onNext, saving }: StepNavigationProps) => {
  const { t } = useTranslation('onboarding');

  return (
    <Flexbox horizontal align="center" gap={12} justify="space-between">
      <Button disabled={!onBack || saving} size="large" onClick={onBack}>
        {t('previous')}
      </Button>
      <Button
        disabled={nextDisabled || saving}
        loading={saving}
        size="large"
        type="primary"
        onClick={onNext}
      >
        {t('next')}
      </Button>
    </Flexbox>
  );
};
