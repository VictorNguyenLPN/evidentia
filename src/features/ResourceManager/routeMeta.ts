import type { LucideIcon } from 'lucide-react';
import { lazy } from 'react';

import { type RouteMeta, routeMeta } from '@/spa/router/routeMeta';

// Route metas load with the router on first paint; keep the file stores out of that graph.
const DocsItemDynamicMeta = lazy(() =>
  import('./ResourceDynamicMeta').then((module) => ({ default: module.DocsItemDynamicMeta })),
);
/** A page or file opened over the Docs home, titled after the item. */
export const createDocsItemRouteMeta = (icon: LucideIcon, titleKey: string): RouteMeta =>
  routeMeta({ DynamicMeta: DocsItemDynamicMeta, icon, titleKey });
