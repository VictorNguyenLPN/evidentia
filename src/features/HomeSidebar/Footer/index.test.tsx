import type * as BusinessConst from '@lobechat/business-const';
import type * as LobechatConst from '@lobechat/const';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

const analyticsTrack = vi.fn();
const openUserGuideModal = vi.fn();

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'en-US' },
    t: (key: string) =>
      ({
        'changelog': 'Changelog',
        'about': 'About',
        'userGuide.title': 'User guide',
        'getApp': 'Get App',
        'plans.plan.pro.title': 'Pro',
        'profile.title': 'Profile',
        'signout': 'Sign Out',
        'userPanel.discord': 'Discord',
        'userPanel.docs': 'Docs',
        'userPanel.feedback': 'Feedback',
        'userPanel.help': 'Help',
        'userPanel.inviteFriend': 'Invite a friend',
        'userPanel.personalization': 'Personalization',
        'userPanel.setting': 'Settings',
        'userPanel.upgradePlan': 'Upgrade plan',
      })[key] || key,
  }),
}));

interface RenderFooterOptions {
  billboardItems?: unknown[];
  bugReportItem?: unknown;
  bugReportLab?: boolean;
  desktop?: boolean;
  discordUrl?: string;
  docsUrl?: string;
  enableBusinessFeatures?: boolean;
  githubUrl?: string;
  hideGitHub?: boolean;
  homeSidebar?: boolean;
  signedIn?: boolean;
}

let mockServerConfigState: Record<string, unknown>;
let mockUserState: Record<string, unknown>;

