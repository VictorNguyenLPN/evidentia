import { AsyncTaskType } from '@lobechat/types';
import { and, count, desc, eq, gte, ilike, inArray, lte, sum } from 'drizzle-orm';

import { ALL_SCOPE } from '@/const/rbac';
import type { FileItem } from '@/database/schemas';
import { files, knowledgeBaseFiles, knowledgeBases, users } from '@/database/schemas';

import type {
  AsyncTaskErrorResponse,
  BatchGetFilesRequest,
  BatchGetFilesResponse,
  FileAsyncTaskResponse,
  FileDetailResponse,
  FileListQuery,
  FileListResponse,
} from '../../types/file.type';
import { processPaginationConditions } from '../../utils/pagination';
import { projectPublicUser } from '../../utils/public-fields';
import type { FileListItem, FilePermissionResult, FileServiceDeps } from './types';

/**
 * Build WHERE conditions for file queries
 */
export function buildFileWhereConditions(
  deps: FileServiceDeps,
  request: FileListQuery,
  permissionResult: FilePermissionResult,
) {
  const { keyword, fileType, updatedAtStart, updatedAtEnd } = request;
  const conditions = [];

  // Permission conditions
  const permissionWhere = deps.buildPermissionWhere(files, permissionResult.condition);
  if (permissionWhere) conditions.push(permissionWhere);

  // Keyword search
  if (keyword) {
    conditions.push(ilike(files.name, `%${keyword}%`));
  }

  // File type filter
  if (fileType) {
    conditions.push(ilike(files.fileType, `${fileType}%`));
  }

  // Updated time range
  if (updatedAtStart) {
    conditions.push(gte(files.updatedAt, new Date(updatedAtStart)));
  }
  if (updatedAtEnd) {
    conditions.push(lte(files.updatedAt, new Date(updatedAtEnd)));
  }

  return conditions;
}

/**
 * Batch fetch file associated data and build response
 */
