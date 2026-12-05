import { useTranslation } from 'react-i18next';

import { isDesktop } from '@/const/version';
import { SettingHeader } from '@/features/Settings/features/SettingHeader';

import { AppMenuHotkeys as AppMenu } from './features/AppMenu';
import { HotkeySetting as Conversation } from './features/Conversation';
import { HotkeySetting as Desktop } from './features/Desktop';
import { HotkeySetting as Essential } from './features/Essential';

interface PageProps {
  showSettingHeader?: boolean;
}

const Page = ({ showSettingHeader = true }: PageProps) => {
  const { t } = useTranslation('setting');
  return (
    <>
      {showSettingHeader && <SettingHeader title={t('tab.hotkey')} />}
      {isDesktop && <Desktop />}
      <Essential />
      <Conversation />
      {isDesktop && <AppMenu />}
    </>
  );
};

export { Page };
