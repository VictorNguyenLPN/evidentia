export const hasAdminRole = (role: string | null | undefined) =>
  role?.split(',').includes('admin') ?? false;
