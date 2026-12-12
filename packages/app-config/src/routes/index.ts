import { type LucideIcon } from 'lucide-react';
import {
  BrainCircuit,
  FilePenIcon,
  FilesIcon,
  FolderKanbanIcon,
  FoldersIcon,
  LayoutDashboardIcon,
  LayoutGridPlus,
  ListTodoIcon,
  Settings,
  TargetIcon,
} from 'lucide-react';

export interface NavigationRoute {
  /** CMDK i18n key in common namespace */
  cmdkKey: string;
  /** Route icon component */
  icon: LucideIcon;
  /** Unique route identifier */
  id: string;
  /** Keywords for CMDK search (fallback) */
  keywords?: string[];
  /** i18n key for CMDK keywords in common namespace */
  keywordsKey?: string;
  /** Route path */
  path: string;
  /** Path prefix for checking current location */
  pathPrefix: string;
  /** Whether route supports dynamic titles (for specific items) */
  useDynamicTitle?: boolean;
}

/**
 * Shared navigation route configuration
 * Used by the command menu.
 */
export const NAVIGATION_ROUTES: NavigationRoute[] = [
  {
    // Same label as the sidebar entry (common:tab.marketplace) in every locale.
    cmdkKey: 'tab.marketplace',
    icon: LayoutGridPlus,
    id: 'community',
    // "community" stays searchable for people who knew the page by its old name.
    keywords: [
      'marketplace',
      'market',
      'community',
      'discover',
      'agent',
      'skill',
      'connector',
      'model',
      'provider',
      'mcp',
    ],
    keywordsKey: 'cmdk.keywords.marketplace',
    path: '/marketplace',
    pathPrefix: '/marketplace',
  },
  {
    cmdkKey: 'navigation.sharedLegal',
    icon: FilesIcon,
    id: 'public-documents',
    keywords: ['public documents', 'laws', 'legal', 'legislation'],
    path: '/public-documents',
    pathPrefix: '/public-documents',
  },
  {
    cmdkKey: 'navigation.privateLibrary',
    icon: FoldersIcon,
    id: 'spaces',
    keywords: ['spaces', 'files', 'documents'],
    path: '/spaces',
    pathPrefix: '/spaces',
  },
  {
    cmdkKey: 'cmdk.pages',
    icon: FilePenIcon,
    id: 'page',
    keywords: ['documents', 'write', 'notes'],
    keywordsKey: 'cmdk.keywords.pages',
    path: '/page',
    pathPrefix: '/page',
    useDynamicTitle: true,
  },
  {
    cmdkKey: 'cmdk.memory',
    icon: BrainCircuit,
    id: 'memory',
    keywords: ['identities', 'contexts', 'preferences', 'experiences'],
    keywordsKey: 'cmdk.keywords.memory',
    path: '/memory',
    pathPrefix: '/memory',
  },
  {
    cmdkKey: 'cmdk.tasks',
    icon: ListTodoIcon,
    id: 'tasks',
    keywords: ['tasks', 'todo', 'agent', 'kanban'],
    keywordsKey: 'cmdk.keywords.tasks',
    path: '/tasks',
    pathPrefix: '/tasks',
  },
  {
    cmdkKey: 'tab.projects',
    icon: FolderKanbanIcon,
    id: 'project',
    keywords: ['projects', 'workspace', 'team'],
    path: '/projects',
    pathPrefix: '/project',
  },
  {
    cmdkKey: 'tab.goals',
    icon: TargetIcon,
    id: 'goals',
    keywords: ['goals', 'objective', 'target', 'agent'],
    path: '/goals',
    pathPrefix: '/goals',
  },
  {
    cmdkKey: 'tab.dashboard',
    icon: LayoutDashboardIcon,
    id: 'dashboard',
    keywords: ['dashboard', 'monitor', 'metrics', 'widget'],
    path: '/dashboard',
    pathPrefix: '/dashboard',
  },
  {
    cmdkKey: 'cmdk.settings',
    icon: Settings,
    id: 'settings',
    keywords: ['settings', 'preferences', 'configuration', 'options'],
    keywordsKey: 'cmdk.keywords.settings',
    path: '/settings',
    pathPrefix: '/settings',
  },
];

/**
 * Get route configuration by id
 */
export const getRouteById = (id: string): NavigationRoute | undefined =>
  NAVIGATION_ROUTES.find((r) => r.id === id);

/**
 * Get navigable routes for CMDK (excludes settings which has separate handling).
 *
 * Image and video share a single "Generation" destination in the app sidebar
 * (see useNavLayout's bottomMenuItems → tab.generation → /image), so the command
 * palette mirrors that: one "Generation" entry pointing at /image, instead of
 * separate "Image" / "AI Video" entries. The merged keywords keep both image and
 * video terms searchable, and reusing tab.generation keeps the label in sync with
 * the sidebar across every locale.
 */
export const getNavigableRoutes = (): NavigationRoute[] =>
  NAVIGATION_ROUTES.filter((r) =>
    ['community', 'image', 'public-documents', 'spaces', 'page', 'memory'].includes(r.id),
  ).map((r) =>
    r.id === 'image'
      ? {
          ...r,
          cmdkKey: 'tab.generation',
          keywords: [
            'generation',
            'generate',
            'image',
            'painting',
            'art',
            'draw',
            'video',
            'seedance',
            'kling',
          ],
          keywordsKey: undefined,
        }
      : r,
  );
