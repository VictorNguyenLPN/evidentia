import { BRANDING_EMAIL, BRANDING_NAME, COPYRIGHT } from '@lobechat/business-const';
import { Button, Divider, Flexbox, Icon } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';
import { parseCookie } from 'cookie';
import {
  ArrowRight,
  BookOpen,
  FileDown,
  FilePenLine,
  FileUp,
  FolderKanban,
  FolderOpen,
  MessageCircle,
  Settings2,
  Share2,
} from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { useTranslation } from 'react-i18next';

import { LOBE_LOCALE_COOKIE } from '@/const/locale';
import { mailTo, PRIVACY_URL, TERMS_URL } from '@/const/url';
import { AuthLangButton } from '@/features/AuthShell/AuthLangButton';
import { AuthLocale } from '@/features/AuthShell/AuthLocale';
import { AuthThemeButton } from '@/features/AuthShell/AuthThemeButton';
import { AuthThemeLite } from '@/features/AuthShell/AuthThemeLite';
import {
  driveCategoryPath,
  PRIVATE_RESOURCE_PATH,
  SHARED_LEGAL_PATH,
} from '@/features/ResourceLibraries/paths';
import { useIsDark } from '@/hooks/useIsDark';
import { NextThemeProvider } from '@/layout/GlobalProvider/NextThemeProvider';
import { normalizeLocale } from '@/locales/resources';
import { FilesTabs } from '@/types/files';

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
  {
    description: 'official.toolChat',
    href: chatUrl,
    icon: MessageCircle,
    title: 'navigation.chat',
  },
  {
    description: 'official.toolDocuments',
    href: publicDocumentsUrl,
    icon: BookOpen,
    title: 'navigation.sharedLegal',
  },
  {
    description: 'official.toolSpaces',
    href: spacesUrl,
    icon: FolderOpen,
    title: 'navigation.privateLibrary',
  },
] as const;

const tools = [
  ...productLinks,
  {
    description: 'official.toolProjects',
    href: chatUrl,
    icon: FolderKanban,
    title: 'official.toolProjectsTitle',
  },
  {
    description: 'official.toolExport',
    href: `${publicDocumentsUrl}?view=list`,
    icon: FileDown,
    title: 'official.toolExportTitle',
  },
  {
    description: 'official.toolNotes',
    href: appOrigin + driveCategoryPath(FilesTabs.Pages),
    icon: FilePenLine,
    title: 'official.toolNotesTitle',
  },
  {
    description: 'official.toolUploads',
    href: appOrigin + driveCategoryPath(FilesTabs.Documents),
    icon: FileUp,
    title: 'official.toolUploadsTitle',
  },
  {
    description: 'official.toolShared',
    href: `${spacesUrl}?view=shared`,
    icon: Share2,
    title: 'official.toolSharedTitle',
  },
  {
    description: 'official.toolModels',
    href: `${appOrigin}/settings/service-model`,
    icon: Settings2,
    title: 'official.toolModelsTitle',
  },
] as const;

const supportLinks = (
  [
    { href: mailTo(BRANDING_EMAIL.support), title: 'contact' },
    { href: TERMS_URL, title: 'terms' },
    { href: PRIVACY_URL, title: 'privacy' },
  ] as const
).filter(({ href }) => href);

