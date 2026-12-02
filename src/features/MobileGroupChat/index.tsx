import ConversationArea from '@/features/GroupChat/Conversation/ConversationArea';
import TelemetryNotification from '@/features/GroupChat/TelemetryNotification';
import PortalPanel from '@/routes/(main)/agent/features/Portal/features/PortalPanel';

import { MobileGroupTopics } from './Topics';

export const MobileGroupChat = () => (
  <>
    <ConversationArea mobile />
    <MobileGroupTopics />
    <PortalPanel mobile />
    <TelemetryNotification mobile />
  </>
);
