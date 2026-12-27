import { BRANDING_EMAIL, BRANDING_NAME, COPYRIGHT, SOCIAL_URL } from '@lobechat/business-const';
import { ActionIcon, Button, Divider, Flexbox, Icon } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';
import { parseCookie } from 'cookie';
import {
  ArrowRight,
  Bot,
  Database,
  FolderOpen,
  Menu,
  Search,
  SlidersHorizontal,
  Workflow,
  X,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useTranslation } from 'react-i18next';

import { LOBE_LOCALE_COOKIE } from '@/const/locale';
import { mailTo, PRIVACY_URL, TERMS_URL } from '@/const/url';
import { AuthLangButton } from '@/features/AuthShell/AuthLangButton';
import { AuthLocale } from '@/features/AuthShell/AuthLocale';
import { AuthThemeButton } from '@/features/AuthShell/AuthThemeButton';
import { AuthThemeLite } from '@/features/AuthShell/AuthThemeLite';
import { PRIVATE_RESOURCE_PATH, SHARED_LEGAL_PATH } from '@/features/ResourceLibraries/paths';
import { useIsDark } from '@/hooks/useIsDark';
import { NextThemeProvider } from '@/layout/GlobalProvider/NextThemeProvider';
import { normalizeLocale } from '@/locales/resources';

import { HeroLogo } from './HeroLogo';
import { TechnologyStack } from './TechnologyStack';

const appOrigin = 'https://app.evidentia.io.vn';
const chatUrl = appOrigin + '/';
const publicDocumentsUrl = appOrigin + SHARED_LEGAL_PATH;
const spacesUrl = appOrigin + PRIVATE_RESOURCE_PATH;

const navigation = [
  { href: '#about', title: 'official.navAbout' },
  { href: '#tools', title: 'official.navTools' },
  { href: '#stack', title: 'official.navStack' },
] as const;

const productLinks = [
  { href: chatUrl, title: 'navigation.chat' },
  { href: publicDocumentsUrl, title: 'navigation.sharedLegal' },
  { href: spacesUrl, title: 'navigation.privateLibrary' },
] as const;

const tools = [
  {
    description: 'official.toolAgent',
    href: chatUrl,
    icon: Bot,
    title: 'official.toolAgentTitle',
  },
  {
    description: 'official.toolHarness',
    href: null,
    icon: Workflow,
    title: 'official.toolHarnessTitle',
  },
  {
    description: 'official.toolLegalDatabase',
    href: publicDocumentsUrl,
    icon: Database,
    title: 'official.toolLegalDatabaseTitle',
  },
  {
    description: 'official.toolServiceModels',
    href: `${appOrigin}/settings/service-model`,
    icon: SlidersHorizontal,
    title: 'official.toolServiceModelsTitle',
  },
  {
    description: 'official.toolSpaces',
    href: spacesUrl,
    icon: FolderOpen,
    title: 'official.toolSpacesTitle',
  },
  {
    description: 'official.toolSearchCore',
    href: chatUrl,
    icon: Search,
    title: 'official.toolSearchCoreTitle',
  },
] as const;

const supportLinks = (
  [
    { href: mailTo(BRANDING_EMAIL.support), title: 'contact' },
    { href: TERMS_URL, title: 'terms' },
  ] as const
).filter(({ href }) => href);

const footerGroups = [
  { id: 'footer-product', links: productLinks, title: 'official.footerProduct' },
  {
    id: 'footer-support',
    links: [
      ...supportLinks,
      { href: PRIVACY_URL, title: 'official.footerPolicy' },
      { href: null, title: 'userGuide.title' },
    ],
    title: 'official.footerSupport',
  },
  {
    id: 'footer-others',
    links: [
      { href: null, title: 'official.footerPaper' },
      { href: 'https://huggingface.co/', title: 'official.footerHuggingFace' },
      { href: SOCIAL_URL.github, title: 'official.footerGitHub' },
    ],
    title: 'official.footerOthers',
  },
] as const;

const focusRing = stylex.create({
  link: {
    outlineColor: { ':focus-visible': cssVar.colorPrimary },
    outlineOffset: { ':focus-visible': 4 },
    outlineStyle: { ':focus-visible': 'solid' },
    outlineWidth: { ':focus-visible': 2 },
  },
});

