'use client';

import { useCallback } from 'react';

import { onboardingSelectors } from '@/store/user/selectors';
import { type UserInitializationState } from '@/types/user';
import { buildOnboardingRedirectUrl } from '@/utils/onboardingRedirect';

const DEFER_REDIRECT_PREFIXES = ['/invite'];

// `/a/:slugOrId` (agent-share visitor page) is deliberately NOT listed: a
// user who followed a share link should reach the shared agent, not be
// bounced into onboarding first.
// `verify-im` must stay listed: binding an IM account lets that platform start
// agent runs, which an un-onboarded account cannot use, so the binding link
// detours through onboarding and returns via `callbackUrl`.
const RESERVED_FIRST_SEGMENTS = new Set([
  'agent',
  'apps',
  'community',
  'devtools',
  'eval',
  'goal',
  'goals',
  'group',
  'image',
  'laws',
  'marketplace',
  'me',
  'memory',
  'next-auth',
  'onboarding',
  'page',
  'projects',
  'public',
  'public-documents',
  'private',
  'resource',
  'settings',
  'share',
  'signin',
  'signup',
  'spaces',
  'subscription',
  'task',
  'tasks',
  'verify-im',
  'video',
]);

const FIRST_SEGMENT_REGEX = /^\/([^/?#]+)/;

const isPathUnder = (pathname: string, prefix: string): boolean =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

const parseFirstSegment = (pathname: string): string | null => {
  const match = pathname.match(FIRST_SEGMENT_REGEX);
  return match ? match[1] : null;
};

/**
 * Defer the onboarding redirect when the path is a workspace-scoped route
 * (first segment is a workspace slug, i.e. not one of the reserved app
 * segments) or an explicitly deferred prefix like `/invite`. Reserved
 * first segments (e.g. `/agent`, `/settings`) fall through to the normal
 * onboarding check.
 */
export const shouldDeferOnboardingRedirect = (pathname: string): boolean => {
  if (DEFER_REDIRECT_PREFIXES.some((prefix) => isPathUnder(pathname, prefix))) return true;

  const first = parseFirstSegment(pathname);

  return !!first && !RESERVED_FIRST_SEGMENTS.has(first);
};

interface OnboardingRedirectInput {
  pathname: string;
  search: string;
  state: Pick<UserInitializationState, 'onboarding'>;
}

/**
 * Resolve where a user who has not finished account onboarding
 * (`users.onboarding.finishedAt`) must go, or `undefined` to stay.
 */
export const getOnboardingRedirectUrl = ({
  pathname,
  search,
  state,
}: OnboardingRedirectInput): string | undefined => {
  if (!onboardingSelectors.needsOnboarding(state)) return;
  if (pathname.startsWith('/onboarding')) return;
  if (shouldDeferOnboardingRedirect(pathname)) return;

  // Thread the page the user was on so onboarding finish points return there
  return buildOnboardingRedirectUrl(pathname + search);
};

export const useUserStateRedirect = () =>
  useCallback((state: UserInitializationState) => {
    const { pathname, search } = window.location;
    const redirectUrl = getOnboardingRedirectUrl({
      pathname,
      search,
      state,
    });

    if (redirectUrl) window.location.href = redirectUrl;
  }, []);
