'use client';

import { cssVar, Flexbox, Icon, SearchBar } from '@lobehub/ui';
import { SearchIcon } from 'lucide-react';
import { memo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { NavPanelDensityContext } from '@/features/NavPanel/density';
import { useInterfaceDensity } from '@/styles/density';

import { PROVIDER_MENU_WIDTH } from '../constants';

interface ProviderMenuProps {
  children: ReactNode;
  keyword: string;
  mobile?: boolean;
  onSearch: (value: string) => void;
}
export const ProviderMenuFrame = memo(
  ({ children, keyword, mobile, onSearch }: ProviderMenuProps) => {
    const { t } = useTranslation('modelProvider');

    const interfaceDensity = useInterfaceDensity();

    const width = mobile ? undefined : PROVIDER_MENU_WIDTH;
    return (
      <NavPanelDensityContext value={mobile ? null : interfaceDensity}>
        <Flexbox
          width={width}
          style={{
            background: cssVar.colorBgContainer,
            borderInlineEnd: mobile ? undefined : `1px solid ${cssVar.colorBorderSecondary}`,
            minWidth: width,
            overflow: mobile ? undefined : 'scroll',
          }}
        >
          <Flexbox
            horizontal
            align={'center'}
            gap={8}
            justify={'space-between'}
            padding={8}
            width={'100%'}
            style={{
              background: cssVar.colorBgContainer,
              borderBottom: `1px solid ${cssVar.colorBorderSecondary}`,
              marginBottom: 8,
              position: 'sticky',
              top: 0,
              zIndex: 50,
            }}
          >
            <SearchBar
              allowClear
              placeholder={t('menu.searchProviders')}
              style={{ width: '100%' }}
              value={keyword}
              variant={'borderless'}
              prefix={
                <Icon
                  color={cssVar.colorTextDescription}
                  icon={SearchIcon}
                  style={{
                    marginRight: 12,
                  }}
                />
              }
              styles={{
                input: {
                  paddingBlock: 3,
                  // Keep the clear button centered over the provider-row control column.
                  paddingInlineEnd: 5,
                  paddingLeft: 6,
                },
              }}
              onInputChange={onSearch}
            />
          </Flexbox>
          {children}
        </Flexbox>
      </NavPanelDensityContext>
    );
  },
);
