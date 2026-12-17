import { createContext, type CSSProperties } from 'react';

export const CompactConversationContext = createContext(false);

export const compactConversationColumnStyle = {
  '--conversation-column-width': '760px',
} as CSSProperties;