const renderFooter = async ({
  billboardItems = [],
  bugReportItem = null,
  bugReportLab = false,
  desktop = false,
  discordUrl = 'https://discord.gg/example',
  docsUrl = 'https://example.com/docs',
  enableBusinessFeatures = false,
  githubUrl = 'https://github.com/example/repo',
  homeSidebar = false,
  hideGitHub = true,
  signedIn = false,
}: RenderFooterOptions = {}) => {
  vi.resetModules();
  analyticsTrack.mockReset();
  openUserGuideModal.mockReset();
  vi.stubGlobal('localStorage', {
    getItem: vi.fn(() => null),
    removeItem: vi.fn(),
    setItem: vi.fn(),
  });

  mockServerConfigState = {
    enableBusinessFeatures,
  };
  mockUserState = {
    defaultSettings: {},
    isSignedIn: signedIn,
    preference: { lab: { enableTopicBugReport: bugReportLab } },
    settings: { general: {} },
    subscriptionPlan: 'pro',
    user: { fullName: 'Test Reader' },
  };

  vi.doMock('@lobechat/business-const', async (importOriginal) => {
    const actual = (await importOriginal()) as typeof BusinessConst;

    return {
      ...actual,
      SOCIAL_URL: {
        ...actual.SOCIAL_URL,
        discord: discordUrl,
      },
    };
  });
  vi.doMock('@/const/url', async (importOriginal) => {
    const actual = await importOriginal<Record<string, unknown>>();

    return {
      ...actual,
      DOCUMENTS_REFER_URL: docsUrl,
      GITHUB: githubUrl,
    };
  });
  vi.doMock('@lobechat/const', async (importOriginal) => {
    const actual = (await importOriginal()) as typeof LobechatConst;

    return {
      ...actual,
      isDesktop: desktop,
    };
  });
  function createAnalyticsApi() {
    return {
      analytics: { track: analyticsTrack },
    };
  }
  vi.doMock('@/libs/analytics/client', () => ({
    useAnalytics: createAnalyticsApi,
  }));
  vi.doMock('@/components/ChangelogModal', () => ({
    openChangelogModal: vi.fn(),
  }));
  vi.doMock('@/components/UserGuideModal', () => ({ openUserGuideModal }));
  vi.doMock('@/components/FeedbackModal', () => ({
    openFeedbackModal: vi.fn(),
  }));
  function provideBugReportItem() {
    return bugReportItem;
  }
  vi.doMock('@/business/client/hooks/useHelpMenuBugReportItem', () => ({
    useHelpMenuBugReportItem: provideBugReportItem,
  }));
  vi.doMock('@/features/Billboard', () => ({
    Billboard: () => null,
  }));
  vi.doMock('@/features/Billboard/MenuItems', () => ({
    useBillboardMenuItems: vi.fn(() => billboardItems),
  }));
  vi.doMock('@/features/NavPanel', () => ({
    useActiveNavKey: vi.fn(() => (homeSidebar ? 'home' : 'discover')),
  }));
  vi.doMock('@/features/User/UserPanel/ThemeButton', () => ({
    ThemeButton: () => null,
  }));
  vi.doMock('@/features/Workspace/WorkspaceLink', () => ({
    WorkspaceLink: ({ children, to }: { children: React.ReactNode; to: string }) => (
      <a href={to}>{children}</a>
    ),
  }));
  function createNavLayoutState() {
    return {
      bottomMenuItems: [],
      footer: {
        hideGitHub,
        layout: 'compact',
        showEvalEntry: false,
        showSettingsEntry: true,
      },
      topNavItems: [],
      userPanel: {
        showDataImporter: false,
        showMemory: true,
      },
    };
  }
  vi.doMock('@/hooks/useNavLayout', () => ({
    useNavLayout: createNavLayoutState,
  }));
  function selectFromServerConfigStore(selector: (state: Record<string, unknown>) => unknown) {
    return selector(mockServerConfigState);
  }
  vi.doMock('@/store/serverConfig', () => ({
    serverConfigSelectors: {
      enableBusinessFeatures: (s: Record<string, unknown>) => !!s.enableBusinessFeatures,
    },
    useServerConfigStore: selectFromServerConfigStore,
  }));
  function selectFromUserStore(selector: (state: Record<string, unknown>) => unknown) {
    return selector(mockUserState);
  }
  vi.doMock('@/store/user', () => ({
    useUserStore: selectFromUserStore,
  }));

  const { Footer } = await import('./index');

  render(
    <MemoryRouter initialEntries={['/']}>
      <Footer />
      <Routes>
        <Route element={<div />} path="/" />
        <Route element={<div>Onboarding route</div>} path="/onboarding" />
        <Route element={<div>Settings page</div>} path="/settings" />
        <Route element={<div>About settings page</div>} path="/settings/about" />
        <Route element={<div>Profile settings page</div>} path="/settings/profile" />
      </Routes>
    </MemoryRouter>,
  );
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.doUnmock('@lobechat/business-const');
  vi.doUnmock('@/const/url');
  vi.doUnmock('@lobechat/const');
  vi.doUnmock('@/libs/analytics/client');
  vi.doUnmock('@/components/ChangelogModal');
  vi.doUnmock('@/components/FeedbackModal');
  vi.doUnmock('@/components/UserGuideModal');
  vi.doUnmock('@/business/client/hooks/useHelpMenuBugReportItem');
  vi.doUnmock('@/features/Billboard');
  vi.doUnmock('@/features/Billboard/MenuItems');
  vi.doUnmock('@/features/NavPanel');
  vi.doUnmock('@/features/User/UserPanel/ThemeButton');
  vi.doUnmock('@/features/Workspace/WorkspaceLink');
  vi.doUnmock('@/hooks/useNavLayout');
  vi.doUnmock('@/store/serverConfig');
  vi.doUnmock('@/store/user');
});

describe('Footer settings entry', () => {
  // Settings is a frequent destination, so the compact footer gives it its own
  // icon instead of burying it in the Help menu. It opens the `/settings`
  // index, which lands on the current space's own settings (Workspace ›
  // General, or the personal space's first tab), not account settings.
  it('keeps the standalone Settings icon available before sign-in', async () => {
    const user = userEvent.setup();
    await renderFooter({ hideGitHub: false });

    expect(screen.getByRole('button', { name: 'Settings' }).closest('a')).toHaveAttribute(
      'href',
      '/settings',
    );

    await user.click(screen.getByRole('button', { name: 'Help' }));
    const menu = (await screen.findByText('Docs')).closest('[role="menu"]')!;

    expect(menu.textContent).not.toContain('Settings');
  }, 20000);
});

