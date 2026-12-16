import { createReplicaSlice, identityOnlyScope, recordLens } from '@/libs/replica';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import {
  type AdminAuditPage,
  type AdminHealth,
  type AdminOperationPage,
  type AdminProviderImpact,
  type AdminProviderRouting,
  type AdminRoutingPreview,
  adminService,
  type AdminServiceModelSettings,
  type AdminStatus,
  type AdminUsage,
  type AdminUserAction,
  type AdminUserDetails,
  type AdminUserPage,
} from '@/services/admin';
import { useUserStore } from '@/store/user';
import type { AdminDatabaseSnapshot, AdminDatabaseTable } from '@/types/adminDatabase';

import {
  adminApiCheckResource,
  type AdminAuditPageParams,
  adminAuditPageResource,
  adminDatabaseResource,
  adminHealthResource,
  type AdminOperationPageParams,
  adminOperationPageResource,
  type AdminProviderImpactParams,
  adminProviderImpactResource,
  adminProviderRoutingResource,
  type AdminRoutingPreviewParams,
  adminRoutingPreviewResource,
  adminServiceModelResource,
  adminStatusResource,
  adminUsageResource,
  type AdminUserDetailsParams,
  adminUserDetailsResource,
  type AdminUserPageParams,
  adminUserPageResource,
} from './projection';
import { type AdminState, useAdminStore } from './store';

class AdminActions {
  readonly #usage = createReplicaSlice(adminUsageResource, {
    fetcher: ({ days }) => adminService.usage(days),
    get: useAdminStore.getState,
    set: useAdminStore.setState,
    stateKey: 'usageReplica',
    view: recordLens<AdminState, AdminUsage>('usage'),
  });

  useFetchUsage = (params: { days: 7 | 30; viewerId: string }) => this.#usage.useSync(params);

  readonly #health = createReplicaSlice(adminHealthResource, {
    fetcher: adminService.health,
    get: useAdminStore.getState,
    set: useAdminStore.setState,
    stateKey: 'healthReplica',
    view: recordLens<AdminState, AdminHealth>('health'),
  });

  useFetchHealth = (viewerId: string) => this.#health.useSync({ viewerId });

  readonly #routingPreview = createReplicaSlice(adminRoutingPreviewResource, {
    fetcher: ({ provider, model }) => adminService.routingPreview({ provider, model }),
    get: useAdminStore.getState,
    set: useAdminStore.setState,
    stateKey: 'routingPreviewReplica',
    view: recordLens<AdminState, AdminRoutingPreview>('routingPreviewEntries'),
  });

  useFetchRoutingPreview = (params: AdminRoutingPreviewParams | null) =>
    this.#routingPreview.useSync(params);

  readonly #providerImpact = createReplicaSlice(adminProviderImpactResource, {
    fetcher: ({ provider, model }) => adminService.providerImpact(provider, model),
    get: useAdminStore.getState,
    set: useAdminStore.setState,
    stateKey: 'providerImpactReplica',
    view: recordLens<AdminState, AdminProviderImpact>('providerImpactEntries'),
  });

  useFetchProviderImpact = (params: AdminProviderImpactParams | null) =>
    this.#providerImpact.useSync(params);

  readonly #userDetails = createReplicaSlice(adminUserDetailsResource, {
    fetcher: ({ userId }) => adminService.userDetails(userId),
    get: useAdminStore.getState,
    set: useAdminStore.setState,
    stateKey: 'userDetailsReplica',
    view: recordLens<AdminState, AdminUserDetails>('userDetailsEntries'),
  });

  useFetchUserDetails = (params: AdminUserDetailsParams | null) =>
    this.#userDetails.useSync(params);

  readonly #operationPage = createReplicaSlice(adminOperationPageResource, {
    fetcher: ({ offset, kind, state }) => adminService.operations({ offset, kind, state }),
    get: useAdminStore.getState,
    set: useAdminStore.setState,
    stateKey: 'operationPageReplica',
    view: recordLens<AdminState, AdminOperationPage>('operationPageEntries'),
  });

  useFetchOperationPage = (params: AdminOperationPageParams | null) =>
    this.#operationPage.useSync(params, { refreshInterval: 5000 });

  readonly #auditPage = createReplicaSlice(adminAuditPageResource, {
    fetcher: ({ offset, target, action, actorId, from, through }) =>
      adminService.auditEvents({ offset, target, action, actorId, from, through }),
    get: useAdminStore.getState,
    set: useAdminStore.setState,
    stateKey: 'auditPageReplica',
    view: recordLens<AdminState, AdminAuditPage>('auditPageEntries'),
  });

  useFetchAuditPage = (params: AdminAuditPageParams | null) => this.#auditPage.useSync(params);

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
    fetcher: ({ offset, search, role, state, verified }) =>
      adminService.listUsers(offset, search, { role, state, verified }),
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

  readonly #providerRouting = createReplicaSlice(adminProviderRoutingResource, {
    fetcher: adminService.providerRouting,
    get: useAdminStore.getState,
    set: useAdminStore.setState,
    stateKey: 'providerRoutingReplica',
    view: recordLens<AdminState, AdminProviderRouting>('providerRouting'),
  });

  useFetchProviderRouting = (viewerId: string) =>
    this.#providerRouting.useSync({ viewerId }, { enabled: !!viewerId });

  setProviderRouting = async (viewerId: string, enabled: boolean) => {
    const scope = identityOnlyScope.get();
    await adminService.setProviderRouting(enabled);
    if (scope === identityOnlyScope.get()) await this.#providerRouting.revalidate(viewerId);
  };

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
  previewPublicLawSearch = adminService.previewPublicLawSearch;

  startPublicLawIngest = async (...args: Parameters<typeof adminService.startPublicLawIngest>) => {
    const scope = identityOnlyScope.get();
    const job = await adminService.startPublicLawIngest(...args);
    if (scope === identityOnlyScope.get()) await this.#operationPage.revalidate();
    return job;
  };
  controlOperation = async (...args: Parameters<typeof adminService.controlOperation>) => {
    const scope = identityOnlyScope.get();
    await adminService.controlOperation(...args);
    if (scope === identityOnlyScope.get()) await this.#operationPage.revalidate();
  };

  useFetchApiCheck = (viewerId: string) => this.#api.useSync({ viewerId });

  useFetchStatus = (viewerId: string) => this.#status.useSync({ viewerId });

  useFetchUsers = (params: AdminUserPageParams) => this.#pages.useSync(params);

  deleteUser = (userId: string, reason: string) => adminService.deleteUser(userId, reason);

  updateUser = async (userId: string, action: AdminUserAction, reason: string) => {
    const scope = identityOnlyScope.get();
    await adminService.updateUser(userId, action, reason);
    if (scope !== identityOnlyScope.get()) return;
    await Promise.all([this.#pages.revalidate(), this.#userDetails.revalidate()]);
  };
}

export const adminActions = new AdminActions();
