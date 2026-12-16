import type { EVIDENTIA_SERVICE_MODEL_ROLES, ServiceModelRef } from '@lobechat/types';

import { authAdmin } from '@/libs/better-auth/authClient';
import { lambdaClient } from '@/libs/trpc/client';
import type {
  AdminDatabaseGraph,
  AdminDatabaseSnapshot,
  AdminDatabaseTable,
  AdminGraphCheck,
  AdminLegalEmbeddingCoverage,
  AdminPublicLawIngestBatch,
  AdminPublicLawIngestInput,
  AdminPublicLawProviderInput,
} from '@/types/adminDatabase';

export type AdminRole = 'admin' | 'user';

export interface AdminUser {
  email: string | null;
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

export const adminService = {
  analyzeTable: (table: AdminDatabaseTable): Promise<void> =>
    lambdaClient.admin.analyzeTable.mutate({ table }, { context: { showNotification: false } }),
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
  deleteUser: (userId: string) =>
    lambdaClient.admin.deleteUser.mutate({ userId }, { context: { showNotification: false } }),
  fetchPublicLawEmbeddingModels: (input: AdminPublicLawProviderInput): Promise<string[]> =>
    lambdaClient.admin.fetchPublicLawEmbeddingModels.mutate(input, {
      context: { showNotification: false },
    }),
  ingestPublicLawBatch: (input: AdminPublicLawIngestInput): Promise<AdminPublicLawIngestBatch> =>
    lambdaClient.admin.ingestPublicLawBatch.mutate(input, { context: { showNotification: false } }),
  listUsers: (offset: number, search: string): Promise<AdminUserPage> =>
    lambdaClient.admin.users.query({ offset, search }, { context: { showNotification: false } }),
  serviceModelRecommendations: () =>
    lambdaClient.admin.serviceModelRecommendations.query(undefined, {
      context: { showNotification: false },
    }),
  setRole: async (userId: string, role: AdminRole): Promise<void> => {
    const { error } = await authAdmin.setRole({ role, userId });
    if (error) throw error;
  },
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
};

export type AdminStatus = Awaited<ReturnType<typeof adminService.status>>;

export type AdminServiceModelSettings = Awaited<
  ReturnType<typeof adminService.serviceModelRecommendations>
>;
