import { authAdmin } from '@/libs/better-auth/authClient';
import { lambdaClient } from '@/libs/trpc/client';

export type AdminRole = 'admin' | 'user';

export interface AdminUser {
  email: string | null;
  id: string;
  name: string | null;
  role: AdminRole;
}

export interface AdminUserPage {
  total: number;
  users: AdminUser[];
}

export const adminService = {
  listUsers: (offset: number, search: string): Promise<AdminUserPage> =>
    lambdaClient.admin.users.query({ offset, search }, { context: { showNotification: false } }),
  setRole: async (userId: string, role: AdminRole): Promise<void> => {
    const { error } = await authAdmin.setRole({ role, userId });
    if (error) throw error;
  },
  status: () =>
    lambdaClient.admin.status.query(undefined, { context: { showNotification: false } }),
};

export type AdminStatus = Awaited<ReturnType<typeof adminService.status>>;
