import { defineReplica, identityOnlyScope } from '@/libs/replica';
import type { AdminStatus, AdminUserPage } from '@/services/admin';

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
