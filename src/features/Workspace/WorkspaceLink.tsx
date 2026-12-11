'use client';

import { type AnchorHTMLAttributes, type Ref } from 'react';
import { Link, type LinkProps } from 'react-router';

import { useActiveWorkspaceSlug } from '@/business/client/hooks/useActiveWorkspaceSlug';
import { useCloseMobileNavDrawer } from '@/features/NavPanel/MobileDrawerContext';
import { isModifierClick } from '@/utils/navigation';

import { buildWorkspaceAwarePath } from './workspaceAwarePath';

export interface WorkspaceLinkProps extends Omit<LinkProps, 'to' | 'ref'> {
  /** When true, do not apply the workspace prefix. */
  escape?: boolean;
  /**
   * Widened to `HTMLElement` so existing sidebar callsites passing a
   * `useState<HTMLElement | null>` setter work without changes.
   */
  ref?: Ref<HTMLElement>;
  /** Same semantics as `<Link to>` but auto-prefixed with the active workspace slug. */
  to: string;
}

const WorkspaceLink = ({ ref, to, escape, onClick, target, ...rest }: WorkspaceLinkProps) => {
  const activeSlug = useActiveWorkspaceSlug();
  const closeDrawer = useCloseMobileNavDrawer();
  const path = buildWorkspaceAwarePath(to, activeSlug, { escape });
  return (
    <Link
      ref={ref as Ref<HTMLAnchorElement>}
      target={target}
      to={path}
      {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)}
      onClick={(event) => {
        onClick?.(event);
        if (
          !event.defaultPrevented &&
          (!target || target === '_self') &&
          event.button === 0 &&
          !isModifierClick(event) &&
          !event.altKey &&
          !event.shiftKey
        ) {
          closeDrawer?.();
        }
      }}
    />
  );
};

WorkspaceLink.displayName = 'WorkspaceLink';

export { WorkspaceLink };
