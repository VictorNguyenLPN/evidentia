'use client';

import { Flexbox } from '@lobehub/ui';
import { type ReactNode, useRef } from 'react';

import { ChatPortal as Portal } from '@/features/AgentChat/Portal';
import { OverviewSlotComponent as OverviewSlot } from '@/features/Conversation/WorkingSidebar/OverviewSlot';
import HeaderSlot from '@/routes/(main)/agent/(chat)/_layout/HeaderSlot';

const ConversationWorkspace = ({
  children,
  header,
}: {
  children: ReactNode;
  header: ReactNode;
}) => {
  const rowRef = useRef<HTMLDivElement>(null);

  return (
    <HeaderSlot.Provider>
      <OverviewSlot.Provider>
        <Flexbox
          flex={1}
          height={'100%'}
          style={{ minHeight: 0, overflow: 'hidden' }}
          width={'100%'}
        >
          <Flexbox
            horizontal
            flex={1}
            ref={rowRef}
            style={{ minHeight: 0, overflow: 'hidden', position: 'relative' }}
            width={'100%'}
          >
            <Flexbox flex={1} style={{ minHeight: 0, minWidth: 0, position: 'relative' }}>
              {header}
              <Flexbox horizontal flex={1} style={{ minHeight: 0, minWidth: 0 }}>
                <Flexbox flex={1} style={{ minHeight: 0, minWidth: 0 }}>
                  {children}
                </Flexbox>
              </Flexbox>
            </Flexbox>
            <Portal />
          </Flexbox>
        </Flexbox>
      </OverviewSlot.Provider>
    </HeaderSlot.Provider>
  );
};

export { ConversationWorkspace };
