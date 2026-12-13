'use client';

import { BRANDING_EMAIL, BRANDING_NAME, SOCIAL_URL } from '@lobechat/business-const';
import { isDesktop } from '@lobechat/const';
import { Divider, Flexbox } from '@lobehub/ui';
import { Form } from '@lobehub/ui/form';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import { useTranslation } from 'react-i18next';

import { ABOUT, CHANGELOG_URL, PRIVACY_URL, TERMS_URL } from '@/const/url';

import { SkeletonBar } from '../../Bar';
import { SettingsFormSkeleton, SWITCH_CONTROL } from '../Section';
import { useSkeletonText } from '../useSkeletonText';
import type { SettingsTabSkeleton } from './types';

const socialCount = [SOCIAL_URL.github, ABOUT, SOCIAL_URL.discord, SOCIAL_URL.youtube].filter(
  Boolean,
).length;

const contactKeys = [
  BRANDING_EMAIL.support && 'mail.support',
  BRANDING_EMAIL.business && 'mail.business',
].filter(Boolean) as string[];

const legalKeys = [TERMS_URL && 'terms', PRIVACY_URL && 'privacy'].filter(Boolean) as string[];

const sectionTitle = {
  color: cssVar.colorTextSecondary,
  fontSize: 14,
  fontWeight: 'bold',
} as const;

/** A row of external links (contact / legal); the labels are static copy. */
const LinkRow = ({ keys }: { keys: string[] }) => {
  const common = useSkeletonText('common');
  return (
    <Flexbox horizontal align={'center'} gap={24} wrap={'wrap'}>
      {keys.map((key) => (
        <Flexbox horizontal align={'center'} gap={8} key={key}>
          {common(key, 56, 14)}
          <SkeletonBar height={14} width={14} />
        </Flexbox>
      ))}
    </Flexbox>
  );
};

/**
 * The "About" group (logo + inline version pill + subtitle, desktop update channel,
 * configured social cards, contact and legal links) above the single-row analytics group.
 */
const Body = () => {
  const { t, ready } = useTranslation('common');
  const setting = useSkeletonText('setting');
  const { t: tSetting, ready: settingReady } = useTranslation('setting');

  return (
    <>
      <Form.Group
        collapsible={false}
        style={{ maxWidth: '1024px', width: '100%' }}
        title={ready ? `${t('about')} ${BRANDING_NAME}` : <SkeletonBar height={18} width={104} />}
        variant={'filled'}
      >
        <Flexbox gap={20} paddingBlock={20} width={'100%'}>
          <Flexbox horizontal align={'center'} gap={16} justify={'space-between'} width={'100%'}>
            <Flexbox horizontal align={'center'} flex={1} gap={16} style={{ minWidth: 0 }}>
              <SkeletonBar height={64} radius={16} width={64} />
              <Flexbox align={'flex-start'} flex={1} gap={6} style={{ minWidth: 0 }}>
                <Flexbox horizontal align={'center'} gap={8}>
                  <div style={{ fontSize: 18, fontWeight: 'bolder' }}>{BRANDING_NAME}</div>
                  <SkeletonBar height={22} radius={6} width={52} />
                </Flexbox>
                <div style={{ maxWidth: 460, width: '100%' }}>
                  <SkeletonBar height={16} />
                </div>
              </Flexbox>
            </Flexbox>
            {(CHANGELOG_URL || isDesktop) && (
              <Flexbox horizontal gap={8}>
                {CHANGELOG_URL && <SkeletonBar height={32} radius={8} width={80} />}
                {isDesktop && <SkeletonBar height={32} radius={8} width={116} />}
              </Flexbox>
            )}
          </Flexbox>
          {isDesktop && (
            <Flexbox horizontal align={'center'} gap={16} justify={'space-between'} width={'100%'}>
              <Flexbox gap={4}>
                <div style={{ fontWeight: 500 }}>
                  {setting('tab.advanced.updateChannel.title', 96, 14)}
                </div>
                <div style={{ color: cssVar.colorTextSecondary, fontSize: 12 }}>
                  {setting('tab.advanced.updateChannel.desc', 360, 12)}
                </div>
              </Flexbox>
              <SkeletonBar height={32} radius={8} width={200} />
            </Flexbox>
          )}
          {socialCount > 0 && (
            <>
              <Divider style={{ marginBlock: 0 }} />
              <Flexbox horizontal data-testid="about-skeleton-social-links" gap={8} wrap="wrap">
                {Array.from({ length: socialCount }, (_, index) => (
                  <SkeletonBar height={34} key={index} radius={8} width={96} />
                ))}
              </Flexbox>
            </>
          )}
          {contactKeys.length > 0 && (
            <>
              <Divider style={{ marginBlock: 0 }} />
              <div style={sectionTitle}>
                {ready ? t('contact') : <SkeletonBar height={14} width={56} />}
              </div>
              <LinkRow keys={contactKeys} />
            </>
          )}
          {legalKeys.length > 0 && (
            <>
              <Divider style={{ marginBlock: 0 }} />
              <div style={sectionTitle}>
                {ready ? t('legal') : <SkeletonBar height={14} width={56} />}
              </div>
              <LinkRow keys={legalKeys} />
            </>
          )}
        </Flexbox>
      </Form.Group>
      <SettingsFormSkeleton
        groups={[
          {
            items: [
              {
                control: SWITCH_CONTROL,
                desc: settingReady ? (
                  tSetting('analytics.telemetry.desc', { appName: BRANDING_NAME })
                ) : (
                  <SkeletonBar height={12} width={220} />
                ),
                label: setting('analytics.telemetry.title', 112, 14),
                minWidth: undefined,
              },
            ],
            title: setting('analytics.title', 64),
          },
        ]}
      />
    </>
  );
};

const AboutSkeleton: SettingsTabSkeleton = { Body };

export { AboutSkeleton };
