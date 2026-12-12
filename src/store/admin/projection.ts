import { defineReplica, identityOnlyScope } from '@/libs/replica';
import type { AdminServiceModelSettings, AdminStatus, AdminUserPage } from '@/services/admin';
import type { AdminDatabaseSnapshot } from '@/types/adminDatabase';

export interface AdminUserPageParams {
  offset: number;
  search: string;
  viewerId: string;
}

export const adminUserPageKey = ({ offset, search, viewerId }: AdminUserPageParams) =>
  JSON.stringify([viewerId, offset, search]);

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
