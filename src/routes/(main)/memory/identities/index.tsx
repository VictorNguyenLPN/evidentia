import { Flexbox, Icon, Tag } from '@lobehub/ui';
import { BrainCircuitIcon } from 'lucide-react';
import { type FC } from 'react';
import { memo, useCallback, useState } from 'react';

import { MemoryListBoundary } from '@/features/Memory';
import { ActionBar } from '@/features/Memory/ActionBar';
import { EditableModal } from '@/features/Memory/EditableModal';
import { FilterBar as CommonFilterBar } from '@/features/Memory/FilterBar';
import { IdentityRightPanel } from '@/features/Memory/Identities/IdentityRightPanel';
import { IdentitiesList as List } from '@/features/Memory/Identities/List';
import { type IdentityType } from '@/features/Memory/Identities/List';
import { SegmentedBar } from '@/features/Memory/Identities/SegmentedBar';
import { Loading } from '@/features/Memory/Loading';
import { SCROLL_PARENT_ID } from '@/features/Memory/TimeLineView/useScrollParent';
import { ViewModeSwitcher } from '@/features/Memory/ViewModeSwitcher';
import { type ViewMode } from '@/features/Memory/ViewModeSwitcher';
import { NavHeader } from '@/features/NavHeader';
import { WideScreenContainer } from '@/features/WideScreenContainer';
import { WideScreenButton } from '@/features/WideScreenContainer/WideScreenButton';
import { useQueryState } from '@/hooks/useQueryParam';
import { identitySelectors, useUserMemoryStore } from '@/store/userMemory';
import { isIdentityQueryCurrent } from '@/store/userMemory/slices/identity/projection';

import { identityListBoundary } from './identityListBoundary';
import { identityListParamsOf } from './identityListParams';
import { showIdentityControls } from './showIdentityControls';

const IdentitiesArea = memo(() => {
  const [viewMode, setViewMode] = useState<ViewMode>('timeline');
  const [searchValueRaw, setSearchValueRaw] = useQueryState('q', { clearOnDefault: true });
  const [typeFilterRaw, setTypeFilterRaw] = useQueryState('type', { clearOnDefault: true });

  const searchValue = searchValueRaw || '';
  const typeFilter = (typeFilterRaw as IdentityType) || 'all';

  const identities = useUserMemoryStore((s) => s.identities);
  const identitiesMeta = useUserMemoryStore((s) => s.identitiesMeta);
  const identitiesInit = useUserMemoryStore(identitySelectors.isIdentitiesInitialized);
  const identitiesTotal = useUserMemoryStore(identitySelectors.identitiesTotal);
  const useFetchIdentities = useUserMemoryStore((s) => s.useFetchIdentities);

  // Same params the route loader pre-hydrated, so its row is this query's.
  const requestedQuery = identityListParamsOf(searchValue, typeFilter);

  // Hydrate the persisted head page, then revalidate. The rows land in
  // `identities` — read them from the store, never from this hook.
  const { error, isValidating, revalidate } = useFetchIdentities(requestedQuery);

  // A page painted for another filter set is not the answer on screen yet: the
  // replica keeps the previous query's rows until the new head page lands, so
  // the boundary must not read them as this query's (empty) result.
  const isStaleQuery = !isIdentityQueryCurrent(identitiesMeta, requestedQuery);
  // A failed revalidation of the painted query keeps its rows; a failed new
  // query surfaces the failure instead of the previous query's rows.
  const boundary = identityListBoundary({ error, init: identitiesInit, isStaleQuery });

  // Handle search and type changes
  const handleSearch = useCallback(
    (value: string) => {
      setSearchValueRaw(value || null);
    },
    [setSearchValueRaw],
  );

  const handleTypeChange = useCallback(
    (type: IdentityType) => {
      setTypeFilterRaw(type === 'all' ? null : type);
    },
    [setTypeFilterRaw],
  );

  // Action bar, type tabs and search are controls over nothing on an empty
  // collection, so they only render once there is something to act on.
  const showControls = showIdentityControls({
    hasFilters: Boolean(searchValue) || typeFilter !== 'all',
    init: identitiesInit,
    searchLoading: isStaleQuery,
    total: identitiesTotal,
  });

  return (
    <Flexbox flex={1} height={'100%'}>
      <NavHeader
        left={
          Boolean(identitiesTotal) && (
            <Tag icon={<Icon icon={BrainCircuitIcon} />}>{identitiesTotal}</Tag>
          )
        }
        right={
          showControls && (
            <ActionBar showAnalysis showPurge>
              <ViewModeSwitcher value={viewMode} onChange={setViewMode} />
              <WideScreenButton />
            </ActionBar>
          )
        }
      />
      <Flexbox
        height={'100%'}
        id={SCROLL_PARENT_ID}
        style={{ overflowY: 'auto', paddingBottom: '16vh' }}
        width={'100%'}
      >
        <WideScreenContainer gap={32} paddingBlock={48}>
          {showControls && (
            <Flexbox horizontal align={'center'} gap={12} justify={'space-between'}>
              <SegmentedBar typeValue={typeFilter} onTypeChange={handleTypeChange} />
              <CommonFilterBar searchValue={searchValue} onSearch={handleSearch} />
            </Flexbox>
          )}
          <MemoryListBoundary
            data={boundary.showRows ? identities : undefined}
            error={boundary.error}
            isInitialized={identitiesInit}
            isLoading={isValidating}
            isResetting={boundary.isResetting}
            loading={<Loading viewMode={viewMode} />}
            onRetry={() => void revalidate()}
          >
            <List isLoading={isValidating} searchValue={searchValue} viewMode={viewMode} />
          </MemoryListBoundary>
        </WideScreenContainer>
      </Flexbox>
    </Flexbox>
  );
});

const Identities: FC = () => {
  return (
    <>
      <Flexbox horizontal height={'100%'} width={'100%'}>
        <IdentitiesArea />
        <IdentityRightPanel />
      </Flexbox>
      <EditableModal />
    </>
  );
};

export default Identities;
