import type { EVIDENTIA_SERVICE_MODEL_ROLES, ServiceModelRef } from '@lobechat/types';

import { lambdaClient } from '@/libs/trpc/client';
import type {
  AdminDatabaseGraph,
  AdminDatabaseSnapshot,
  AdminDatabaseTable,
  AdminGraphCheck,
  AdminLegalEmbeddingCoverage,
  AdminPublicLawIngestInput,
} from '@/types/adminDatabase';

export type AdminRole = 'admin' | 'user';

export interface AdminUser {
  blocked: boolean;
  createdAt: Date;
  email: string | null;
  emailVerified: boolean;
  fileCount: number;
  id: string;
  messageCount: number;
  name: string | null;
  role: AdminRole;
  tokenCount: number;
}

export interface AdminUserPage {
  total: number;
  users: AdminUser[];
}

export type AdminUserAction = AdminRole | 'ban' | 'unban' | 'revoke';
export interface AdminUserFilters {
  role?: AdminRole;
  state?: 'active' | 'blocked';
  verified?: boolean;
}

export interface AdminAuditFilters {
  action?: string;
  actorId?: string;
  before?: string;
  from?: string;
  offset: number;
  target?: string;
  through?: string;
}

export type AdminOperationKind = 'deleteUser' | 'publicLawEmbedding';
export type AdminOperationState =
  'queued' | 'running' | 'pausing' | 'paused' | 'failed' | 'done' | 'cancelled';
export interface AdminOperationFilters {
  kind?: AdminOperationKind;
  offset: number;
  state?: AdminOperationState;
}

const quiet = { context: { showNotification: false } };

export const adminService = {
  analyzeTable: (table: AdminDatabaseTable): Promise<void> =>
    lambdaClient.admin.analyzeTable.mutate({ table }, { context: { showNotification: false } }),
  auditEvents: (filters: AdminAuditFilters) => lambdaClient.admin.auditEvents.query(filters, quiet),
  checkApi: async (): Promise<string> => {
    const response = await fetch('/api/version', {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('Could not verify the API response');
    const payload: unknown = await response.json();
    if (
      !payload ||
      typeof payload !== 'object' ||
      !('version' in payload) ||
      typeof payload.version !== 'string'
    ) {
      throw new Error('Invalid API version response');
    }
    return new Date().toISOString();
  },
  checkGraph: (graph: AdminDatabaseGraph): Promise<AdminGraphCheck> =>
    lambdaClient.admin.checkGraph.mutate({ graph }, { context: { showNotification: false } }),
  checkVectorCoverage: (): Promise<AdminLegalEmbeddingCoverage> =>
    lambdaClient.admin.checkVectorCoverage.mutate(undefined, {
      context: { showNotification: false },
    }),
  database: (): Promise<AdminDatabaseSnapshot> =>
    lambdaClient.admin.database.query(undefined, { context: { showNotification: false } }),
  health: () => lambdaClient.admin.health.query(undefined, quiet),
  controlOperation: (id: string, action: 'pause' | 'resume' | 'cancel') =>
    lambdaClient.admin.controlOperation.mutate({ action, id }, quiet),
  deleteUser: (userId: string, reason: string) =>
    lambdaClient.admin.deleteUser.mutate({ reason, userId }, quiet),
  startPublicLawIngest: (input: Pick<AdminPublicLawIngestInput, 'selection'>) =>
    lambdaClient.admin.startPublicLawIngest.mutate(input, quiet),
  listUsers: (offset: number, search: string, filters?: AdminUserFilters): Promise<AdminUserPage> =>
    lambdaClient.admin.users.query({ offset, search, ...filters }, quiet),
  operations: (filters: AdminOperationFilters) =>
    lambdaClient.admin.operations.query(filters, quiet),
  providerImpact: (provider: string, model?: string) =>
    lambdaClient.admin.providerImpact.query({ model, provider }, quiet),
  previewPublicLawSearch: (selection: ServiceModelRef, dimensions: number, query: string) =>
    lambdaClient.admin.previewPublicLawSearch.mutate({ dimensions, query, selection }, quiet),
  providerRouting: () =>
    lambdaClient.admin.providerRouting.query(undefined, {
      context: { showNotification: false },
    }),
  serviceModelRecommendations: () =>
    lambdaClient.admin.serviceModelRecommendations.query(undefined, {
      context: { showNotification: false },
    }),
  routingPreview: (ref: ServiceModelRef) => lambdaClient.admin.routingPreview.query(ref, quiet),
  setProviderRouting: (enabled: boolean) =>
    lambdaClient.admin.setProviderRouting.mutate(
      { enabled },
      {
        context: { showNotification: false },
      },
    ),
  setServiceModelRecommendation: (
    role: (typeof EVIDENTIA_SERVICE_MODEL_ROLES)[number],
    selection: ServiceModelRef | null,
  ) =>
    lambdaClient.admin.setServiceModelRecommendation.mutate(
      { role, selection },
      { context: { showNotification: false } },
    ),
  status: () =>
    lambdaClient.admin.status.query(undefined, { context: { showNotification: false } }),
  updateUser: (userId: string, action: AdminUserAction, reason: string) =>
    lambdaClient.admin.updateUser.mutate({ action, reason, userId }, quiet),
  usage: (days: 7 | 30) => lambdaClient.admin.usage.query({ days }, quiet),
  userDetails: (userId: string) => lambdaClient.admin.userDetails.query({ userId }, quiet),
};

export type AdminHealth = Awaited<ReturnType<typeof adminService.health>>;
export type AdminUsage = Awaited<ReturnType<typeof adminService.usage>>;

export type AdminStatus = Awaited<ReturnType<typeof adminService.status>>;

export type AdminProviderRouting = Awaited<ReturnType<typeof adminService.providerRouting>>;
export type AdminAuditPage = Awaited<ReturnType<typeof adminService.auditEvents>>;
export type AdminOperationPage = Awaited<ReturnType<typeof adminService.operations>>;
export type AdminUserDetails = Awaited<ReturnType<typeof adminService.userDetails>>;
export type AdminProviderImpact = Awaited<ReturnType<typeof adminService.providerImpact>>;
export type AdminRoutingPreview = Awaited<ReturnType<typeof adminService.routingPreview>>;

export type AdminServiceModelSettings = Awaited<
  ReturnType<typeof adminService.serviceModelRecommendations>
>;
