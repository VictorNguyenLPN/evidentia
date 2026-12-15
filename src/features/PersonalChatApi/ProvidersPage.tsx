import { AccordionRoot, Flexbox, toast } from '@lobehub/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { ProviderDetailSkeleton } from '@/components/Skeleton/Settings/Provider';
import {
  isPersonalChatProvider,
  PERSONAL_CHAT_PROVIDER_IDS,
  PERSONAL_CHAT_PROVIDERS,
  PERSONAL_PROVIDERS_PATH,
  type PersonalChatProvider,
} from '@/const/personalChatApi';
import { SkeletonList } from '@/features/NavPanel/components/SkeletonList';
import { ProviderFrame } from '@/features/Settings/provider/_layout/Desktop/Frame';
import { ProviderCard } from '@/features/Settings/provider/(list)/ProviderGrid/Card';
import {
  ProviderGridContent,
  ProviderGridSkeleton,
} from '@/features/Settings/provider/(list)/ProviderGrid/Content';
import { ProviderToggle } from '@/features/Settings/provider/features/EnableSwitch';
import { All } from '@/features/Settings/provider/ProviderMenu/All';
import { ProviderMenuFrame } from '@/features/Settings/provider/ProviderMenu/Frame';
import { ProviderItem } from '@/features/Settings/provider/ProviderMenu/Item';
import {
  ProviderSearchResults,
  ProviderSection,
} from '@/features/Settings/provider/ProviderMenu/Section';
import { personalChatApiActions } from '@/store/personalChatApi/store';

import { personalProviderCards } from './modelCatalog';
import { ProviderDetails } from './ProviderDetails';
import { usePersonalChatApi } from './usePersonalChatApi';

const providers = PERSONAL_CHAT_PROVIDER_IDS.map((id) => ({
  description: personalProviderCards[id].description,
  id,
  name: PERSONAL_CHAT_PROVIDERS[id],
  source: 'builtin' as const,
}));
const allPath = `${PERSONAL_PROVIDERS_PATH}/all`;

export const PersonalProvidersPage = () => {
  const { t } = useTranslation('modelProvider');
  const { sub } = useParams<{ sub?: string }>();
  const navigate = useNavigate();
  const { data, error, isValidating, revalidate } = usePersonalChatApi();
  const [keyword, setKeyword] = useState('');
  const [saving, setSaving] = useState<PersonalChatProvider[]>([]);
  if (sub !== 'all' && !isPersonalChatProvider(sub)) return <Navigate replace to={allPath} />;

  const connections = data?.connections ?? [];
  const items = providers.map((item) => {
    const connection = connections.find(({ provider }) => provider === item.id);
    return { ...item, enabled: !!connection && !connection.disabled };
  });
  const enabled = items.filter((item) => item.enabled);
  const disabled = items.filter((item) => !item.enabled);
  const query = keyword.trim().toLowerCase();
  const select = (id: string) => navigate(`${PERSONAL_PROVIDERS_PATH}/${id}`);
  const connection = connections.find(({ provider }) => provider === sub);
  const pending = isValidating || (!data && !error);

  const renderToggle = (item: (typeof items)[number]) => (
    <ProviderToggle
      disabled={saving.includes(item.id)}
      loading={saving.includes(item.id)}
      provider={item.name}
      value={item.enabled}
      onChange={async (enabled) => {
        setSaving((providers) => [...providers, item.id]);
        try {
          await personalChatApiActions.setConnectionEnabled({ enabled, provider: item.id });
        } catch {
          toast.error(t('menu.toggleFailed'));
        } finally {
          setSaving((providers) => providers.filter((id) => id !== item.id));
        }
      }}
    />
  );

  const renderCard = (item: (typeof items)[number]) => (
    <ProviderCard
      {...item}
      actions={renderToggle(item)}
      href={`${PERSONAL_PROVIDERS_PATH}/${item.id}`}
      key={item.id}
    />
  );

  return (
    <ProviderFrame
      renderMenu={({ mobile, onProviderSelect, showAll = !mobile }) => {
        const renderItem = (item: (typeof items)[number]) => (
          <ProviderItem
            {...item}
            key={item.id}
            toggle={renderToggle(item)}
            onClick={onProviderSelect}
          />
        );
        return (
          <ProviderMenuFrame keyword={keyword} mobile={mobile} onSearch={setKeyword}>
            <Flexbox gap={4} padding="0 4px 4px">
              {showAll && <All onClick={onProviderSelect} />}
            </Flexbox>
            <Flexbox gap={4} paddingInline={4} style={{ paddingBottom: 32 }}>
              <AsyncBoundary
                data={data}
                error={error}
                errorVariant="page"
                isLoading={pending}
                loading={<SkeletonList />}
                onRetry={revalidate}
              >
                {query ? (
                  <ProviderSearchResults>
                    {items
                      .filter(({ description, id, name }) =>
                        [description, id, name].some((value) =>
                          value?.toLowerCase().includes(query),
                        ),
                      )
                      .map(renderItem)}
                  </ProviderSearchResults>
                ) : (
                  <AccordionRoot defaultValue={['enabled', 'disabled']} indicatorPlacement="inline">
                    <ProviderSection title={t('menu.list.enabled')} value="enabled">
                      {enabled.map(renderItem)}
                    </ProviderSection>
                    <ProviderSection title={t('menu.list.disabled')} value="disabled">
                      {disabled.map(renderItem)}
                    </ProviderSection>
                  </AccordionRoot>
                )}
              </AsyncBoundary>
            </Flexbox>
          </ProviderMenuFrame>
        );
      }}
      onProviderSelect={select}
    >
      <AsyncBoundary
        data={data}
        error={error}
        errorVariant="page"
        isLoading={pending}
        loading={sub === 'all' ? <ProviderGridSkeleton /> : <ProviderDetailSkeleton />}
        onRetry={revalidate}
      >
        {sub === 'all' ? (
          <ProviderGridContent
            disabled={disabled.map(renderCard)}
            enabled={enabled.map(renderCard)}
          />
        ) : (
          data && <ProviderDetails connection={connection} key={sub} provider={sub} />
        )}
      </AsyncBoundary>
    </ProviderFrame>
  );
};