export async function buildFileListResponse(
  deps: FileServiceDeps,
  filesResult: FileListItem[],
  needsManualRelationFetch = false,
  hasGlobalPermission = false,
): Promise<FileDetailResponse['file'][]> {
  if (filesResult.length === 0) return [];

  // 1. Deduplicate by fileHash (only keep the first file with the same hash)
  const uniqueFilesByHash = new Map<string, (typeof filesResult)[0]>();
  for (const file of filesResult) {
    const key = file.fileHash || file.id;
    if (!uniqueFilesByHash.has(key)) {
      uniqueFilesByHash.set(key, file);
    }
  }
  const dedupedFiles = Array.from(uniqueFilesByHash.values());

  const fileIds = dedupedFiles.map((file) => file.id);
  const fileHashes = dedupedFiles.map((file) => file.fileHash).filter(Boolean) as string[];

  // Batch query chunk counts and task statuses
  const [chunkCounts, chunkTasks, embeddingTasks] = await Promise.all([
    deps.chunkModel.countByFileIds(fileIds),
    deps.asyncTaskModel.findByIds(
      dedupedFiles.map((file) => file.chunkTaskId).filter(Boolean) as string[],
      AsyncTaskType.Chunking,
    ),
    deps.asyncTaskModel.findByIds(
      dedupedFiles.map((file) => file.embeddingTaskId).filter(Boolean) as string[],
      AsyncTaskType.Embedding,
    ),
  ]);

  // 2. Query users associated with all files having the same hash
  // Only query all users when global permission is available; otherwise only return the current file's user
  const hashUsersMap = new Map<string, any[]>();

  if (hasGlobalPermission && fileHashes.length > 0) {
    // Query all files with the same hash
    const allFilesWithSameHash = await deps.db.query.files.findMany({
      columns: { fileHash: true, userId: true },
      where: inArray(files.fileHash, fileHashes),
    });

    // Collect all user IDs
    const allUserIds = [...new Set(allFilesWithSameHash.map((f) => f.userId))];

    // Query user info
    const allUsers =
      allUserIds.length > 0
        ? await deps.db.query.users.findMany({
            columns: { avatar: true, email: true, fullName: true, id: true, username: true },
            where: inArray(users.id, allUserIds),
          })
        : [];

    // Build hash -> users mapping
    for (const file of allFilesWithSameHash) {
      if (!file.fileHash) continue;
      const user = allUsers.find((u) => u.id === file.userId);
      if (user) {
        if (!hashUsersMap.has(file.fileHash)) {
          hashUsersMap.set(file.fileHash, []);
        }
        // Avoid adding the same user twice
        const existingUsers = hashUsersMap.get(file.fileHash)!;
        if (!existingUsers.some((u) => u.id === user.id)) {
          existingUsers.push(projectPublicUser(user as Parameters<typeof projectPublicUser>[0]));
        }
      }
    }
  }

  // For JOIN queries, need to separately query knowledge base and user info
  let fileKnowledgeBases: any[] = [];
  let usersData: any[] = [];

  if (needsManualRelationFetch) {
    const userIds = [...new Set(dedupedFiles.map((file) => file.userId))];

    [fileKnowledgeBases, usersData] = await Promise.all([
      deps.db
        .select({
          fileId: knowledgeBaseFiles.fileId,
          knowledgeBaseAvatar: knowledgeBases.avatar,
          knowledgeBaseDescription: knowledgeBases.description,
          knowledgeBaseId: knowledgeBases.id,
          knowledgeBaseName: knowledgeBases.name,
        })
        .from(knowledgeBaseFiles)
        .innerJoin(knowledgeBases, eq(knowledgeBaseFiles.knowledgeBaseId, knowledgeBases.id))
        .where(inArray(knowledgeBaseFiles.fileId, fileIds)),
      userIds.length > 0
        ? deps.db.query.users.findMany({
            columns: {
              avatar: true,
              email: true,
              fullName: true,
              id: true,
              username: true,
            },
            where: inArray(users.id, userIds),
          })
        : [],
    ]);
  }

  // Build response data
  return Promise.all(
    dedupedFiles.map(async (file) => {
      const base = await deps.convertToResponse(file);

      const chunkCountItem = chunkCounts.find((c) => c.id === file.id);
      const chunkTask = file.chunkTaskId
        ? chunkTasks.find((task) => task.id === file.chunkTaskId)
        : null;
      const embeddingTask = file.embeddingTaskId
        ? embeddingTasks.find((task) => task.id === file.embeddingTaskId)
        : null;

      // Get knowledge base info
      const knowledgeBasesList = needsManualRelationFetch
        ? fileKnowledgeBases
            .filter((kb) => kb.fileId === file.id)
            .map((kb) => ({
              avatar: kb.knowledgeBaseAvatar,
              description: kb.knowledgeBaseDescription,
              id: kb.knowledgeBaseId,
              name: kb.knowledgeBaseName,
            }))
        : file.knowledgeBases?.map((kb) => kb.knowledgeBase) || [];

      // Get user info
      let fileUsers = [];

      if (hasGlobalPermission && file.fileHash && hashUsersMap.has(file.fileHash)) {
        // Global permission: return all users associated with this hash
        fileUsers = hashUsersMap.get(file.fileHash) || [];
      } else {
        // Non-global permission: only return the current file's user
        const currentUser = needsManualRelationFetch
          ? usersData.find((u) => u.id === file.userId) || null
          : file.user || null;
        if (currentUser) {
          fileUsers = [projectPublicUser(currentUser as Parameters<typeof projectPublicUser>[0])];
        }
      }

      let chunking: FileAsyncTaskResponse | null = null;

      if (chunkTask || chunkCountItem) {
        chunking = {
          count: chunkCountItem?.count ?? null,
          error: (chunkTask?.error as AsyncTaskErrorResponse | null) ?? null,
          id: chunkTask?.id,
          status: (chunkTask?.status as FileAsyncTaskResponse['status']) ?? null,
          type: chunkTask?.type as FileAsyncTaskResponse['type'],
        };
      }

      const embedding: FileAsyncTaskResponse | null = embeddingTask
        ? {
            error: (embeddingTask.error as AsyncTaskErrorResponse | null) ?? null,
            id: embeddingTask.id,
            status: (embeddingTask.status as FileAsyncTaskResponse['status']) ?? null,
            type: embeddingTask.type as FileAsyncTaskResponse['type'],
          }
        : null;

      return {
        ...base,
        chunking,
        embedding,
        knowledgeBases: knowledgeBasesList,
        users: fileUsers,
      };
    }),
  );
}

/**
 * Get file list supporting self, targeted-user, and global scopes
 */
