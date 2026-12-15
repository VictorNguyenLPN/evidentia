import { AES_GCM_URL, BASE_PROVIDER_DOC_URL, FORM_STYLE } from '@lobechat/const';
import { Center, Flexbox, Icon, stopPropagation, Tooltip } from '@lobehub/ui';
import { Form, type FormProps } from '@lobehub/ui/form';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';
import { LockIcon } from 'lucide-react';
import type { PropsWithChildren } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import urlJoin from 'url-join';

import { sx } from '@/styles/sx';

const styles = stylex.create({
  encryption: {
    width: '100%',
    fontSize: '12px',
    color: cssVar.colorTextSecondary,
    textAlign: 'center',
    opacity: { 'default': 0.66, ':hover': 1 },
    transition: `opacity 0.2s ${cssVar.motionEaseInOut}`,
  },
  form: {
    width: { default: null, [media.sm]: '100%' },
    minWidth: { default: null, [media.sm]: 'unset !important' },
  },
  help: {
    borderRadius: '50%',
    fontSize: '12px',
    fontWeight: 500,
    color: { 'default': cssVar.colorTextDescription, ':hover': cssVar.colorText },
    backgroundColor: { 'default': cssVar.colorFillTertiary, ':hover': cssVar.colorFill },
    backgroundImage: 'none',
  },
});

export const ProviderConfigForm = ({ className, ...props }: FormProps) => (
  <Form {...sx(styles.form, className)} variant="borderless" {...FORM_STYLE} {...props} />
);

export const ProviderConfigTitle = ({
  children,
  muted,
}: PropsWithChildren<{ muted?: boolean }>) => (
  <Flexbox
    horizontal
    align="center"
    gap={4}
    style={{
      height: 24,
      maxHeight: 24,
      ...(muted && { filter: 'grayscale(100%)', opacity: 0.66 }),
    }}
  >
    {children}
  </Flexbox>
);

export const ProviderConfigHelp = ({ provider }: { provider: string }) => {
  const { t } = useTranslation('modelProvider');
  const label = t('providerModels.config.helpDoc');
  return (
    <Tooltip title={label}>
      <a
        aria-label={label}
        href={urlJoin(BASE_PROVIDER_DOC_URL, provider)}
        rel="noreferrer"
        target="_blank"
        onClick={stopPropagation}
      >
        <Center className={stylex.props(styles.help).className} height={20} width={20}>
          ?
        </Center>
      </a>
    </Tooltip>
  );
};

export const ProviderEncryptionNote = ({ personal }: { personal?: boolean }) => (
  <div {...stylex.props(styles.encryption)}>
    <Icon icon={LockIcon} style={{ marginRight: 4 }} />
    <Trans
      i18nKey={personal ? 'personalChatApi.encryption' : 'providerModels.config.aesGcm'}
      ns={personal ? 'setting' : 'modelProvider'}
      components={[
        <span key="0" />,
        <a
          href={AES_GCM_URL}
          key="1"
          rel="noreferrer"
          style={{ marginInline: 4 }}
          target="_blank"
        />,
      ]}
    />
  </div>
);
