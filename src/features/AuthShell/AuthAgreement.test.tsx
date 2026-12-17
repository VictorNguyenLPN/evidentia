import * as BaseUI from '@lobehub/ui';
import { useForm } from '@lobehub/ui/form';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SignInEmailStep } from '@/features/Auth/SignIn/SignInEmailStep';

import { AuthAgreement, useAuthAgreement } from './AuthAgreement';
import { AuthFooterLinks } from './AuthFooterLinks';

interface TransMockProps {
  components?: Record<string, ReactElement>;
  i18nKey: string;
}

vi.mock('react-i18next', async (importOriginal) => ({
  ...(await importOriginal()),
  Trans: ({ components, i18nKey }: TransMockProps) => (
    <>
      {i18nKey}
      {components?.terms}
      {components?.privacy}
    </>
  ),
}));

afterEach(() => {
  vi.doUnmock('@/const/url');
  vi.resetModules();
  vi.restoreAllMocks();
  localStorage.clear();
});

const expectLinksToOpenInNewTabs = () => {
  const links = screen.getAllByRole('link');

  expect(links).toHaveLength(2);
  for (const link of links) {
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  }
};

const configuredUrls = {
  PRIVACY_URL: 'https://example.com/privacy',
  TERMS_URL: 'https://example.com/terms',
};
const loadAgreementWithUrls = async (urls: { PRIVACY_URL: string; TERMS_URL: string }) => {
  vi.resetModules();
  vi.doMock('@/const/url', async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    ...urls,
  }));
  await import('@/const/url');
  const [{ default: BrandedAgreement }, { default: BrandedFooterLinks }] = await Promise.all([
    import('./AuthAgreement').then((m) => ({ default: m.AuthAgreement })),
    import('./AuthFooterLinks').then((m) => ({ default: m.AuthFooterLinks })),
  ]);
  const { useAuthAgreement: useConfiguredAgreement } = await import('./AuthAgreement');
  return { BrandedAgreement, BrandedFooterLinks, useConfiguredAgreement };
};

describe('AuthAgreement', () => {
  it('omits anchor links when terms and privacy URLs are empty', () => {
    render(<AuthAgreement />);

    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText('footer.agreement')).toBeNull();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('should keep the passive agreement visible and open its links in new tabs when configured', async () => {
    const { BrandedAgreement } = await loadAgreementWithUrls({
      PRIVACY_URL: 'https://example.com/privacy',
      TERMS_URL: 'https://example.com/terms',
    });
    render(<BrandedAgreement />);

    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByText('footer.agreement')).toBeTruthy();
    expectLinksToOpenInNewTabs();
  });

  it('should use the active agreement copy with the checkbox', async () => {
    const { BrandedAgreement } = await loadAgreementWithUrls({
      PRIVACY_URL: 'https://example.com/privacy',
      TERMS_URL: 'https://example.com/terms',
    });
    render(<BrandedAgreement checked={false} onChange={vi.fn()} />);

    expect(screen.getByRole('checkbox')).toBeTruthy();
    expect(screen.getByText('agreement.checkbox')).toBeTruthy();
    expectLinksToOpenInNewTabs();
  });
});

describe('SignInEmailStep', () => {
  it.each(['', 'invalid@', 'user@example.com'])(
    'should not validate or submit email %j when choosing OAuth',
    async (email) => {
      const onSubmit = vi.fn();
      const onSocialSignIn = vi.fn();
      const TestSignInEmailStep = () => {
        const form = useForm({ initialValues: { email }, onSubmit });

        return (
          <SignInEmailStep
            agreementChecked
            serverConfigInit
            continueWithAgreement={(next) => next()}
            form={form}
            isSocialOnly={false}
            loading={false}
            oAuthSSOProviders={['google']}
            setAgreementChecked={vi.fn()}
            socialLoading={null}
            onGoToSignup={vi.fn()}
            onResetEmail={vi.fn()}
            onSetPassword={vi.fn()}
            onSocialSignIn={onSocialSignIn}
          />
        );
      };

      render(<TestSignInEmailStep />);
      const input = screen.getByRole('textbox');
      await act(async () => {
        fireEvent.blur(input);
        fireEvent.click(screen.getByRole('button', { name: /Google/ }));
      });

      expect(onSocialSignIn).toHaveBeenCalledExactlyOnceWith('google');
      expect(onSubmit).not.toHaveBeenCalled();
      expect(input).not.toHaveAttribute('aria-invalid', 'true');

      fireEvent.click(screen.getByRole('button', { name: 'betterAuth.signin.nextStep' }));
      await waitFor(() => {
        if (email === 'user@example.com') {
          expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ email });
        } else {
          expect(input).toHaveAttribute('aria-invalid', 'true');
          expect(onSubmit).not.toHaveBeenCalled();
        }
      });
    },
  );

  it('should confirm the agreement before social sign-in', async () => {
    const { useConfiguredAgreement } = await loadAgreementWithUrls(configuredUrls);
    let confirmAgreement: (() => Promise<void>) | (() => void) | undefined;
    vi.spyOn(BaseUI, 'confirmModal').mockImplementation(({ onOk }) => {
      confirmAgreement = onOk;
      return { close: vi.fn(), destroy: vi.fn() };
    });
    const onSocialSignIn = vi.fn();

    const TestSignInEmailStep = () => {
      const form = useForm<{ email: string }>();
      const { agreementChecked, continueWithAgreement, setAgreementChecked } =
        useConfiguredAgreement();

      return (
        <SignInEmailStep
          disableEmailPassword
          serverConfigInit
          agreementChecked={agreementChecked}
          continueWithAgreement={continueWithAgreement}
          form={form}
          isSocialOnly={false}
          loading={false}
          oAuthSSOProviders={['google']}
          setAgreementChecked={setAgreementChecked}
          socialLoading={null}
          onGoToSignup={vi.fn()}
          onResetEmail={vi.fn()}
          onSetPassword={vi.fn()}
          onSocialSignIn={onSocialSignIn}
        />
      );
    };

    render(<TestSignInEmailStep />);
    fireEvent.click(screen.getByRole('button', { name: /Google/ }));

    expect(BaseUI.confirmModal).toHaveBeenCalledOnce();
    expect(onSocialSignIn).not.toHaveBeenCalled();

    await act(async () => {
      await confirmAgreement?.();
    });

    expect(onSocialSignIn).toHaveBeenCalledWith('google');
  });
});

