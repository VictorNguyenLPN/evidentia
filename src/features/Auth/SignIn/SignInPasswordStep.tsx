import { Button, Icon, InputPassword, Text } from '@lobehub/ui';
import { Form, type FormInstance } from '@lobehub/ui/form';
import { Lock } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { InlineErrorText } from '@/components/InlineErrorText';
import { AuthCard } from '@/features/AuthCard';

export interface SignInPasswordStepProps {
  email: string;
  forgotLoading: boolean;
  form: FormInstance<{ password: string }>;
  loading: boolean;
  onBackToEmail: () => void;
  onForgotPassword: () => Promise<void>;
  /** Why sending the password reset email failed, shown under the "Forgot password?" link */
  sendError?: string;
}

export const SignInPasswordStep = ({
  email,
  form,
  forgotLoading,
  loading,
  onBackToEmail,
  onForgotPassword,
  sendError,
}: SignInPasswordStepProps) => {
  const { t } = useTranslation('auth');
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    passwordInputRef.current?.focus();
  }, []);

  return (
    <AuthCard
      subtitle={email}
      title={t('betterAuth.signin.passwordStep.title')}
      footer={
        <Text align={'center'} fontSize={13} style={{ marginTop: 8 }} type={'secondary'}>
          <Button size="small" type="link" onClick={onBackToEmail}>
            {t('betterAuth.signin.backToEmail')}
          </Button>
        </Text>
      }
    >
      <Form form={form} gap={0} layout="vertical">
        <Form.Field
          label={t('betterAuth.signin.passwordPlaceholder')}
          name="password"
          style={{ gap: 6, paddingBlock: '0 24px' }}
          validate={(value: string) =>
            value ? undefined : t('betterAuth.errors.passwordRequired')
          }
        >
          <InputPassword
            autoComplete="current-password"
            prefix={<Icon icon={Lock} style={{ marginInline: 6 }} />}
            ref={passwordInputRef}
            size="large"
            style={{ padding: 6 }}
          />
        </Form.Field>
        <Button block htmlType="submit" loading={loading} size="large" type="primary">
          {t('betterAuth.signin.submit')}
        </Button>
      </Form>
      <Text align={'center'} fontSize={13} style={{ marginTop: 16 }} type={'secondary'}>
        <Button
          disabled={forgotLoading}
          loading={forgotLoading}
          size="small"
          type="link"
          onClick={onForgotPassword}
        >
          {t('betterAuth.signin.forgotPassword')}
        </Button>
      </Text>
      {sendError && <InlineErrorText style={{ marginTop: 12 }}>{sendError}</InlineErrorText>}
    </AuthCard>
  );
};
