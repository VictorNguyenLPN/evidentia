// @vitest-environment node
import type { LobeChatDatabase } from '@lobechat/database';
import { TRPCError } from '@trpc/server';
import { beforeEach, expect, it, vi } from 'vitest';

import { findReadableFile } from './readableFile';

const spies = vi.hoisted(() => ({
  byId: vi.fn(),
  grants: vi.fn(),
  member: vi.fn(),
  restriction: vi.fn(),
  visible: vi.fn(),
}));

vi.mock('@/database/models/file', () => ({
  FileModel: class {
    static getFileById = spies.byId;
    findById = spies.visible;
  },
}));
vi.mock('@/database/models/workspaceMember', () => ({
  WorkspaceMemberModel: class {
    getMember = spies.member;
  },
}));
vi.mock('@/server/services/enterpriseKnowledge/contentAccess', () => ({
  resolveEnterpriseContentScopes: spies.grants,
}));
vi.mock('@/server/services/knowledgeBaseAccess', () => ({
  assertFileNotInRestrictedKnowledgeBase: spies.restriction,
}));

const db = {} as LobeChatDatabase;
const file = { id: 'file_1', userId: 'owner', workspaceId: 'a', url: 'storage/test' };
beforeEach(() => {
  vi.resetAllMocks();
  spies.byId.mockResolvedValue(file);
  spies.grants.mockResolvedValue(new Map());
  spies.visible.mockResolvedValue(file);
  spies.member.mockResolvedValue({ role: 'member' });
});

it('requires membership, file visibility and library access in the same workspace', async () => {
  await expect(findReadableFile(db, 'reader', file.id, 'a')).resolves.toBe(file);
  expect(spies.restriction).toHaveBeenCalledWith(
    { serverDB: db, userId: 'reader', workspaceId: 'a' },
    file.id,
  );
  await expect(findReadableFile(db, 'reader', file.id, 'b')).resolves.toBeUndefined();
  spies.member.mockResolvedValueOnce(null);
  await expect(findReadableFile(db, 'reader', file.id)).resolves.toBeUndefined();
  spies.visible.mockResolvedValueOnce(null);
  await expect(findReadableFile(db, 'reader', file.id)).resolves.toBeUndefined();
  spies.restriction.mockRejectedValueOnce(new TRPCError({ code: 'FORBIDDEN' }));
  await expect(findReadableFile(db, 'reader', file.id)).resolves.toBeUndefined();
});

it('accepts only the specific shared item and owner in personal scope', async () => {
  const personal = { ...file, workspaceId: null };
  spies.byId.mockResolvedValue(personal);
  for (const grant of [new Map(), new Map([['file_2', 'owner']]), new Map([[file.id, 'other']])]) {
    spies.grants.mockResolvedValueOnce(grant);
    await expect(findReadableFile(db, 'reader', file.id)).resolves.toBeUndefined();
  }
  spies.grants.mockResolvedValueOnce(new Map([[file.id, 'owner']]));
  await expect(findReadableFile(db, 'reader', file.id)).resolves.toBe(personal);
  await expect(findReadableFile(db, 'owner', file.id)).resolves.toBe(personal);
});