const focusRing = stylex.create({
  link: {
    outlineColor: { ':focus-visible': cssVar.colorPrimary },
    outlineOffset: { ':focus-visible': 4 },
    outlineStyle: { ':focus-visible': 'solid' },
    outlineWidth: { ':focus-visible': 2 },
  },
});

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
    width: 'calc(100% - clamp(2.25rem, 10vw, 9rem))',
  },
  description: {
    color: cssVar.colorTextSecondary,
    fontSize: { default: 'clamp(1rem, 1vw, 1.1875rem)', [media.mobile]: '1rem' },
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
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  },
  footerLink: {
    alignItems: 'center',
    color: { 'default': cssVar.colorTextSecondary, ':hover': cssVar.colorText },
    display: 'inline-flex',
    fontSize: '0.875rem',
    minHeight: '1.875rem',
    textDecorationLine: { 'default': 'none', ':hover': 'underline' },
    textUnderlineOffset: '0.25em',
  },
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
    gridTemplateColumns: { default: '1.2fr 1fr', [media.tablet]: '1fr' },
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
  headerAction: { justifySelf: 'end' },
  headerContent: {
    alignItems: 'center',
    display: 'grid',
    gap: { default: '1rem', [media.tablet]: '0.625rem' },
    gridTemplateColumns: { default: '1fr auto 1fr', [media.tablet]: '1fr auto' },
    minHeight: '4.5rem',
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
  heroContent: {
    alignItems: 'center',
    display: 'grid',
    gap: { default: 'clamp(1rem, 3.5vw, 3rem)', [media.tablet]: 0 },
    gridTemplateColumns: {
      default: 'minmax(0, 0.88fr) minmax(0, 1.12fr)',
      [media.tablet]: 'minmax(0, 1fr)',
    },
    gridTemplateRows: { [media.tablet]: '1fr auto' },
    minHeight: 'calc(100dvh - var(--official-header-height, 0px))',
    paddingBlock: {
      default: 'clamp(1rem, 3dvh, 2.5rem)',
      [media.tablet]: '1rem clamp(1.25rem, 4dvh, 2.5rem)',
    },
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
    textWrap: 'balance',
  },
  nav: {
    alignItems: 'center',
    display: 'flex',
    flexWrap: 'wrap',
    gap: { default: 'clamp(1.125rem, 3.3vw, 2.75rem)', [media.tablet]: '0.875rem' },
    gridColumn: { default: 'auto', [media.tablet]: '1 / -1' },
    gridRow: { default: 'auto', [media.tablet]: '2' },
    justifyContent: { default: 'center', [media.tablet]: 'flex-start' },
  },
  navLink: {
    alignItems: 'center',
    color: { 'default': cssVar.colorTextSecondary, ':hover': cssVar.colorText },
    display: 'flex',
    fontSize: '0.875rem',
    fontWeight: 550,
    minHeight: { default: '2.5rem', [media.tablet]: '2.25rem' },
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
    backgroundColor: { 'default': cssVar.colorBgContainer, ':hover': cssVar.colorBgElevated },
    borderColor: { 'default': cssVar.colorBorderSecondary, ':hover': cssVar.colorBorder },
    borderRadius: 16,
    borderStyle: 'solid',
    borderWidth: 1,
    color: cssVar.colorText,
    display: 'block',
    padding: 'clamp(1rem,3vw,1.5rem)',
    textDecoration: 'none',
  },
  toolDescription: {
    color: cssVar.colorTextSecondary,
    fontSize: '0.9375rem',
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
  toolTitle: {
    fontSize: '1.0625rem',
    fontWeight: 650,
    marginBlockStart: '0.75rem',
    marginBlockEnd: '0.375rem',
  },
  tools: { marginBlockStart: 'clamp(3rem, 8vw, 6.5rem)' },
});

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
            {tools.map(({ description, href, icon, title }) => (
              <a href={href} key={title} {...stylex.props(focusRing.link, styles.tool)}>
                <Icon aria-hidden icon={icon} size={22} />
                <h3 {...stylex.props(styles.toolTitle)}>{t(title)}</h3>
                <p {...stylex.props(styles.toolDescription)}>{t(description)}</p>
              </a>
            ))}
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
              <nav aria-labelledby="footer-product">
                <h2 id="footer-product" {...stylex.props(styles.footerTitle)}>
                  {t('official.footerProduct')}
                </h2>
                <ul {...stylex.props(styles.footerList)}>
                  {productLinks.map(({ href, title }) => (
                    <li key={href}>
                      <a href={href} {...stylex.props(focusRing.link, styles.footerLink)}>
                        {t(title)}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
              <nav aria-labelledby="footer-support">
                <h2 id="footer-support" {...stylex.props(styles.footerTitle)}>
                  {t('official.footerSupport')}
                </h2>
                <ul {...stylex.props(styles.footerList)}>
                  {supportLinks.map(({ href, title }) => (
                    <li key={title}>
                      <a href={href} {...stylex.props(focusRing.link, styles.footerLink)}>
                        {t(title)}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            </div>
          </div>
          <div {...stylex.props(styles.footerBottom)}>
            <Flexbox horizontal align="center" gap={8}>
              <AuthLangButton />
              <Divider orientation="vertical" style={{ height: 24 }} />
              <AuthThemeButton size={18} />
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
