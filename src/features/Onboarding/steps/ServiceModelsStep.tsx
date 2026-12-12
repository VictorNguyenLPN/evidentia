import { getServiceModelRecommendation, getServiceModelSelection } from '@lobechat/const';
import { EVIDENTIA_SERVICE_MODEL_ROLES, type ServiceModelSelection } from '@lobechat/types';
import { Flexbox, Text } from '@lobehub/ui';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { RoleModelPicker } from '@/features/ServiceModel/RoleModelPicker';
import { useUserStore } from '@/store/user';

import { LobeMessage } from '../components/LobeMessage';
import { StepNavigation } from '../components/StepNavigation';

interface ServiceModelsStepProps {
  draft?: ServiceModelSelection;
  onBack: (choices: ServiceModelSelection) => void;
  onComplete: () => Promise<void>;
}

export const ServiceModelsStep = ({ draft, onBack, onComplete }: ServiceModelsStepProps) => {
  const { t } = useTranslation('setting');
  const update = useUserStore((s) => s.updateServiceModelRoles);
  const existing = useUserStore((s) => s.settings.systemAgent?.roles);
  const recommendations = useUserStore((s) => s.userState?.serviceModelRecommendations);
  const [selections, setSelections] = useState<ServiceModelSelection>(() => {
    if (draft) return draft;
    const choices: ServiceModelSelection = {};
    for (const role of EVIDENTIA_SERVICE_MODEL_ROLES) {
      const choice = getServiceModelSelection(role, { systemAgent: { roles: existing } });
      choices[role] =
        choice?.model && choice.provider
          ? { model: choice.model, provider: choice.provider }
          : null;
    }
    return choices;
  });
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const submitting = useRef(false);

  const finish = async () => {
    if (submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setFailed(false);
    try {
      await update(selections, 'personal');
      await onComplete();
    } catch {
      setFailed(true);
      setSaving(false);
      submitting.current = false;
    }
  };

  return (
    <Flexbox gap={20}>
      <LobeMessage disableTypewriter sentences={[t('serviceModel.onboarding.title')]} />
      {EVIDENTIA_SERVICE_MODEL_ROLES.map((role) => (
        <Flexbox gap={8} key={role}>
          <Flexbox gap={4}>
            <Text as="h2" fontSize={16} weight="bold">
              {t(`serviceModel.role.${role}.title`)}
            </Text>
            <Text type="secondary">{t(`serviceModel.role.${role}.desc`)}</Text>
          </Flexbox>
          <RoleModelPicker
            disabled={saving}
            role={role}
            showRecommendation={false}
            value={selections[role] ?? getServiceModelRecommendation(role, recommendations)}
            onChange={(choice) => setSelections((previous) => ({ ...previous, [role]: choice }))}
          />
        </Flexbox>
      ))}
      {failed && (
        <Text role="alert" type="danger">
          {t('serviceModel.onboarding.error')}
        </Text>
      )}
      <StepNavigation saving={saving} onBack={() => onBack(selections)} onNext={finish} />
    </Flexbox>
  );
};