const reducedMotion = '@media (prefers-reduced-motion: reduce)';
const showMobileMenu = stylex.keyframes({
  from: { clipPath: 'inset(0 0 100% 100%)', opacity: 0 },
  to: { clipPath: 'inset(0)', opacity: 1 },
});
const contentWidth = 'calc(100% - clamp(2.25rem, 10vw, 9rem))';

const styles = stylex.create({
  brand: {
    color: cssVar.colorText,
    fontSize: '1.125rem',
    fontWeight: 750,
    letterSpacing: '-0.035em',
    textDecoration: 'none',
    width: 'fit-content',
  },
  content: {
    marginInline: 'auto',
    maxWidth: '78rem',
    scrollMarginBlockStart: '1.5rem',
    width: contentWidth,
  },
  description: {
    color: cssVar.colorTextSecondary,
    display: { [media.tablet]: 'none' },
    fontSize: 'clamp(1rem, 1vw, 1.1875rem)',
    lineHeight: 1.65,
    marginBlockStart: '1rem',
    marginBlockEnd: '1.5rem',
    maxWidth: '37ch',
    textWrap: 'pretty',
  },
  footer: {
    backgroundColor: cssVar.colorBgContainer,
    borderBlockStartColor: cssVar.colorBorderSecondary,
    borderBlockStartStyle: 'solid',
    borderBlockStartWidth: 1,
    marginBlockStart: 'clamp(3rem, 7vw, 6rem)',
    paddingBlockStart: 'clamp(2.5rem, 6vw, 4.25rem)',
  },
  footerBottom: {
    alignItems: 'center',
    borderBlockStartColor: cssVar.colorBorderSecondary,
    borderBlockStartStyle: 'solid',
    borderBlockStartWidth: 1,
    color: cssVar.colorTextSecondary,
    display: 'flex',
    flexWrap: 'wrap',
    fontSize: '0.8125rem',
    rowGap: '0.625rem',
    columnGap: '1.5rem',
    justifyContent: 'space-between',
    marginBlockStart: 'clamp(1.75rem, 4vw, 3rem)',
    paddingBlock: '0.875rem',
  },
  footerCopy: {
    color: cssVar.colorTextSecondary,
    fontSize: '0.9375rem',
    lineHeight: 1.55,
    marginBlockStart: '0.5rem',
    marginBlockEnd: 0,
  },
  footerGroups: {
    display: 'grid',
    gap: '1rem',
    gridTemplateColumns: {
      default: 'repeat(3, minmax(0, 1fr))',
      [media.mobile]: 'repeat(2, minmax(0, 1fr))',
    },
  },
  footerLink: {
    alignItems: 'center',
    display: 'inline-flex',
    fontSize: '0.875rem',
    minHeight: '1.875rem',
  },
  footerLinkActive: {
    color: { 'default': cssVar.colorTextSecondary, ':hover': cssVar.colorText },
    textDecorationLine: { 'default': 'none', ':hover': 'underline' },
    textUnderlineOffset: '0.25em',
  },
  footerLinkPlaceholder: { color: cssVar.colorTextTertiary },
  footerList: {
    display: 'grid',
    gap: '0.125rem',
    listStyle: 'none',
    margin: 0,
    padding: 0,
  },
  footerMain: {
    display: 'grid',
    gap: 'clamp(1.5rem, 4vw, 3rem)',
    gridTemplateColumns: { default: '1fr 1.3fr', [media.tablet]: '1fr' },
  },
  footerTitle: {
    color: cssVar.colorText,
    fontSize: '0.875rem',
    fontWeight: 650,
    marginBlockStart: 0,
    marginBlockEnd: '0.375rem',
  },
  header: {
    backgroundColor: '#fff',
    // borderBlockEndColor: 'rgb(30 90 60 / 9%)',
    // borderBlockEndStyle: 'solid',
    // borderBlockEndWidth: 1,
  },
  headerAction: {
    display: { [media.tablet]: 'none' },
    justifySelf: 'end',
  },
  headerContent: {
    alignItems: 'center',
    display: 'grid',
    gap: { default: '1rem', [media.tablet]: '0.625rem' },
    gridTemplateColumns: { default: '1fr auto 1fr', [media.tablet]: '1fr auto' },
    minHeight: { default: '4.5rem', [media.tablet]: '4.25rem' },
    paddingBlock: { default: '0.875rem', [media.tablet]: '0.75rem' },
  },
  headerDark: {
    backgroundColor: '#171421',
    borderBlockEndColor: 'rgb(192 132 252 / 14%)',
  },
  hero: {
    backgroundColor: '#f5f3fb',
    backgroundImage:
      'linear-gradient(to top, transparent, rgb(255 255 255 / 76%) 67%, #fff 100%), radial-gradient(ellipse at 64% 100%, rgb(168 85 247 / 34%), transparent 59%), radial-gradient(ellipse at 100% 100%, rgb(249 115 22 / 34%), transparent 57%), radial-gradient(ellipse at 6% 100%, rgb(6 182 212 / 28%), transparent 59%)',
    scrollMarginBlockStart: 'var(--official-header-height, 0px)',
  },
  heroButtonIcon: {
    insetInlineEnd: { [media.tablet]: 'max(1.125rem, env(safe-area-inset-right, 0px))' },
    position: { [media.tablet]: 'absolute' },
  },
  heroContent: {
    alignContent: { [media.tablet]: 'center' },
    alignItems: 'center',
    display: 'grid',
    gap: { default: 'clamp(1rem, 3.5vw, 3rem)', [media.tablet]: 0 },
    gridTemplateColumns: {
      default: 'minmax(0, 0.88fr) minmax(0, 1.12fr)',
      [media.tablet]: 'minmax(0, 1fr)',
    },
    minHeight: 'calc(100dvh - var(--official-header-height, 0px))',
    paddingBlock: {
      default: 'clamp(1rem, 3dvh, 2.5rem)',
      [media.tablet]: '1rem clamp(1.25rem, 4dvh, 2.5rem)',
    },
    width: { default: contentWidth, [media.tablet]: '100%' },
  },
  heroCopy: {
    alignSelf: 'end',
    gridRow: { [media.tablet]: '2' },
    paddingBlockEnd: { default: 'clamp(0.5rem, 20dvh, 7.5rem)', [media.tablet]: 0 },
  },
  heroDark: {
    backgroundColor: '#12101c',
    backgroundImage:
      'linear-gradient(to top, transparent, rgb(23 20 33 / 76%) 67%, #171421 100%), radial-gradient(ellipse at 64% 100%, rgb(168 85 247 / 37%), transparent 59%), radial-gradient(ellipse at 100% 100%, rgb(249 115 22 / 24%), transparent 57%), radial-gradient(ellipse at 6% 100%, rgb(6 182 212 / 24%), transparent 59%)',
  },
  heroTitle: {
    color: cssVar.colorText,
    fontSize: 'clamp(2.3rem, 3vw, 4.35rem)',
    fontWeight: 500,
    letterSpacing: '0.01em',
    lineHeight: 1.06,
    margin: 0,
    paddingInline: { [media.tablet]: 'clamp(1.125rem, 5vw, 4.5rem)' },
    textAlign: { [media.tablet]: 'center' },
    textWrap: 'balance',
  },
  menuClose: { alignSelf: 'flex-end', padding: 0 },
  menuDialog: {
    animationDuration: '220ms',
    animationName: { default: showMobileMenu, [reducedMotion]: 'none' },
    animationTimingFunction: 'cubic-bezier(0.23, 1, 0.32, 1)',
    backgroundColor: { 'default': 'transparent', '::backdrop': 'transparent' },
    backgroundImage: `linear-gradient(to bottom left, ${cssVar.colorBgContainer} 42%, color-mix(in srgb, ${cssVar.colorBgContainer} 90%, transparent) 65%, color-mix(in srgb, ${cssVar.colorBgContainer} 52%, transparent) 84%, transparent 100%)`,
    borderWidth: 0,
    boxSizing: 'border-box',
    color: cssVar.colorText,
    height: '100dvh',
    inset: 0,
    margin: 0,
    maxHeight: 'none',
    maxWidth: 'none',
    overflowY: 'auto',
    overscrollBehavior: 'contain',
    paddingBlockEnd: 'max(1rem, env(safe-area-inset-bottom, 0px))',
    paddingBlockStart: 'calc(0.75rem + env(safe-area-inset-top, 0px))',
    paddingInlineEnd: 'max(1.125rem, env(safe-area-inset-right, 0px))',
    paddingInlineStart: 'max(1.125rem, env(safe-area-inset-left, 0px))',
    width: '100%',
  },
  menuLink: {
    alignItems: 'center',
    color: { 'default': cssVar.colorTextSecondary, ':hover': cssVar.colorText },
    display: 'flex',
    fontSize: 'clamp(1.25rem, 6vw, 1.875rem)',
    fontWeight: 600,
    justifyContent: 'flex-end',
    lineHeight: 1.3,
    minHeight: 44,
    textAlign: 'end',
    textDecoration: 'none',
    textWrap: 'balance',
  },
  menuNav: {
    alignSelf: 'flex-end',
    display: 'grid',
    marginBlockStart: 'clamp(0.75rem, 5dvh, 2.5rem)',
    width: 'min(100%, 19rem)',
  },
  menuTrigger: {
    display: { default: 'none', [media.tablet]: 'flex' },
    justifySelf: 'end',
    padding: 0,
  },
  mobilePlainButton: {
    backgroundColor: { ':hover': { [media.tablet]: 'transparent' } },
    backgroundImage: { ':hover': { [media.tablet]: 'none' } },
    color: {
      'default': { [media.tablet]: cssVar.colorTextSecondary },
      ':hover': { [media.tablet]: cssVar.colorText },
    },
  },
  mobilePrimaryButton: {
    backgroundColor: { ':hover': { [media.tablet]: cssVar.colorPrimary } },
    borderColor: { ':hover': { [media.tablet]: cssVar.colorPrimary } },
    color: {
      'default': {
        [media.tablet]: `color-mix(in srgb, ${cssVar.colorBgLayout} 90%, ${cssVar.colorPrimary})`,
      },
      ':hover': { [media.tablet]: cssVar.colorBgLayout },
    },
    display: { [media.tablet]: 'flex' },
    justifyContent: { [media.tablet]: 'center' },
    marginBlockStart: { [media.tablet]: '1.25rem' },
    marginInline: { [media.tablet]: 'auto' },
    paddingInline: { [media.tablet]: '3rem' },
    position: { [media.tablet]: 'relative' },
    textAlign: { [media.tablet]: 'center' },
    width: { [media.tablet]: contentWidth },
  },
  nav: {
    alignItems: 'center',
    display: { default: 'flex', [media.tablet]: 'none' },
    flexWrap: 'wrap',
    gap: 'clamp(1.125rem, 3.3vw, 2.75rem)',
    justifyContent: 'center',
  },
  navLink: {
    alignItems: 'center',
    color: { 'default': cssVar.colorTextSecondary, ':hover': cssVar.colorText },
    display: 'flex',
    fontSize: '0.875rem',
    fontWeight: 550,
    minHeight: '2.5rem',
    textDecoration: 'none',
    textUnderlineOffset: '0.25em',
    textDecorationLine: { ':hover': 'underline' },
  },
  page: {
    backgroundColor: cssVar.colorBgLayout,
    minHeight: '100dvh',
  },
  sectionTitle: {
    color: cssVar.colorText,
    fontSize: 'clamp(1.6rem, 3vw, 2.375rem)',
    fontWeight: 700,
    letterSpacing: '-0.04em',
    lineHeight: 1.2,
    marginBlockEnd: 'clamp(1.75rem, 3vw, 2.75rem)',
    marginBlockStart: 0,
    textWrap: 'balance',
  },
  tool: {
    alignContent: { [media.tablet]: 'start' },
    alignItems: { [media.tablet]: 'center' },
    borderRadius: 16,
    borderStyle: 'solid',
    borderWidth: 1,
    color: cssVar.colorText,
    columnGap: { [media.tablet]: '0.625rem' },
    display: { default: 'block', [media.tablet]: 'grid' },
    gridTemplateColumns: { [media.tablet]: 'auto minmax(0, 1fr)' },
    padding: 'clamp(1rem,3vw,1.5rem)',
    rowGap: { [media.tablet]: '0.5rem' },
  },
  toolDescription: {
    color: cssVar.colorTextSecondary,
    fontSize: '0.9375rem',
    gridColumn: { [media.tablet]: '1 / -1' },
    lineHeight: 1.55,
    margin: 0,
  },
  toolGrid: {
    display: 'grid',
    gap: '0.875rem',
    gridTemplateColumns: {
      default: 'repeat(3, minmax(0, 1fr))',
      [media.tablet]: 'repeat(2, minmax(0, 1fr))',
      [media.mobile]: '1fr',
    },
  },
  toolLink: {
    backgroundColor: { 'default': cssVar.colorBgContainer, ':hover': cssVar.colorBgElevated },
    borderColor: { 'default': cssVar.colorBorderSecondary, ':hover': cssVar.colorBorder },
    textDecoration: 'none',
  },
  toolStatic: {
    backgroundColor: cssVar.colorBgContainer,
    borderColor: cssVar.colorBorderSecondary,
  },
  toolTitle: {
    fontSize: '1.0625rem',
    fontWeight: 650,
    marginBlockStart: { default: '0.75rem', [media.tablet]: 0 },
    marginBlockEnd: { default: '0.375rem', [media.tablet]: 0 },
  },
  tools: { marginBlockStart: 'clamp(3rem, 8vw, 6.5rem)' },
});

