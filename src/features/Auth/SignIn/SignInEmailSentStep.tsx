import { Block, Button, Flexbox, Icon, Text } from '@lobehub/ui';
import { MailCheck, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { InlineErrorText } from '@/components/InlineErrorText';
import { AuthCard } from '@/features/AuthCard';

export type SentEmailType = 'magicLink' | 'resetPassword';

export interface SignInEmailSentStepProps {
  email: string;
  onBack: () => void;
  onResend: () => Promise<void>;
  /** Why the last resend failed, shown right under the Resend button */
  sendError?: string;
  sending: boolean;
  type: SentEmailType;
}

export const SignInEmailSentStep = ({
  email,
  onBack,
  onResend,
  sendError,
  sending,
  type,
}: SignInEmailSentStepProps) => {
  const { t } = useTranslation('auth');

  const description =
    type === 'magicLink'
      ? t('betterAuth.signin.emailSent.magicLinkDescription', { email })
      : t('betterAuth.signin.emailSent.resetPasswordDescription', { email });

  return (
    <AuthCard
      subtitle={description}
      title={t('betterAuth.signin.emailSent.title')}
      footer={
        <Text align={'center'} fontSize={13} style={{ marginTop: 16 }} type={'secondary'}>
          <Button size="small" type="link" onClick={onBack}>
            {t('betterAuth.signin.emailSent.changeEmail')}
          </Button>
        </Text>
      }
    >
      <Flexbox gap={16}>
        <Block horizontal align={'center'} gap={12} padding={16}>
          <Icon icon={MailCheck} size={20} />
          <Text type={'secondary'}>{t('betterAuth.signin.emailSent.checkSpam')}</Text>
        </Block>
        <Button
          block
          disabled={sending}
          icon={<Icon icon={RefreshCw} size={16} />}
          loading={sending}
          size="large"
          onClick={onResend}
        >
          {t('betterAuth.signin.emailSent.resend')}
        </Button>
        {sendError && <InlineErrorText>{sendError}</InlineErrorText>}
      </Flexbox>
    </AuthCard>
  );
};
