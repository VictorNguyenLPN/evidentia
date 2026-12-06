import { BRANDING_DESCRIPTION, BRANDING_NAME } from '@lobechat/business-const';
import { Block, Button, Flexbox, Tag } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { memo, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { ProductLogo } from '@/components/Branding';
import { ABOUT, CHANGELOG_URL, MANUAL_UPGRADE_URL } from '@/const/url';
import { CURRENT_VERSION } from '@/const/version';
import { useNewVersion } from '@/features/User/UserPanel/useNewVersion';
import { useGlobalStore } from '@/store/global';
import { featureFlagsSelectors, useServerConfigStore } from '@/store/serverConfig';
import {
  advanceDevDockClickSequence,
  INITIAL_DEV_DOCK_CLICK_SEQUENCE,
  toggleDevDockUnlocked,
} from '@/utils/devDockUnlock';

const EVIDENTIA_VERSION = '1.0.0';
const styles = stylex.create({
  legacyNote: {
    color: cssVar.colorTextDescription,
    fontSize: 12,
    lineHeight: 1.4,
  },
  logo: { borderRadius: `calc(${cssVar.borderRadiusLG} * 2)` },
});

const Version = memo<{ mobile?: boolean }>(({ mobile }) => {
  const hasNewVersion = useNewVersion();
  const [latestVersion, serverVersion, useCheckServerVersion, useCheckLatestVersion] =
    useGlobalStore((s) => [
      s.latestVersion,
      s.serverVersion,
      s.useCheckServerVersion,
      s.useCheckLatestVersion,
    ]);
  const { t } = useTranslation(['common', 'setting']);

  useCheckServerVersion();

  // Read the shared latest-version check state (deduped by key, no extra fetch)
  // so a failed update check can surface a retry instead of silently rendering
  // nothing — which is indistinguishable from "up to date".
  const { enableCheckUpdates } = useServerConfigStore(featureFlagsSelectors);
  const canAccessDevDock = useServerConfigStore((s) => s.canAccessDevDock);
  const devDockClickSequence = useRef(INITIAL_DEV_DOCK_CLICK_SEQUENCE);
  const {
    error: updateCheckError,
    isValidating: isCheckingUpdate,
    mutate: recheckUpdate,
  } = useCheckLatestVersion(enableCheckUpdates);

  const showServerVersion = serverVersion && serverVersion !== CURRENT_VERSION;
  const devDockGestureEnabled = import.meta.env.PROD && canAccessDevDock;

  const handleVersionClick = () => {
    if (!devDockGestureEnabled) return;

    const result = advanceDevDockClickSequence(devDockClickSequence.current, Date.now());
    devDockClickSequence.current = result.sequence;
    if (result.completed) toggleDevDockUnlocked();
  };

  const renderUpdateButton = () => {
    if (hasNewVersion && MANUAL_UPGRADE_URL) {
      return (
        <a href={MANUAL_UPGRADE_URL} rel="noreferrer" style={{ flex: 1 }} target="_blank">
          <Button block={mobile} type="primary">
            {t('upgradeVersion.action')}
          </Button>
        </a>
      );
    }
    if (updateCheckError) {
      return (
        <Button block={mobile} loading={isCheckingUpdate} onClick={() => recheckUpdate()}>
          {t('checkForUpdates')}
        </Button>
      );
    }
    return null;
  };

  return (
    <Flexbox
      align={mobile ? 'stretch' : 'center'}
      gap={16}
      horizontal={!mobile}
      justify={'space-between'}
      width={'100%'}
    >
      <Flexbox horizontal align={'center'} flex={1} gap={16}>
        {ABOUT ? (
          <a href={ABOUT} rel="noreferrer" target="_blank">
            <Block
              clickable
              align={'center'}
              className={stylex.props(styles.logo).className}
              height={64}
              justify={'center'}
              width={64}
            >
              <ProductLogo size={52} />
            </Block>
          </a>
        ) : (
          <Block
            align={'center'}
            className={stylex.props(styles.logo).className}
            clickable={false}
            height={64}
            justify={'center'}
            width={64}
          >
            <ProductLogo size={52} />
          </Block>
        )}
        <Flexbox align={'flex-start'} gap={6}>
          <Flexbox horizontal align={'center'} gap={8} wrap={'wrap'}>
            <div style={{ fontSize: 18, fontWeight: 'bolder' }}>{BRANDING_NAME}</div>
            <Tag
              style={{ cursor: devDockGestureEnabled ? 'pointer' : 'default' }}
              onClick={handleVersionClick}
            >
              v{EVIDENTIA_VERSION}
            </Tag>

            {showServerVersion && (
              <Tag>{t('upgradeVersion.serverVersion', { version: `v${serverVersion}` })}</Tag>
            )}
            {hasNewVersion && (
              <Tag color={'info'}>
                {t('upgradeVersion.newVersion', { version: `v${latestVersion}` })}
              </Tag>
            )}
          </Flexbox>
          <div {...stylex.props(styles.legacyNote)}>
            {BRANDING_DESCRIPTION} · Developed from LobeHub
          </div>
        </Flexbox>
      </Flexbox>
      <Flexbox horizontal flex={mobile ? 1 : undefined} gap={8}>
        {CHANGELOG_URL && (
          <a href={CHANGELOG_URL} rel="noreferrer" style={{ flex: 1 }} target="_blank">
            <Button block={mobile}>{t('changelog')}</Button>
          </a>
        )}
        {renderUpdateButton()}
      </Flexbox>
    </Flexbox>
  );
});

export { Version };
