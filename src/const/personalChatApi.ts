/** Identifies saved references created before managed models became mandatory. */
export const PERSONAL_CHAT_ROUTE_PREFIX = 'evidentia-personal-chat:';

export const isPersonalChatRoute = (provider?: string | null) =>
  Boolean(provider?.startsWith(PERSONAL_CHAT_ROUTE_PREFIX));
