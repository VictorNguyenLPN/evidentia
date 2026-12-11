import { create } from 'zustand';

import { createReplicaState, type ReplicaState } from '@/libs/replica';
import type { AdminStatus, AdminUserPage } from '@/services/admin';

import { adminUserPageKey, type AdminUserPageParams } from './projection';

export interface AdminState {
  pages: Record<string, AdminUserPage>;
  replica: ReplicaState<AdminUserPage>;
  statuses: Record<string, AdminStatus>;
  statusReplica: ReplicaState<AdminStatus>;
}

export const useAdminStore = create<AdminState>(() => ({
  pages: {},
  replica: createReplicaState(),
  statuses: {},
  statusReplica: createReplicaState(),
}));

export const selectAdminUserPage = (params: AdminUserPageParams) => (state: AdminState) =>
  state.pages[adminUserPageKey(params)];
