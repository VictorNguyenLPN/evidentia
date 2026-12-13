'use client';

import { isDesktop } from '@lobechat/const';
import { Flexbox } from '@lobehub/ui';

import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';

import { SkeletonBar } from '../../Bar';
import { SettingsFormSkeleton, SWITCH_CONTROL } from '../Section';
import { useSkeletonText } from '../useSkeletonText';
import type { SettingsTabSkeleton } from './types';

const LANGUAGE_SELECT = (
  <Flexbox horizontal justify={'flex-end'} width={'100%'}>
    <SkeletonBar height={32} width={'min(100%, 240px)'} />
  </Flexbox>
);

/** General: theme picker, language, motion and density. */
export const CommonSectionSkeleton = () => {
  const text = useSkeletonText('setting');
  const mobile = useIsMobileWeb();

  return (
    <SettingsFormSkeleton
      groups={[
        {
          items: [
            {
              control: mobile ? { height: 44, width: 128 } : { height: 86, radius: 8, width: 332 },
              label: text('settingCommon.themeMode.title', 32, 14),
              minWidth: undefined,
            },
            { control: LANGUAGE_SELECT, label: text('settingCommon.lang.title', 32, 14) },
            {
              control: { height: 38, radius: 8, width: 230 },
              label: text('settingAppearance.animationMode.title', 64, 14),
              minWidth: undefined,
            },
            ...(mobile
              ? []
              : [
                  {
                    control: { height: 38, radius: 8, width: 165 },
                    label: text('settingAppearance.density.title', 64, 14),
                    minWidth: undefined,
                  },
                ]),
          ],
          title: text('settingCommon.title', 72),
        },
      ]}
    />
  );
};

/** Theme: primary and neutral swatches, followed by the desktop preview. */
export const AppearanceSectionSkeleton = () => {
  const text = useSkeletonText('setting');
  const mobile = useIsMobileWeb();

  return (
    <SettingsFormSkeleton
      groups={[
        {
          items: [
            {
              control: { height: 24, radius: 12, width: 425 },
              label: text('settingAppearance.primaryColor.title', 48, 14),
              minWidth: undefined,
            },
            {
              control: { height: 24, radius: 12, width: 174 },
              label: text('settingAppearance.neutralColor.title', 48, 14),
              minWidth: undefined,
            },
            ...(mobile
              ? []
              : [
                  {
                    control: { height: 200, radius: 8, width: 332 },
                    label: text('settingAppearance.preview.title', 48, 14),
                    minWidth: undefined,
                  },
                ]),
          ],
          title: text('settingAppearance.title', 72),
        },
      ]}
    />
  );
};

/** Electron only: the tray-icon switch. */
const DesktopSectionSkeleton = () => {
  const text = useSkeletonText('setting');
  if (!isDesktop) return null;

  return (
    <SettingsFormSkeleton
      groups={[
        {
          items: [
            {
              control: SWITCH_CONTROL,
              label: text('settingAppearance.appTray.title', 96, 14),
              minWidth: undefined,
            },
          ],
          title: text('settingAppearance.desktop.title', 48),
        },
      ]}
    />
  );
};

/** Fonts: the four font-stack rows (Electron only) and antialiasing. */
export const FontSectionSkeleton = () => {
  const text = useSkeletonText('setting');
  const fontRow = (key: string) => ({
    control: { height: 32, width: 320 },
    desc: text(`settingAppearance.font.${key}.desc`, 240, 12),
    label: text(`settingAppearance.font.${key}.title`, 96, 14),
    minWidth: undefined,
  });

  return (
    <SettingsFormSkeleton
      groups={[
        {
          items: [
            ...(isDesktop
              ? ['fontFamily', 'fallback', 'monospace', 'monospaceFallback'].map(fontRow)
              : []),
            {
              control: SWITCH_CONTROL,
              desc: text('settingAppearance.font.antialiasing.desc', 360, 12),
              label: text('settingAppearance.font.antialiasing.title', 72, 14),
              minWidth: undefined,
            },
          ],
          title: text('settingAppearance.font.title', 32),
        },
      ]}
    />
  );
};

/** The four appearance sections, as direct children of the 36px-gap settings container. */
const Body = () => (
  <>
    <CommonSectionSkeleton />
    <AppearanceSectionSkeleton />
    <DesktopSectionSkeleton />
    <FontSectionSkeleton />
  </>
);

const AppearanceSkeleton: SettingsTabSkeleton = { Body };

export { AppearanceSkeleton };
