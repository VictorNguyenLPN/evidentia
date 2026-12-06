import { useCallback, useMemo } from 'react';

import { useActiveWorkspaceSlug } from '@/business/client/hooks/useActiveWorkspaceSlug';
import type { TriggerFilter } from '@/features/AgentTopicManager/types';
import { legalChatPath } from '@/features/LegalChat/navigation';
import { useFocusTopicPopup } from '@/features/TopicPopupGuard/useTopicPopupsRegistry';
import { buildWorkspaceAwarePath } from '@/features/Workspace/workspaceAwarePath';
import { useActiveLocation } from '@/hooks/useActiveLocation';
import { useActiveRouteParams } from '@/hooks/useActiveRouteParams';
import { useQueryRoute } from '@/hooks/useQueryRoute';
import { useChatStore } from '@/store/chat';
import { useGlobalStore } from '@/store/global';

import { parseAgentPathname } from '../../utils/agentPathname';
import { useTopicListScope } from '../TopicListScope';

/**
 * Hook to handle topic navigation with automatic route detection
 * If in agent sub-route (e.g., /agent/:aid/profile), navigate back to chat first
 */
interface NavigateToTopicOptions {
  skipPopupFocus?: boolean;
}

export const useTopicNavigation = () => {
  const scope = useTopicListScope();
  const { pathname, search } = useActiveLocation();
  const agentRoute = useMemo(() => parseAgentPathname(pathname), [pathname]);
  const params = useActiveRouteParams<{ aid?: string; topicId?: string }>();
  const [activeAgentId, activeTopicId] = useChatStore((s) => [s.activeAgentId, s.activeTopicId]);
  const router = useQueryRoute();
  const toggleConfig = useGlobalStore((s) => s.toggleMobileTopic);
  const activeWorkspaceSlug = useActiveWorkspaceSlug();
  const routeAgentId = params.aid ?? agentRoute?.agentId ?? activeAgentId;
  // Read the canonical query before chat state finishes hydrating.
  const urlTopicId = new URLSearchParams(search).get('topic') ?? undefined;
  const routeTopicId = urlTopicId ?? activeTopicId ?? undefined;
  const focusTopicPopup = useFocusTopicPopup({ agentId: activeAgentId });

  const isInAgentSubRoute = useCallback(() => {
    if (!routeAgentId) return false;
    if (agentRoute?.agentId !== routeAgentId) return false;

    const { segmentsAfterAgent } = agentRoute;
    if (segmentsAfterAgent.length === 0) return false;

    const isExactTopicRoute =
      routeTopicId && segmentsAfterAgent.length === 1 && segmentsAfterAgent[0] === routeTopicId;

    // If pathname has more segments after /agent/:aid (or the active topic), it's a sub-route.
    return !isExactTopicRoute;
  }, [agentRoute, routeAgentId, routeTopicId]);

  const navigateToTopic = useCallback(
    async (topicId?: string, _options?: NavigateToTopicOptions) => {
      router.push(
        buildWorkspaceAwarePath(
          legalChatPath({ topicId, projectId: scope?.projectId }),
          activeWorkspaceSlug,
        ),
        { replace: true },
      );
      toggleConfig(false);
    },
    [scope, activeWorkspaceSlug, router, toggleConfig],
  );

  return {
    focusTopicPopup,
    isInAgentSubRoute: isInAgentSubRoute(),
    isInTopicContextRoute: true,
    navigateToTopic,
    routeTopicId,
    urlTopicId,
  };
};

export const useNavigateToAgentTopics = () => {
  const openAllTopicsDrawer = useChatStore((s) => s.openAllTopicsDrawer);

  return useCallback(
    (_agentId: string, _trigger?: TriggerFilter) => {
      return openAllTopicsDrawer();
    },
    [openAllTopicsDrawer],
  );
};

/**
 * Opens the active agent's full topic page from the sidebar. Leaves the current
 * topic first so the page doesn't open over a stale chat. `undefined` until an
 * agent is active, so callers can hide the entry instead of rendering a no-op.
 */
export const useOpenActiveAgentTopics = () => {
  const [activeAgentId, switchTopic] = useChatStore((s) => [s.activeAgentId, s.switchTopic]);
  const navigateToAgentTopics = useNavigateToAgentTopics();

  return useMemo(() => {
    if (!activeAgentId) return undefined;

    return () => {
      switchTopic(null, { skipRefreshMessage: true });
      navigateToAgentTopics(activeAgentId);
    };
  }, [activeAgentId, navigateToAgentTopics, switchTopic]);
};
