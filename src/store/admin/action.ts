import { createReplicaSlice, identityOnlyScope, recordLens } from '@/libs/replica';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import {
  type AdminRole,
  adminService,
  type AdminServiceModelSettings,
  type AdminStatus,
  type AdminUserPage,
} from '@/services/admin';
import { useUserStore } from '@/store/user';
import type { AdminDatabaseSnapshot, AdminDatabaseTable } from '@/types/adminDatabase';

import {
  adminApiCheckResource,
  adminDatabaseResource,
  adminServiceModelResource,
  adminStatusResource,
  type AdminUserPageParams,
  adminUserPageResource,
} from './projection';
import { type AdminState, useAdminStore } from './store';

class AdminActions {
  readonly #api = createReplicaSlice(adminApiCheckResource, {
    fetcher: adminService.checkApi,
    get: useAdminStore.getState,
    set: useAdminStore.setState,
    stateKey: 'apiCheckReplica',
    view: recordLens<AdminState, string>('apiCheckedAt'),
  });

  readonly #pages = createReplicaSlice(adminUserPageResource, {
    effects: {
      onError: (error, _params, { key, scope }) => {
        const { status } = normalizeAsyncError(error);
        if (key !== undefined && (status === 401 || status === 403))
          void this.#pages.remove(key, scope);
      },
    },
    fetcher: ({ offset, search }) => adminService.listUsers(offset, search),
    get: useAdminStore.getState,
    set: useAdminStore.setState,
    stateKey: 'replica',
    view: recordLens<AdminState, AdminUserPage>('pages'),
  });

  readonly #status = createReplicaSlice(adminStatusResource, {
    effects: {
      onError: (error, _params, { key, scope }) => {
        const { status } = normalizeAsyncError(error);
        if (key !== undefined && (status === 401 || status === 403))
          void this.#status.remove(key, scope);
      },
    },
    fetcher: adminService.status,
    get: useAdminStore.getState,
    set: useAdminStore.setState,
    stateKey: 'statusReplica',
    view: recordLens<AdminState, AdminStatus>('statuses'),
  });

  readonly #database = createReplicaSlice(adminDatabaseResource, {
    effects: {
      onError: (error, _params, { key, scope }) => {
        const { status } = normalizeAsyncError(error);
        if (key !== undefined && (status === 401 || status === 403))
          void this.#database.remove(key, scope);
      },
    },
    fetcher: adminService.database,
    get: useAdminStore.getState,
    set: useAdminStore.setState,
    stateKey: 'databaseReplica',
    view: recordLens<AdminState, AdminDatabaseSnapshot>('databases'),
  });

  useFetchDatabase = (viewerId: string) => this.#database.useSync({ viewerId });

  readonly #serviceModels = createReplicaSlice(adminServiceModelResource, {
    fetcher: adminService.serviceModelRecommendations,
    get: useAdminStore.getState,
    set: useAdminStore.setState,
    stateKey: 'serviceModelReplica',
    view: recordLens<AdminState, AdminServiceModelSettings>('serviceModels'),
  });

  useFetchServiceModelRecommendations = (viewerId: string) =>
    this.#serviceModels.useSync({ viewerId });

  setServiceModelRecommendation = async (
    viewerId: string,
    ...args: Parameters<typeof adminService.setServiceModelRecommendation>
  ) => {
    const scope = identityOnlyScope.get();
    await adminService.setServiceModelRecommendation(...args);
    if (scope !== identityOnlyScope.get()) return;
    await Promise.all([
      this.#serviceModels.revalidate(viewerId),
      useUserStore.getState().refreshUserState(),
    ]);
  };

  analyzeTable = async (table: AdminDatabaseTable) => {
    const scope = identityOnlyScope.get();
    await adminService.analyzeTable(table);
    if (scope === identityOnlyScope.get()) await this.#database.revalidate();
  };

  checkGraph = adminService.checkGraph;

  checkVectorCoverage = adminService.checkVectorCoverage;

  fetchPublicLawEmbeddingModels = adminService.fetchPublicLawEmbeddingModels;

  ingestPublicLawBatch = adminService.ingestPublicLawBatch;

  useFetchApiCheck = (viewerId: string) => this.#api.useSync({ viewerId });

  useFetchStatus = (viewerId: string) => this.#status.useSync({ viewerId });

  useFetchUsers = (params: AdminUserPageParams) => this.#pages.useSync(params);

  deleteUser = async (userId: string) => {
    const scope = identityOnlyScope.get();
    await adminService.deleteUser(userId);
    await Promise.all([this.#pages.clearScope(scope), this.#status.clearScope(scope)]);
    if (scope !== identityOnlyScope.get()) return;
    await Promise.all([this.#pages.revalidate(), this.#status.revalidate()]);
  };

  updateRole = async (userId: string, role: AdminRole) => {
    const scope = identityOnlyScope.get();
    await adminService.setRole(userId, role);
    await this.#pages.clearScope(scope);
    if (scope === identityOnlyScope.get()) await this.#pages.revalidate();
  };
}

export const adminActions = new AdminActions();
