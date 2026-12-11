import { ProjectModel } from '@/database/models/project';
import { ProjectRepository } from '@/database/repositories/project';
import { deleteProjectKeepingChannels } from '@/server/services/channel/projectMembership';

import { type TrashHandler, TrashRestoreError } from './types';

export const projectHandler: TrashHandler = {
  purge: async ({ db, userId, workspaceId }, root) => {
    const repo = new ProjectRepository(db, userId, workspaceId);
    await deleteProjectKeepingChannels(db, root.resourceId, () =>
      repo.delete(root.resourceId, { trashedOnly: true }),
    );
  },
  restore: async ({ db, userId, workspaceId }, root) => {
    const restored = await new ProjectModel(db, userId, workspaceId).restore(root.resourceId);
    if (!restored) throw new TrashRestoreError('notFound');
  },
  type: 'project',
};
