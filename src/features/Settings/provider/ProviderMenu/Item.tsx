import { BRANDING_PROVIDER } from '@lobechat/business-const';
import { Avatar, Badge } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { memo, useMemo } from 'react';
import { useLocation } from 'react-router';

import { ProductLogo } from '@/components/Branding/ProductLogo';
import { ProviderIcon } from '@/components/LobeIcons';
import { isCustomBranding } from '@/const/version';
import { NavItem } from '@/features/NavPanel/components/NavItem';
import { type AiProviderListItem } from '@/types/aiProvider';
import { AiProviderSourceEnum } from '@/types/aiProvider';

import { PROVIDER_SWITCH_WIDTH } from '../constants';
import { EnableSwitch } from '../features/EnableSwitch';
import { providerRowMarker } from './markers.stylex';

const styles = stylex.create({
  status: {
    display: 'grid',
    placeItems: 'center',
  },
  led: {
    display: 'flex',
    gridColumnStart: '1',
    gridRowStart: '1',
    opacity: {
      'default': 1,
      [stylex.when.ancestor(':hover', providerRowMarker)]: 0,
      [stylex.when.ancestor(':focus-within', providerRowMarker)]: 0,
      '@media (hover: none)': 0,
    },
    pointerEvents: 'none',
  },
  toggle: {
    display: 'flex',
    gridColumnStart: '1',
    gridRowStart: '1',
    opacity: {
      'default': 0,
      [stylex.when.ancestor(':hover', providerRowMarker)]: 1,
      [stylex.when.ancestor(':focus-within', providerRowMarker)]: 1,
      '@media (hover: none)': 1,
    },
    pointerEvents: {
      'default': 'none',
      [stylex.when.ancestor(':hover', providerRowMarker)]: 'auto',
      [stylex.when.ancestor(':focus-within', providerRowMarker)]: 'auto',
      '@media (hover: none)': 'auto',
    },
  },
});

interface ProviderItemProps extends AiProviderListItem {
  onClick: (id: string) => void;
}

const ProviderItem = memo<ProviderItemProps>(
  ({ id, name, source, enabled, logo, onClick = () => {} }) => {
    const location = useLocation();

    // Extract providerId from pathname: /admin/provider/xxx -> xxx
    const activeKey = useMemo(() => {
      const pathParts = location.pathname.split('/');
      // pathname is like /admin/provider/all or /admin/provider/openai
      if (pathParts.length >= 4 && pathParts[2] === 'provider') {
        return pathParts[3];
      }
      return null;
    }, [location.pathname]);

    const isCustom = source === AiProviderSourceEnum.Custom;
    const providerIcon =
      isCustom && logo ? (
        <Avatar
          alt={name || id}
          avatar={logo}
          shape={'square'}
          size={22}
          style={{ borderRadius: 4 }}
        />
      ) : isCustomBranding && id === BRANDING_PROVIDER ? (
        <ProductLogo size={24} type={'flat'} />
      ) : (
        <ProviderIcon
          provider={id}
          shape={'square'}
          size={22}
          style={{ borderRadius: 4 }}
          type={'avatar'}
        />
      );

    return (
      <NavItem
        active={activeKey === id}
        className={stylex.props(providerRowMarker).className}
        icon={() => providerIcon}
        title={name}
        extra={
          <div
            className={stylex.props(styles.status).className}
            style={{ width: PROVIDER_SWITCH_WIDTH }}
          >
            {enabled && (
              <span aria-hidden {...stylex.props(styles.led)}>
                <Badge status={'success'} />
              </span>
            )}
            <div {...stylex.props(styles.toggle)} onClick={(event) => event.stopPropagation()}>
              <EnableSwitch enabled={enabled} id={id} name={name} />
            </div>
          </div>
        }
        onClick={() => {
          onClick(id);
        }}
      />
    );
  },
);
export { ProviderItem };
