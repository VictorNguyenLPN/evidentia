import { PortalPanel } from '@/features/AgentChat/Portal/features/PortalPanel';
import { Conversation as ConversationArea } from '@/features/GroupChat/Conversation/ConversationArea';
import { TelemetryNotification } from '@/features/GroupChat/TelemetryNotification';

import { MobileGroupTopics } from './Topics';

export const MobileGroupChat = () => (
  <>
    <ConversationArea mobile />
    <MobileGroupTopics />
    <PortalPanel mobile />
    <TelemetryNotification mobile />
  </>
);
