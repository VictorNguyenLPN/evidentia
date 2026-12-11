// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { trashProject } = vi.hoisted(() => ({ trashProject: vi.fn() }));

vi.mock('@/database/core/dbAdaptor', () => ({
  getServerDB: vi.fn(function () {
    return {};
  }),
}));

vi.mock('@/business/server/trpc-middlewares/rbacPermission', () => ({
  withScopedPermission: vi.fn(function () {
    return (opts: any) => opts.next({ ctx: opts.ctx });
  }),
}));

vi.mock('@/server/services/trash', () => ({
  TrashService: vi.fn(function () {
    return { trashProject };
  }),
}));

const { projectRouter } = await import('./project');

const caller = () => projectRouter.createCaller({ userId: 'owner', workspaceId: 'ws-1' } as never);

describe('project.delete', () => {
  beforeEach(() => {
    trashProject.mockReset();
  });

  it('moves an accessible project to Trash', async () => {
    trashProject.mockResolvedValue({ id: 'project-1' });

    await expect(caller().delete({ id: 'project-1' })).resolves.toMatchObject({
      data: { id: 'project-1' },
      success: true,
    });
    expect(trashProject).toHaveBeenCalledWith('project-1');
  });

  it('reports a project the caller cannot delete as not found', async () => {
    trashProject.mockResolvedValue(null);

    await expect(caller().delete({ id: 'project-1' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});
