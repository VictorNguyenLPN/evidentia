'use client';

import { LayersEnum } from '@lobechat/types';
import { Flexbox } from '@lobehub/ui';
import { memo } from 'react';

import { ActivityDetail } from '@/features/Memory/Activities/ActivityDetail';
import { ContextDetail } from '@/features/Memory/Contexts/ContextDetail';
import { DetailNotFound } from '@/features/Memory/DetailNotFound';
import { IdentityDetail } from '@/features/Memory/Identities/IdentityDetail';
import { PreferenceDetail } from '@/features/Memory/Preferences/PreferenceDetail';
import { useChatStore } from '@/store/chat';
import { chatPortalSelectors } from '@/store/chat/selectors';

const renderDetail = (layer: LayersEnum, id: string) => {
  switch (layer) {
    case LayersEnum.Activity: {
      return <ActivityDetail id={id} />;
    }
    case LayersEnum.Context: {
      return <ContextDetail id={id} />;
    }
    case LayersEnum.Identity: {
      return <IdentityDetail id={id} />;
    }
    case LayersEnum.Preference: {
      return <PreferenceDetail id={id} />;
    }
    default: {
      return <DetailNotFound />;
    }
  }
};

const Body = memo(() => {
  const view = useChatStore(chatPortalSelectors.memoryDetailView);

  if (!view) return null;

  return (
    <Flexbox
      flex={1}
      gap={16}
      paddingInline={16}
      style={{ overflowY: 'auto', paddingBottom: 64, paddingTop: 16 }}
    >
      {renderDetail(view.layer, view.id)}
    </Flexbox>
  );
});

Body.displayName = 'MemoryDetailBody';

export { Body };
