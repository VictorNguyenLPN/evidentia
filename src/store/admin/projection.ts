import type { ServiceModelRef } from '@lobechat/types';

import { defineReplica, identityOnlyScope } from '@/libs/replica';
import type {
  AdminAuditFilters,
  AdminAuditPage,
  AdminHealth,
  AdminOperationFilters,
  AdminOperationPage,
  AdminProviderImpact,
  AdminProviderRouting,
  AdminRoutingPreview,
  AdminServiceModelSettings,
  AdminStatus,
  AdminUsage,
  AdminUserDetails,
  AdminUserFilters,
  AdminUserPage,
} from '@/services/admin';
import type { AdminDatabaseSnapshot } from '@/types/adminDatabase';

export interface AdminUserPageParams extends AdminUserFilters {
  offset: number;
  search: string;
  viewerId: string;
}

export const adminUserPageKey = ({
  offset,
  search,
  viewerId,
  role,
  state,
  verified,
}: AdminUserPageParams) => JSON.stringify([viewerId, offset, search, role, state, verified]);

export const adminUserPageResource = defineReplica<AdminUserPageParams, AdminUserPage>({
  key: adminUserPageKey,
  name: 'adminUserPage',
  scope: identityOnlyScope,
  storage: 'memory',
  version: 1,
});

export const adminStatusResource = defineReplica<{ viewerId: string }, AdminStatus>({
  key: ({ viewerId }) => viewerId,
  name: 'adminStatus',
  scope: identityOnlyScope,
  storage: 'memory',
  version: 1,
});

export const adminApiCheckResource = defineReplica<{ viewerId: string }, string>({
  key: ({ viewerId }) => viewerId,
  name: 'adminApiCheck',
  scope: identityOnlyScope,
  storage: 'memory',
  version: 1,
});

export const adminDatabaseResource = defineReplica<{ viewerId: string }, AdminDatabaseSnapshot>({
  key: ({ viewerId }) => viewerId,
  name: 'adminDatabase',
  scope: identityOnlyScope,
  storage: 'memory',
  version: 1,
});

export const adminServiceModelResource = defineReplica<
  { viewerId: string },
  AdminServiceModelSettings
>({
  key: ({ viewerId }) => viewerId,
  name: 'adminServiceModelRecommendations',
  scope: identityOnlyScope,
  storage: 'memory',
  version: 1,
});

export const adminProviderRoutingResource = defineReplica<
  { viewerId: string },
  AdminProviderRouting
>({
  key: ({ viewerId }) => viewerId,
  name: 'adminProviderRouting',
  scope: identityOnlyScope,
  storage: 'memory',
  version: 1,
});

export type AdminAuditPageParams = { viewerId: string } & AdminAuditFilters;

export const adminAuditPageResource = defineReplica<AdminAuditPageParams, AdminAuditPage>({
  key: ({ viewerId, offset, action, actorId, target, from, before, through }) =>
    JSON.stringify([viewerId, offset, action, actorId, target, from, before, through]),
  name: 'adminAuditPage',
  scope: identityOnlyScope,
  storage: 'memory',
  version: 1,
});

export type AdminOperationPageParams = { viewerId: string } & AdminOperationFilters;

export const adminOperationPageResource = defineReplica<
  AdminOperationPageParams,
  AdminOperationPage
>({
  key: ({ viewerId, offset, kind, state }) => JSON.stringify([viewerId, offset, kind, state]),
  name: 'adminOperationPage',
  scope: identityOnlyScope,
  storage: 'memory',
  version: 1,
});

export type AdminUserDetailsParams = { viewerId: string } & { userId: string };

export const adminUserDetailsResource = defineReplica<AdminUserDetailsParams, AdminUserDetails>({
  key: ({ viewerId, userId }) => JSON.stringify([viewerId, userId]),
  name: 'adminUserDetails',
  scope: identityOnlyScope,
  storage: 'memory',
  version: 1,
});

export type AdminProviderImpactParams = { viewerId: string } & { provider: string; model?: string };

export const adminProviderImpactResource = defineReplica<
  AdminProviderImpactParams,
  AdminProviderImpact
>({
  key: ({ viewerId, provider, model }) => JSON.stringify([viewerId, provider, model]),
  name: 'adminProviderImpact',
  scope: identityOnlyScope,
  storage: 'memory',
  version: 1,
});

export type AdminRoutingPreviewParams = { viewerId: string } & ServiceModelRef;

export const adminRoutingPreviewResource = defineReplica<
  AdminRoutingPreviewParams,
  AdminRoutingPreview
>({
  key: ({ viewerId, provider, model }) => JSON.stringify([viewerId, provider, model]),
  name: 'adminRoutingPreview',
  scope: identityOnlyScope,
  storage: 'memory',
  version: 1,
});

export const adminHealthResource = defineReplica<{ viewerId: string }, AdminHealth>({
  key: ({ viewerId }) => viewerId,
  name: 'adminHealth',
  scope: identityOnlyScope,
  storage: 'memory',
  version: 1,
});

export const adminUsageResource = defineReplica<{ days: 7 | 30; viewerId: string }, AdminUsage>({
  key: ({ days, viewerId }) => JSON.stringify([viewerId, days]),
  name: 'adminUsage',
  scope: identityOnlyScope,
  storage: 'memory',
  version: 1,
});
