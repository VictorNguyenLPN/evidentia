import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it } from 'vitest';

import { VerifyEmailPage } from './index';

it('offers a route back to sign-in when a verification link is missing the email address', () => {
  render(
    <MemoryRouter initialEntries={['/verify-email?callbackUrl=%2Fpublic-documents']}>
      <VerifyEmailPage />
    </MemoryRouter>,
  );

  expect(screen.getByText('betterAuth.verifyEmail.resend.missingEmail')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'betterAuth.verifyEmail.resend.button' })).toBeNull();
  expect(screen.getByRole('link', { name: 'betterAuth.verifyEmail.backToSignIn' })).toHaveAttribute(
    'href',
    '/signin?callbackUrl=%2Fpublic-documents',
  );
});