describe('Footer account menu', () => {
  it('opens About from the signed-in Help submenu and dismisses the menu', async () => {
    const user = userEvent.setup();
    await renderFooter({ signedIn: true });
    await user.click(screen.getByRole('button', { name: 'Test Reader Pro' }));
    (await screen.findByRole('menuitem', { name: 'Help' })).focus();
    await user.keyboard('{ArrowRight}');
    await user.click(await screen.findByRole('menuitem', { name: 'About' }));

    expect(await screen.findByText('About settings page')).toBeVisible();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  }, 20000);

  it('removes the account popup when navigating to Settings with an exit animation', async () => {
    const user = userEvent.setup();
    await renderFooter({ signedIn: true });

    await user.click(screen.getByRole('button', { name: 'Test Reader Pro' }));
    const menu = await screen.findByRole('menu');
    const exit = Promise.withResolvers<void>();
    Object.defineProperty(menu, 'getAnimations', {
      value: () => (menu.hasAttribute('data-ending-style') ? [{ finished: exit.promise }] : []),
    });

    await user.click(await screen.findByRole('menuitem', { name: 'Settings', exact: true }));

    expect(await screen.findByText('Settings page')).toBeVisible();
    expect(menu).not.toBeInTheDocument();
    exit.resolve();
  }, 20000);

  it.each([false, true])(
    'shows the account plan and opens Profile with business features set to %s',
    async (enableBusinessFeatures) => {
      const user = userEvent.setup();
      await renderFooter({ enableBusinessFeatures, signedIn: true });

      await user.click(screen.getByRole('button', { name: 'Test Reader Pro' }));

      expect(await screen.findByRole('menuitem', { name: 'Personalization' })).toBeVisible();
      expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeVisible();
      expect(screen.getByRole('menuitem', { name: 'Help' })).toBeVisible();
      expect(screen.getByRole('menuitem', { name: 'Sign Out' })).toBeVisible();
      expect(screen.queryAllByRole('menuitem', { name: 'Upgrade plan' })).toHaveLength(
        Number(enableBusinessFeatures),
      );

      await user.click(screen.getByRole('menuitem', { name: 'Profile', exact: true }));
      expect(await screen.findByText('Profile settings page')).toBeVisible();
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    },
    20000,
  );
});

