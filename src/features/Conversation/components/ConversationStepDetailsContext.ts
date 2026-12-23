import { createContext } from 'react';

export const PublicLawProcessingInGroupContext = createContext(false);

export const ConversationStepDetailsContext = createContext(false);

// Undefined keeps the expansion defaults used outside the detailed chat view.
export const ConversationResponseActiveContext = createContext<boolean | undefined>(undefined);