const MobileNavigation = () => {
  const { t } = useTranslation('common');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const unlockScroll = useRef<() => void>(undefined);
  const [open, setOpen] = useState(false);

  const closeMenu = () => {
    // Restore scrolling before the link's native fragment navigation.
    unlockScroll.current?.();
    dialogRef.current?.close();
  };
  const dismissMenu = () => {
    closeMenu();
    triggerRef.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    unlockScroll.current = () => {
      root.style.overflow = previousOverflow;
      unlockScroll.current = undefined;
    };

    const desktop = matchMedia('(min-width: 768px)');
    const closeOnDesktop = () => {
      if (desktop.matches) dialogRef.current?.close();
    };
    desktop.addEventListener('change', closeOnDesktop);
    closeOnDesktop();

    return () => {
      unlockScroll.current?.();
      desktop.removeEventListener('change', closeOnDesktop);
    };
  }, [open]);

  return (
    <>
      <ActionIcon
        aria-controls="official-mobile-nav"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={t('official.openMenu')}
        icon={Menu}
        ref={triggerRef}
        size={{ blockSize: 24, size: 24 }}
        className={
          stylex.props(styles.menuTrigger, styles.mobilePlainButton, focusRing.link).className
        }
        onClick={() => {
          dialogRef.current?.showModal();
          setOpen(true);
        }}
      />
      <dialog
        aria-label={t('official.navigation')}
        id="official-mobile-nav"
        ref={dialogRef}
        onClose={() => setOpen(false)}
        onCancel={(event) => {
          event.preventDefault();
          dismissMenu();
        }}
        {...stylex.props(styles.menuDialog)}
      >
        <Flexbox>
          <ActionIcon
            aria-label={t('close')}
            icon={X}
            outdent="end"
            size={{ blockSize: 44, size: 24 }}
            className={
              stylex.props(styles.menuClose, styles.mobilePlainButton, focusRing.link).className
            }
            onClick={dismissMenu}
          />
          <nav aria-label={t('official.navigation')} {...stylex.props(styles.menuNav)}>
            {navigation.map(({ href, title }) => (
              <a
                href={href}
                key={href}
                onClick={closeMenu}
                {...stylex.props(styles.menuLink, focusRing.link)}
              >
                {t(title)}
              </a>
            ))}
          </nav>
        </Flexbox>
      </dialog>
    </>
  );
};

