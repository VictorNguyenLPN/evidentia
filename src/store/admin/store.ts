import { create } from 'zustand';

import { createReplicaState, type ReplicaState } from '@/libs/replica';
import type {
  AdminAuditPage,
  AdminHealth,
  AdminOperationPage,
  AdminProviderImpact,
  AdminProviderRouting,
  AdminRoutingPreview,
  AdminServiceModelSettings,
  AdminStatus,
  AdminUsage,
  AdminUserDetails,
  AdminUserPage,
} from '@/services/admin';
import type { AdminDatabaseSnapshot } from '@/types/adminDatabase';

import { adminUserPageKey, type AdminUserPageParams } from './projection';

export interface AdminState {
  apiCheckedAt: Record<string, string>;
  apiCheckReplica: ReplicaState<string>;
  auditPageEntries: Record<string, AdminAuditPage>;
  auditPageReplica: ReplicaState<AdminAuditPage>;
  databaseReplica: ReplicaState<AdminDatabaseSnapshot>;
  databases: Record<string, AdminDatabaseSnapshot>;
  health: Record<string, AdminHealth>;
  healthReplica: ReplicaState<AdminHealth>;
  operationPageEntries: Record<string, AdminOperationPage>;
  operationPageReplica: ReplicaState<AdminOperationPage>;
  pages: Record<string, AdminUserPage>;
  providerImpactEntries: Record<string, AdminProviderImpact>;
  providerImpactReplica: ReplicaState<AdminProviderImpact>;
  providerRouting: Record<string, AdminProviderRouting>;
  providerRoutingReplica: ReplicaState<AdminProviderRouting>;
  replica: ReplicaState<AdminUserPage>;
  routingPreviewEntries: Record<string, AdminRoutingPreview>;
  routingPreviewReplica: ReplicaState<AdminRoutingPreview>;
  serviceModelReplica: ReplicaState<AdminServiceModelSettings>;
  serviceModels: Record<string, AdminServiceModelSettings>;
  statuses: Record<string, AdminStatus>;
  statusReplica: ReplicaState<AdminStatus>;
  usage: Record<string, AdminUsage>;
  usageReplica: ReplicaState<AdminUsage>;
  userDetailsEntries: Record<string, AdminUserDetails>;
  userDetailsReplica: ReplicaState<AdminUserDetails>;
}

export const useAdminStore = create<AdminState>(() => ({
  apiCheckedAt: {},
  apiCheckReplica: createReplicaState(),
  auditPageEntries: {},
  auditPageReplica: createReplicaState(),
  databaseReplica: createReplicaState(),
  databases: {},
  health: {},
  healthReplica: createReplicaState(),
  operationPageEntries: {},
  operationPageReplica: createReplicaState(),
  pages: {},
  providerImpactEntries: {},
  providerImpactReplica: createReplicaState(),
  providerRouting: {},
  providerRoutingReplica: createReplicaState(),
  replica: createReplicaState(),
  routingPreviewEntries: {},
  routingPreviewReplica: createReplicaState(),
  serviceModelReplica: createReplicaState(),
  serviceModels: {},
  statuses: {},
  statusReplica: createReplicaState(),
  usage: {},
  usageReplica: createReplicaState(),
  userDetailsEntries: {},
  userDetailsReplica: createReplicaState(),
}));

export const selectAdminUserPage = (params: AdminUserPageParams) => (state: AdminState) =>
  state.pages[adminUserPageKey(params)];