describe('AuthFooterLinks', () => {
  it('renders nothing when terms and privacy URLs are empty', () => {
    const { container } = render(<AuthFooterLinks />);

    expect(container.firstChild).toBeNull();
  });

  it('should open its links in new tabs when configured', async () => {
    const { BrandedFooterLinks } = await loadAgreementWithUrls({
      PRIVACY_URL: 'https://example.com/privacy',
      TERMS_URL: 'https://example.com/terms',
    });
    render(<BrandedFooterLinks />);

    expectLinksToOpenInNewTabs();
  });
});

describe('useAuthAgreement', () => {
  it('continues without asking for consent when policy URLs are absent', () => {
    const confirm = vi.fn();
    const proceed = vi.fn();
    const { result } = renderHook(() => useAuthAgreement(confirm));
    act(() => result.current.continueWithAgreement(proceed));
    expect(proceed).toHaveBeenCalledOnce();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('should keep the agreement unchecked when confirmation is cancelled', async () => {
    const { useConfiguredAgreement } = await loadAgreementWithUrls(configuredUrls);
    const requestConfirmation = vi.fn();
    const continueAction = vi.fn();
    const { result } = renderHook(() => useConfiguredAgreement(requestConfirmation));

    act(() => {
      result.current.continueWithAgreement(continueAction);
    });

    expect(result.current.agreementChecked).toBe(false);
    expect(requestConfirmation).toHaveBeenCalledOnce();
    expect(continueAction).not.toHaveBeenCalled();
  });

  it('should check the agreement and reuse consent after confirmation', async () => {
    const { useConfiguredAgreement } = await loadAgreementWithUrls(configuredUrls);
    const requestConfirmation = vi.fn((onConfirm: () => void) => onConfirm());
    const continueAction = vi.fn();
    const { result } = renderHook(() => useConfiguredAgreement(requestConfirmation));

    act(() => {
      result.current.continueWithAgreement(continueAction);
    });

    expect(result.current.agreementChecked).toBe(true);

    act(() => {
      result.current.continueWithAgreement(continueAction);
    });

    expect(requestConfirmation).toHaveBeenCalledOnce();
    expect(continueAction).toHaveBeenCalledTimes(2);
  });

  it('should skip confirmation when the agreement is checked manually', async () => {
    const { useConfiguredAgreement } = await loadAgreementWithUrls(configuredUrls);
    const requestConfirmation = vi.fn();
    const continueAction = vi.fn();
    const { result } = renderHook(() => useConfiguredAgreement(requestConfirmation));

    act(() => {
      result.current.setAgreementChecked(true);
    });

    act(() => {
      result.current.continueWithAgreement(continueAction);
    });

    expect(requestConfirmation).not.toHaveBeenCalled();
    expect(continueAction).toHaveBeenCalledOnce();
  });

  it('should skip confirmation on later visits after consent was given once', async () => {
    const { useConfiguredAgreement } = await loadAgreementWithUrls(configuredUrls);
    const requestConfirmation = vi.fn((onConfirm: () => void) => onConfirm());
    const continueAction = vi.fn();
    const firstVisit = renderHook(() => useConfiguredAgreement(requestConfirmation));

    act(() => {
      firstVisit.result.current.continueWithAgreement(continueAction);
    });
    firstVisit.unmount();

    // A fresh hook instance simulates the user returning to the sign-in page.
    const secondVisit = renderHook(() => useConfiguredAgreement(requestConfirmation));

    expect(secondVisit.result.current.agreementChecked).toBe(true);

    act(() => {
      secondVisit.result.current.continueWithAgreement(continueAction);
    });

    expect(requestConfirmation).toHaveBeenCalledOnce();
    expect(continueAction).toHaveBeenCalledTimes(2);
  });

  it('should forget persisted consent once the agreement is unchecked', async () => {
    const { useConfiguredAgreement } = await loadAgreementWithUrls(configuredUrls);
    const requestConfirmation = vi.fn();
    const firstVisit = renderHook(() => useConfiguredAgreement(requestConfirmation));

    act(() => {
      firstVisit.result.current.setAgreementChecked(true);
    });
    act(() => {
      firstVisit.result.current.setAgreementChecked(false);
    });
    firstVisit.unmount();

    const secondVisit = renderHook(() => useConfiguredAgreement(requestConfirmation));

    expect(secondVisit.result.current.agreementChecked).toBe(false);
  });
});
