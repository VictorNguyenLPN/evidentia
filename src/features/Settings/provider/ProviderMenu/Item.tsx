import { BRANDING_PROVIDER } from '@lobechat/business-const';
import { Avatar, Badge } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { memo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { ProductLogo } from '@/components/Branding/ProductLogo';
import { ProviderIcon } from '@/components/LobeIcons';
import { isCustomBranding } from '@/const/version';
import { NavItem } from '@/features/NavPanel/components/NavItem';
import { useIsAdminProviderSettings } from '@/features/Settings/Layout/ContextProvider';
import { type AiProviderListItem } from '@/types/aiProvider';
import { AiProviderSourceEnum } from '@/types/aiProvider';

import { PROVIDER_SWITCH_WIDTH } from '../constants';
import { EnableSwitch } from '../features/EnableSwitch';
import { providerRowMarker } from './markers.stylex';

const styles = stylex.create({
  title: { alignItems: 'center', display: 'flex', gap: 6, minWidth: 0 },
  name: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  modelCounts: {
    backgroundColor: cssVar.colorFillTertiary,
    borderRadius: cssVar.borderRadiusSM,
    color: cssVar.colorTextSecondary,
    flexShrink: 0,
    fontSize: 11,
    fontVariantNumeric: 'tabular-nums',
    lineHeight: '16px',
    paddingInline: 5,
    whiteSpace: 'nowrap',
  },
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
  toggle?: ReactNode;
}

const ProviderItem = memo<ProviderItemProps>(
  ({ id, name, source, enabled, logo, modelCounts, onClick = () => {}, toggle }) => {
    const { providerId, sub } = useParams();
    const { t } = useTranslation('modelProvider');
    const showModelCounts = useIsAdminProviderSettings();
    const countsLabel = modelCounts && t('menu.modelCounts', modelCounts);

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
        active={(providerId ?? sub) === id}
        className={stylex.props(providerRowMarker).className}
        icon={() => providerIcon}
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
              {toggle ?? <EnableSwitch enabled={enabled} id={id} name={name} />}
            </div>
          </div>
        }
        title={
          showModelCounts && modelCounts ? (
            <span {...stylex.props(styles.title)}>
              <span {...stylex.props(styles.name)}>{name || id}</span>
              <span
                {...stylex.props(styles.modelCounts)}
                aria-label={countsLabel}
                dir="ltr"
                role="img"
                title={countsLabel}
              >
                {modelCounts.enabled} / {modelCounts.total}
              </span>
            </span>
          ) : (
            name
          )
        }
        onClick={() => {
          onClick(id);
        }}
      />
    );
  },
);
export { ProviderItem };
