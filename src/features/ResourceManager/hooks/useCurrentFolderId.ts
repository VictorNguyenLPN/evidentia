import { useActiveRouteParams } from '@/hooks/useActiveRouteParams';

export const useCurrentFolderId = () =>
  useActiveRouteParams<{ folderId?: string }>().folderId ?? null;