export async function getFileList(
  deps: FileServiceDeps,
  request: FileListQuery,
): Promise<FileListResponse> {
  try {
    // Check whether global permission is available
    const hasGlobalPermission = await deps.hasGlobalPermission('FILE_READ');

    // Determine resource scope for permission check based on request parameters
    // 1. When queryAll=true, use ALL_SCOPE to query all data
    // 2. When userId is specified, query data for that user
    // 3. If querying knowledge base files and global permission exists, use ALL_SCOPE to get all files
    // 4. Otherwise query current user's data
    let resourceInfo: { targetUserId: string } | typeof ALL_SCOPE | undefined;

    if (request.queryAll) {
      resourceInfo = ALL_SCOPE;
    } else if (request.userId) {
      resourceInfo = { targetUserId: request.userId };
    } else if (request.knowledgeBaseId && hasGlobalPermission) {
      // When querying knowledge base files, if global permission exists, can query all files
      resourceInfo = ALL_SCOPE;
    }

    const permissionResult = await deps.resolveOperationPermission('FILE_READ', resourceInfo);

    if (!permissionResult.isPermitted) {
      throw deps.createAuthorizationError(permissionResult.message || '无权访问文件列表');
    }

    deps.log('info', 'Getting file list', {
      ...request,
      hasGlobalPermission,
      queryAll: request.queryAll,
    });

    // Calculate pagination parameters
    const { limit, offset } = processPaginationConditions(request);

    // Build query conditions
    const { knowledgeBaseId } = request;

    // If knowledge base ID is specified, use JOIN query
    if (knowledgeBaseId) {
      const whereConditions = [
        eq(knowledgeBaseFiles.knowledgeBaseId, knowledgeBaseId),
        ...buildFileWhereConditions(deps, request, permissionResult),
      ];

      const whereClause = and(...whereConditions);

      // Use JOIN query for knowledge base associated files
      const baseQuery = deps.db
        .select({ file: files })
        .from(knowledgeBaseFiles)
        .innerJoin(files, eq(knowledgeBaseFiles.fileId, files.id))
        .where(whereClause)
        .orderBy(desc(files.createdAt));

      const listQuery =
        limit !== undefined && offset !== undefined
          ? baseQuery.limit(limit).offset(offset)
          : baseQuery;

      const [records, totalResult] = await Promise.all([
        listQuery,
        deps.db
          .select({ count: count(), totalSize: sum(files.size) })
          .from(knowledgeBaseFiles)
          .innerJoin(files, eq(knowledgeBaseFiles.fileId, files.id))
          .where(whereClause),
      ]);

      const filesResult: FileItem[] = records.map((row) => row.file);
      const total = totalResult[0]?.count || 0;

      // Build response (JOIN query requires manually fetching associated data)
      const responseFiles = await buildFileListResponse(
        deps,
        filesResult,
        true,
        hasGlobalPermission,
      );

      deps.log('info', 'File list retrieved successfully (by knowledgeBase)', {
        count: responseFiles.length,
        knowledgeBaseId,
        total,
      });

      return {
        files: responseFiles,
        total,
        totalSize: totalResult[0]?.totalSize || '0',
      };
    }

    // No knowledge base ID specified, use relational query (auto join user and knowledgeBases)
    const whereConditions = buildFileWhereConditions(deps, request, permissionResult);
    const whereClause = and(...whereConditions);

    // Current files relation does not define user/knowledgeBases, use basic query and manually supplement associated data
    const queryOptions = {
      limit,
      offset,
      orderBy: desc(files.createdAt),
      where: whereClause,
    };

    const [filesResult, totalResult] = await Promise.all([
      deps.db.query.files.findMany(queryOptions),
      deps.db
        .select({ count: count(), totalSize: sum(files.size) })
        .from(files)
        .where(whereClause),
    ]);

    const total = totalResult[0]?.count || 0;

    // Build response (relational query already includes user and knowledgeBases)
    const responseFiles = await buildFileListResponse(deps, filesResult, true, hasGlobalPermission);

    deps.log('info', 'File list retrieved successfully', {
      count: responseFiles.length,
      total,
    });

    return {
      files: responseFiles,
      total,
      totalSize: totalResult[0]?.totalSize || '0',
    };
  } catch (error) {
    deps.handleServiceError(error, '获取文件列表');
  }
}

/**
 * Batch retrieve file details and content
 */
export async function handleQueries(
  deps: FileServiceDeps,
  request: BatchGetFilesRequest,
): Promise<BatchGetFilesResponse> {
  try {
    deps.log('info', 'Starting batch file retrieval', {
      count: request.fileIds.length,
      fileIds: request.fileIds,
    });

    const filesList: BatchGetFilesResponse['files'] = [];
    const failed: BatchGetFilesResponse['failed'] = [];

    // Process all files in parallel
    const promises = request.fileIds.map(async (fileId) => {
      try {
        const fileDetail = await deps.getFileDetail(fileId);

        filesList.push(fileDetail);
      } catch (error) {
        deps.log('error', 'Failed to get file detail', {
          error,
          fileId,
        });

        failed.push({
          error: error instanceof Error ? error.message : 'Unknown error',
          fileId,
        });
      }
    });

    // Wait for all async operations to complete
    await Promise.all(promises);

    const result: BatchGetFilesResponse = {
      failed,
      files: filesList,
      success: filesList.length,
      total: request.fileIds.length,
    };

    deps.log('info', 'Batch file retrieval completed', {
      failed: result.failed.length,
      success: result.success,
      total: result.total,
    });

    return result;
  } catch (error) {
    deps.handleServiceError(error, '批量获取文件详情和内容');
  }
}
