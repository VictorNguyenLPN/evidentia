import { create } from 'zustand';

import { createReplicaState, type ReplicaState } from '@/libs/replica';
import type { AdminServiceModelSettings, AdminStatus, AdminUserPage } from '@/services/admin';
import type { AdminDatabaseSnapshot } from '@/types/adminDatabase';

import { adminUserPageKey, type AdminUserPageParams } from './projection';

export interface AdminState {
  apiCheckedAt: Record<string, string>;
  apiCheckReplica: ReplicaState<string>;
  databaseReplica: ReplicaState<AdminDatabaseSnapshot>;
  databases: Record<string, AdminDatabaseSnapshot>;
  pages: Record<string, AdminUserPage>;
  replica: ReplicaState<AdminUserPage>;
  serviceModelReplica: ReplicaState<AdminServiceModelSettings>;
  serviceModels: Record<string, AdminServiceModelSettings>;
  statuses: Record<string, AdminStatus>;
  statusReplica: ReplicaState<AdminStatus>;
}

export const useAdminStore = create<AdminState>(() => ({
  apiCheckedAt: {},
  apiCheckReplica: createReplicaState(),
  databaseReplica: createReplicaState(),
  databases: {},
  pages: {},
  replica: createReplicaState(),
  serviceModelReplica: createReplicaState(),
  serviceModels: {},
  statuses: {},
  statusReplica: createReplicaState(),
}));

export const selectAdminUserPage = (params: AdminUserPageParams) => (state: AdminState) =>
  state.pages[adminUserPageKey(params)];
