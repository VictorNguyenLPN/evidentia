import { useCallback } from 'react';

import { useResourceManagerStore } from '@/features/ResourceManager/store';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { useActiveLocation } from '@/hooks/useActiveLocation';

export interface UseFileItemClickOptions {
  id: string;
  isFolder: boolean;
  isPage: boolean;
  onOpen?: (id: string) => void;
  /** Preview the item in the inline panel before opening the full editor. */
  openInPanel?: boolean;
}

/**
 * How long a first click waits before expanding a closed detail panel. Expanding
 * the panel narrows the explorer (the masonry drops columns), which can move the
 * clicked card before a second click lands and swallow the double click.
 */
export const DETAIL_PANEL_OPEN_DELAY_MS = 250;

const openItemSearch = (id: string, search: string): string => {
  const params = new URLSearchParams(search);
  params.set('file', id);
  return `?${params}`;
};

let pendingPanelOpen: ReturnType<typeof setTimeout> | undefined;

const cancelPendingPanelOpen = () => {
  if (pendingPanelOpen === undefined) return;

  clearTimeout(pendingPanelOpen);
  pendingPanelOpen = undefined;
};

/**
 * Shared hook for handling file item click across different view modes (list/masonry)
 */
export const useFileItemClick = ({
  id,
  isFolder,
  isPage,
  onOpen,
  openInPanel = false,
}: UseFileItemClickOptions) => {
  const navigate = useWorkspaceAwareNavigate();
  const { search } = useActiveLocation();
  const setMode = useResourceManagerStore((s) => s.setMode);
  const setCurrentViewItemId = useResourceManagerStore((s) => s.setCurrentViewItemId);
  const openDetailPanel = useResourceManagerStore((s) => s.openDetailPanel);
  const closeDetailPanel = useResourceManagerStore((s) => s.closeDetailPanel);

  const handleClick = useCallback(() => {
    if (isFolder) return;

    if (openInPanel) {
      // A plain click is a "look at this" gesture — the promise of the explorer
      // is to keep the working list visible. Fullscreen focus stays available as
      // the explicit double click (see `useFileItemDoubleClick`).
      const open = () => {
        openDetailPanel(id, isPage);
        onOpen?.(id);
      };

      cancelPendingPanelOpen();
      // Switching an already open panel keeps the layout, so it can be instant.
      if (useResourceManagerStore.getState().detailPanelId) {
        open();
        return;
      }

      pendingPanelOpen = setTimeout(() => {
        pendingPanelOpen = undefined;
        open();
      }, DETAIL_PANEL_OPEN_DELAY_MS);
      return;
    }

    // The preview state is global: drop a panel left open elsewhere so leaving
    // the editor doesn't reveal a stale preview.
    cancelPendingPanelOpen();
    closeDetailPanel();
    setCurrentViewItemId(id);
    setMode(isPage ? 'page' : 'editor');
    // Update URL query parameter for shareable links
    navigate({ search: openItemSearch(id, search) }, { replace: true });
    onOpen?.(id);
  }, [
    isFolder,
    id,
    isPage,
    navigate,
    openInPanel,
    search,
    setMode,
    setCurrentViewItemId,
    openDetailPanel,
    closeDetailPanel,
    onOpen,
  ]);

  return handleClick;
};

/**
 * Double click = the committed "open this item" gesture: leave the list into
 * the fullscreen page editor or file editor.
 */
export const useFileItemDoubleClick = ({ id, isPage }: { id: string; isPage: boolean }) => {
  const setMode = useResourceManagerStore((s) => s.setMode);
  const setCurrentViewItemId = useResourceManagerStore((s) => s.setCurrentViewItemId);
  const closeDetailPanel = useResourceManagerStore((s) => s.closeDetailPanel);
  const { search } = useActiveLocation();
  const navigate = useWorkspaceAwareNavigate();

  return useCallback(() => {
    // Both clicks of the double click scheduled a panel open; drop it.
    cancelPendingPanelOpen();
    closeDetailPanel();
    setCurrentViewItemId(id);
    setMode(isPage ? 'page' : 'editor');

    navigate({ search: openItemSearch(id, search) }, { replace: true });
  }, [closeDetailPanel, id, isPage, setCurrentViewItemId, setMode, navigate, search]);
};
