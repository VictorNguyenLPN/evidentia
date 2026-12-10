'use client';

import { BRANDING_NAME } from '@lobechat/business-const';
import { DEFAULT_INBOX_TITLE } from '@lobechat/const';
import { type IconProps } from '@lobehub/ui';
import { Block, createStaticStyles, cssVar, Flexbox, Icon, Steps, Switch, Text } from '@lobehub/ui';
import { TypewriterEffect } from '@lobehub/ui/awesome';
import { LoadingDots } from '@lobehub/ui/chat';
import { BrainIcon, HeartHandshakeIcon, PencilRulerIcon, ShieldCheck } from 'lucide-react';
import { memo, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { ProductLogo } from '@/components/Branding';
import { PRIVACY_URL, TERMS_URL } from '@/const/url';
import { useUserStore } from '@/store/user';

import { StepNavigation } from '../components/StepNavigation';

// `&&` outranks base-ui's own vertical connector rule so the rail centres under the 32px icons.
const styles = createStaticStyles(({ css }) => ({
  steps: css`
    && > li > span[aria-hidden] {
      inset-block-start: 36px;
      inset-inline-start: 16px;
    }
  `,
}));

interface IconAvatarProps {
  icon: IconProps['icon'];
}

const IconAvatar = memo<IconAvatarProps>(({ icon }) => (
  <Block
    shadow
    align="center"
    height={32}
    justify="center"
    padding={4}
    variant="outlined"
    width={32}
  >
    <Icon color={cssVar.colorTextDescription} icon={icon} size={16} />
  </Block>
));

interface TelemetryStepProps {
  onNext: () => void;
}

const TelemetryStep = memo<TelemetryStepProps>(({ onNext }) => {
  const { t, i18n } = useTranslation('onboarding');
  const locale = i18n.language;
  const telemetry = useUserStore((s) => s.settings?.general?.telemetry);
  const [check, setCheck] = useState(telemetry ?? true);
  const [saving, setSaving] = useState(false);
  const [hasError, setHasError] = useState(false);
  const submitting = useRef(false);
  const updateGeneralConfig = useUserStore((s) => s.updateGeneralConfig);

  const handleNext = async () => {
    if (submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setHasError(false);
    try {
      await updateGeneralConfig({ telemetry: check });
      onNext();
    } catch {
      setHasError(true);
      setSaving(false);
      submitting.current = false;
    }
  };

  return (
    <Flexbox gap={16}>
      <ProductLogo size={64} />
      <Flexbox style={{ marginBottom: 16 }}>
        <Text as={'h1'} fontSize={28} weight={'bold'}>
          <TypewriterEffect
            cursorCharacter={<LoadingDots size={28} variant={'pulse'} />}
            cursorFade={false}
            deletePauseDuration={1000}
            deletingSpeed={32}
            hideCursorWhileTyping={'afterTyping'}
            key={locale}
            pauseDuration={16_000}
            typingSpeed={64}
            sentences={[
              t('telemetry.title', { name: DEFAULT_INBOX_TITLE }),
              t('telemetry.title2'),
              t('telemetry.title3'),
            ]}
          />
        </Text>
        <Text as={'p'}>{t('telemetry.desc')}</Text>
      </Flexbox>
      <Steps
        className={styles.steps}
        orientation={'vertical'}
        styles={{ indicator: { border: 'none', height: 32, width: 32 } }}
        items={[
          {
            description: (
              <Text as={'p'} color={cssVar.colorTextSecondary} style={{ marginBottom: 16 }}>
                {t('telemetry.rows.create.desc')}
              </Text>
            ),
            icon: <IconAvatar icon={PencilRulerIcon} />,
            title: (
              <Text as={'h2'} fontSize={16}>
                {t('telemetry.rows.create.title')}
              </Text>
            ),
          },
          {
            description: (
              <Text as={'p'} color={cssVar.colorTextSecondary} style={{ marginBottom: 16 }}>
                {t('telemetry.rows.collaborate.desc')}
              </Text>
            ),
            icon: <IconAvatar icon={HeartHandshakeIcon} />,
            title: (
              <Text as={'h2'} fontSize={16}>
                {t('telemetry.rows.collaborate.title')}
              </Text>
            ),
          },
          {
            description: (
              <Text as={'p'} color={cssVar.colorTextSecondary}>
                {t('telemetry.rows.evolve.desc')}
              </Text>
            ),
            icon: <IconAvatar icon={BrainIcon} />,
            title: (
              <Text as={'h2'} fontSize={16}>
                {t('telemetry.rows.evolve.title')}
              </Text>
            ),
          },
        ]}
      />
      <Flexbox gap={8}>
        <Text as={'p'} color={cssVar.colorTextSecondary}>
          {t('telemetry.rows.privacy.desc', { appName: BRANDING_NAME })}
        </Text>
        <Flexbox horizontal align="center" gap={8}>
          <Switch checked={check} disabled={saving} size={'small'} onChange={(v) => setCheck(v)} />
          <Text fontSize={12} type={check ? undefined : 'secondary'}>
            {t('telemetry.rows.privacy.title', { appName: BRANDING_NAME })}
          </Text>
        </Flexbox>
      </Flexbox>
      {check && (
        <Block horizontal align="flex-start" gap={8} variant={'borderless'}>
          <Icon
            icon={ShieldCheck}
            size={16}
            style={{ color: cssVar.colorSuccess, flexShrink: 0 }}
          />
          <Text fontSize={12} type="secondary">
            {/* New window: Desktop hands it to the system browser, Web keeps onboarding progress */}
            <Trans
              i18nKey={'telemetry.agreement'}
              ns={'onboarding'}
              components={{
                privacy: (
                  <a
                    href={PRIVACY_URL}
                    rel="noopener noreferrer"
                    style={{ color: 'inherit', cursor: 'pointer', textDecoration: 'underline' }}
                    target="_blank"
                  >
                    {t('telemetry.terms')}
                  </a>
                ),
                terms: (
                  <a
                    href={TERMS_URL}
                    rel="noopener noreferrer"
                    style={{ color: 'inherit', cursor: 'pointer', textDecoration: 'underline' }}
                    target="_blank"
                  >
                    {t('telemetry.privacy')}
                  </a>
                ),
              }}
            />
          </Text>
        </Block>
      )}
      {hasError && (
        <Text role="alert" type="danger">
          {t('stepSaveFailed')}
        </Text>
      )}
      <StepNavigation saving={saving} onNext={handleNext} />
    </Flexbox>
  );
});

TelemetryStep.displayName = 'TelemetryStep';

export { TelemetryStep };