const Official = () => {
  const { t } = useTranslation('common');
  const dark = useIsDark();
  const pageRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const page = pageRef.current;
    const header = headerRef.current;
    if (!page || !header) return;

    const measureHeader = () => {
      page.style.setProperty(
        '--official-header-height',
        `${header.getBoundingClientRect().height}px`,
      );
    };
    measureHeader();
    const observer = new ResizeObserver(measureHeader);
    observer.observe(header, { box: 'border-box' });
    return () => observer.disconnect();
  }, []);

  return (
    <div {...stylex.props(styles.page)} ref={pageRef}>
      <header {...stylex.props(styles.header, dark && styles.headerDark)} ref={headerRef}>
        <div {...stylex.props(styles.content, styles.headerContent)}>
          <a href="#about" {...stylex.props(focusRing.link, styles.brand)}>
            {BRANDING_NAME}
          </a>
          <nav aria-label={t('official.navigation')} {...stylex.props(styles.nav)}>
            {navigation.map(({ href, title }) => (
              <a href={href} key={href} {...stylex.props(focusRing.link, styles.navLink)}>
                {t(title)}
              </a>
            ))}
          </nav>
          <Button
            className={stylex.props(styles.headerAction).className}
            href={chatUrl}
            variant="primary"
          >
            {t('official.chatNow')}
          </Button>
          <MobileNavigation />
        </div>
      </header>

      <main>
        <section
          aria-labelledby="official-title"
          id="about"
          {...stylex.props(styles.hero, dark && styles.heroDark)}
        >
          <div {...stylex.props(styles.content, styles.heroContent)}>
            <div {...stylex.props(styles.heroCopy)}>
              <h1 id="official-title" {...stylex.props(styles.heroTitle)}>
                {t('official.title')}
              </h1>
              <p {...stylex.props(styles.description)}>{t('official.description')}</p>
              <Button
                className={stylex.props(styles.mobilePrimaryButton).className}
                classNames={{ icon: stylex.props(styles.heroButtonIcon).className }}
                href={chatUrl}
                icon={ArrowRight}
                iconPosition="end"
                size="large"
                variant="primary"
              >
                {t('official.openChat')}
              </Button>
            </div>
            <HeroLogo />
          </div>
        </section>

        <section
          aria-labelledby="tools-title"
          id="tools"
          {...stylex.props(styles.content, styles.tools)}
        >
          <h2 id="tools-title" {...stylex.props(styles.sectionTitle)}>
            {t('official.toolsTitle')}
          </h2>
          <div {...stylex.props(styles.toolGrid)}>
            {tools.map(({ description, href, icon, title }) => {
              const content = (
                <>
                  <Icon aria-hidden icon={icon} size={22} />
                  <h3 {...stylex.props(styles.toolTitle)}>{t(title)}</h3>
                  <p {...stylex.props(styles.toolDescription)}>{t(description)}</p>
                </>
              );

              return href ? (
                <a
                  href={href}
                  key={title}
                  {...stylex.props(styles.tool, styles.toolLink, focusRing.link)}
                >
                  {content}
                </a>
              ) : (
                <article key={title} {...stylex.props(styles.tool, styles.toolStatic)}>
                  {content}
                </article>
              );
            })}
          </div>
        </section>

        <TechnologyStack
          className={stylex.props(styles.content, styles.tools).className}
          headingClassName={stylex.props(styles.sectionTitle).className}
        />
      </main>

      <footer {...stylex.props(styles.footer)}>
        <div {...stylex.props(styles.content)}>
          <div {...stylex.props(styles.footerMain)}>
            <div>
              <a href="#about" {...stylex.props(focusRing.link, styles.brand)}>
                {BRANDING_NAME}
              </a>
              <p {...stylex.props(styles.footerCopy)}>{t('official.footerDescription')}</p>
            </div>
            <div {...stylex.props(styles.footerGroups)}>
              {footerGroups.map(({ id, links, title }) => (
                <nav aria-labelledby={id} key={id}>
                  <h2 id={id} {...stylex.props(styles.footerTitle)}>
                    {t(title)}
                  </h2>
                  <ul {...stylex.props(styles.footerList)}>
                    {links.map(({ href, title }) => (
                      <li key={title}>
                        {href ? (
                          <a
                            href={href}
                            {...stylex.props(
                              focusRing.link,
                              styles.footerLink,
                              styles.footerLinkActive,
                            )}
                          >
                            {t(title)}
                          </a>
                        ) : (
                          <span
                            aria-disabled="true"
                            role="link"
                            {...stylex.props(styles.footerLink, styles.footerLinkPlaceholder)}
                          >
                            {t(title)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </nav>
              ))}
            </div>
          </div>
          <div {...stylex.props(styles.footerBottom)}>
            <Flexbox horizontal align="center" gap={8}>
              <AuthLangButton className={stylex.props(styles.mobilePlainButton).className} />
              <Divider orientation="vertical" style={{ height: 24 }} />
              <AuthThemeButton
                className={stylex.props(styles.mobilePlainButton).className}
                size={18}
              />
            </Flexbox>
            <span>{COPYRIGHT}</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

const locale = normalizeLocale(parseCookie(document.cookie)[LOBE_LOCALE_COOKIE] ?? 'vi-VN');
document.documentElement.lang = locale;

createRoot(document.getElementById('root')!).render(
  <NextThemeProvider>
    <AuthLocale defaultLang={locale}>
      <AuthThemeLite>
        <Official />
      </AuthThemeLite>
    </AuthLocale>
  </NextThemeProvider>,
);
