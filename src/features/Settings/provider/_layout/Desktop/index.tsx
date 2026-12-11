import { ActionIcon, Drawer, Flexbox } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { ListIcon } from 'lucide-react';
import { type PropsWithChildren, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';

import { ProviderMenu } from '../../ProviderMenu';
import { Container } from './Container';
import { styles } from './style';

const Layout = ({
  children,
  mobileList,
  onProviderSelect,
}: PropsWithChildren & {
  mobileList?: boolean;
  onProviderSelect: (providerKey: string) => void;
}) => {
  const mobile = useIsMobileWeb();
  const { t } = useTranslation('setting');
  const [menuOpen, setMenuOpen] = useState(false);
  const title = t('tab.provider');

  const handleProviderSelect = (providerKey: string) => {
    setMenuOpen(false);
    onProviderSelect(providerKey);
  };

  return (
    <Flexbox horizontal className={stylex.props(styles.mainContainer).className} width={'100%'}>
      {mobile && !mobileList ? (
        <Drawer
          open={menuOpen}
          styles={{ bodyContent: { padding: 0 } }}
          title={title}
          width={'100%'}
          onClose={() => setMenuOpen(false)}
        >
          <ProviderMenu mobile showAll onProviderSelect={handleProviderSelect} />
        </Drawer>
      ) : (
        !mobile && <ProviderMenu onProviderSelect={handleProviderSelect} />
      )}
      <Container
        headerActions={
          mobile &&
          !mobileList && (
            <ActionIcon
              aria-expanded={menuOpen}
              aria-haspopup="dialog"
              aria-label={title}
              icon={ListIcon}
              size={{ blockSize: 44, size: 20 }}
              title={title}
              onClick={() => setMenuOpen(true)}
            />
          )
        }
      >
        {mobile && mobileList ? (
          <ProviderMenu mobile onProviderSelect={handleProviderSelect} />
        ) : (
          children
        )}
      </Container>
    </Flexbox>
  );
};
export { Layout };
