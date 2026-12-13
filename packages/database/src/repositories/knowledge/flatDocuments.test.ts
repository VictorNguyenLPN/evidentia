// @vitest-environment node
import { CUSTOM_DOCUMENT_FILE_TYPE, CUSTOM_FOLDER_FILE_TYPE } from '@lobechat/const';
import { FilesTabs, SortType } from '@lobechat/types';
import { expect, it } from 'vitest';

import { getTestDB } from '../../core/getTestDB';
import { documents, files, users } from '../../schemas';
import { KnowledgeRepo } from './index';

const db = await getTestDB();

it('paginates nested documents and files without displaying folders or other users’ rows', async () => {
  const owner = 'flat-documents-owner';
  const otherUser = 'flat-documents-other';
  const source = {
    source: 'internal://resource-test',
    sourceType: 'topic' as const,
    totalCharCount: 0,
    totalLineCount: 0,
  };
  await db.insert(users).values([{ id: owner }, { id: otherUser }]);
  await db.insert(files).values({
    fileType: CUSTOM_DOCUMENT_FILE_TYPE,
    id: 'file_mirror',
    name: 'B document mirror',
    size: 10,
    url: 'internal://document/placeholder',
    userId: owner,
  });
  await db.insert(documents).values([
    {
      ...source,
      fileType: CUSTOM_FOLDER_FILE_TYPE,
      id: 'docs_folder',
      title: 'A folder',
      userId: owner,
    },
    {
      ...source,
      fileId: 'file_mirror',
      fileType: CUSTOM_DOCUMENT_FILE_TYPE,
      id: 'docs_nested',
      parentId: 'docs_folder',
      title: 'B document',
      userId: owner,
    },
    {
      ...source,
      fileType: CUSTOM_DOCUMENT_FILE_TYPE,
      id: 'docs_other',
      title: 'C document',
      userId: otherUser,
    },
  ]);
  await db.insert(files).values({
    fileType: 'text/plain',
    id: 'file_nested',
    name: 'D file',
    parentId: 'docs_folder',
    size: 10,
    url: 'files/nested.txt',
    userId: owner,
  });

  const repo = new KnowledgeRepo(db, owner);
  const query = { flatDocuments: true, limit: 1, sortType: SortType.Asc, sorter: 'name' as const };
  expect(await repo.query(query)).toMatchObject([{ id: 'docs_nested', sourceType: 'document' }]);
  expect((await repo.query({ ...query, offset: 1 })).map((row) => row.id)).toEqual(['file_nested']);
  expect(await repo.query({ ...query, offset: 2 })).toHaveLength(0);
  expect(await repo.query({ ...query, category: FilesTabs.Pages })).toMatchObject([
    { id: 'docs_nested' },
  ]);
  expect(await repo.query({ ...query, category: FilesTabs.Documents })).toMatchObject([
    { id: 'file_nested' },
  ]);
}, 20_000);
