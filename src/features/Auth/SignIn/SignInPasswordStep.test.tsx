import { useForm } from '@lobehub/ui/form';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { SignInPasswordStep } from './SignInPasswordStep';

it('disables the reset action while it is pending and lets the user retry', async () => {
  const resetPassword = vi.fn().mockResolvedValue(undefined);
  const PasswordStep = ({ pending }: { pending: boolean }) => {
    const form = useForm<{ password: string }>();
    return (
      <SignInPasswordStep
        email="reader@example.com"
        forgotLoading={pending}
        form={form}
        loading={false}
        onBackToEmail={vi.fn()}
        onForgotPassword={resetPassword}
      />
    );
  };
  const user = userEvent.setup();
  const { rerender } = render(<PasswordStep pending />);
  const action = () => screen.getByRole('button', { name: 'betterAuth.signin.forgotPassword' });

  expect(action()).toBeDisabled();
  await user.click(action());
  expect(resetPassword).not.toHaveBeenCalled();

  rerender(<PasswordStep pending={false} />);
  action().focus();
  await user.keyboard('{Enter}');
  expect(resetPassword).toHaveBeenCalledOnce();
});