describe('Footer help menu tracking', () => {
  it('opens the user guide from the help menu', async () => {
    const user = userEvent.setup();
    await renderFooter();
    await user.click(screen.getByRole('button', { name: 'Help' }));
    await user.click(await screen.findByRole('menuitem', { name: 'User guide' }));
    expect(openUserGuideModal).toHaveBeenCalledOnce();
  }, 20000);

  it.each([false, true])(
    'omits Get App from the help menu (desktop: %s)',
    async (desktop) => {
      const user = userEvent.setup();
      await renderFooter({ desktop, hideGitHub: false });

      await user.click(screen.getByRole('button', { name: 'Help' }));
      await screen.findByText('Changelog');

      expect(screen.queryByText('Get App')).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'GitHub' })).toBeInTheDocument();
      const openedCall = analyticsTrack.mock.calls.find(
        ([event]) => event?.name === 'home_footer_menu_opened',
      );
      expect(openedCall![0].properties.keys.split(',')).not.toContain('get-app');
    },
    20000,
  );

  it('tracks menu open with the visible item keys', async () => {
    const user = userEvent.setup();
    await renderFooter({ enableBusinessFeatures: true });

    await user.click(screen.getByRole('button', { name: 'Help' }));

    const openedCall = analyticsTrack.mock.calls.find(
      ([event]) => event?.name === 'home_footer_menu_opened',
    );
    expect(openedCall).toBeTruthy();
    expect((openedCall![0].properties.keys as string).split(',')).toContain('inviteFriend');
  }, 20000);

  it('tracks a unified click event when the invite friend entry is clicked', async () => {
    const user = userEvent.setup();
    await renderFooter({ enableBusinessFeatures: true });

    await user.click(screen.getByRole('button', { name: 'Help' }));
    await user.click(await screen.findByText('Invite a friend'));

    expect(analyticsTrack).toHaveBeenCalledWith({
      name: 'home_footer_menu_clicked',
      properties: { key: 'inviteFriend', spm: 'homepage.footer.inviteFriend.clicked' },
    });
  }, 20000);

  it('does not render the invite friend entry without business features', async () => {
    const user = userEvent.setup();
    await renderFooter({ enableBusinessFeatures: false });

    await user.click(screen.getByRole('button', { name: 'Help' }));

    expect(screen.queryByText('Invite a friend')).not.toBeInTheDocument();
  }, 20000);

  it('excludes billboard items from the opened keys to keep per-key CTR aligned', async () => {
    const user = userEvent.setup();
    await renderFooter({
      billboardItems: [{ key: 'billboard-promo', label: 'Promo', onClick: vi.fn() }],
      enableBusinessFeatures: true,
      homeSidebar: true,
    });

    await user.click(screen.getByRole('button', { name: 'Help' }));

    const openedCall = analyticsTrack.mock.calls.find(
      ([event]) => event?.name === 'home_footer_menu_opened',
    );
    const keys = (openedCall![0].properties.keys as string).split(',');
    // own items are tracked and reported as exposure...
    expect(keys).toContain('inviteFriend');
    // ...but billboard items (which emit their own billboard_* events) are not,
    // so their CTR denominator never gets an orphaned exposure.
    expect(keys).not.toContain('billboard-promo');
  }, 20000);

  it.each([
    ['shows', true],
    ['hides', false],
  ])(
    '%s the deployment bug report entry by the lab',
    async (_case, bugReportLab) => {
      const user = userEvent.setup();
      await renderFooter({
        bugReportItem: { key: 'reportBug', label: 'Report Bug', onClick: vi.fn() },
        bugReportLab,
      });

      await user.click(screen.getByRole('button', { name: 'Help' }));
      await screen.findByText('Feedback');

      expect(!!screen.queryByText('Report Bug')).toBe(bugReportLab);
    },
    20000,
  );

  it('groups help, product and community entries, each separated once', async () => {
    const user = userEvent.setup();
    await renderFooter({
      bugReportItem: { key: 'reportBug', label: 'Report Bug', onClick: vi.fn() },
      bugReportLab: true,
      enableBusinessFeatures: true,
      hideGitHub: false,
    });

    await user.click(screen.getByRole('button', { name: 'Help' }));
    const menu = (await screen.findByText('Docs')).closest('[role="menu"]')!;
    const sequence = [...menu.querySelectorAll('[role="menuitem"], [role="separator"]')].map(
      (node) => (node.getAttribute('role') === 'separator' ? '|' : node.textContent),
    );

    expect(sequence).toEqual([
      'Invite a friend',
      '|',
      'User guide',
      'Docs',
      'Report Bug',
      'Feedback',
      '|',
      'Changelog',
      'About',
      '|',
      'Discord',
      'GitHub',
    ]);
  }, 20000);

  it('omits Docs, Discord, and GitHub entries when external URLs are empty', async () => {
    const user = userEvent.setup();
    await renderFooter({ discordUrl: '', docsUrl: '', githubUrl: '', hideGitHub: false });

    await user.click(screen.getByRole('button', { name: 'Help' }));
    await screen.findByText('Feedback');

    expect(screen.queryByText('Docs')).not.toBeInTheDocument();
    expect(screen.queryByText('Discord')).not.toBeInTheDocument();
    expect(screen.queryByText('GitHub')).not.toBeInTheDocument();
  }, 20000);
});
