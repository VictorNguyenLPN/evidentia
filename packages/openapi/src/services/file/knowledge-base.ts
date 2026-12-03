import { and, eq, inArray } from 'drizzle-orm';

import { files, knowledgeBaseFiles } from '@/database/schemas';

import type { FileListQuery, FileListResponse } from '../../types/file.type';
import type {
  KnowledgeBaseFileBatchRequest,
  KnowledgeBaseFileListQuery,
  KnowledgeBaseFileOperationResult,
  MoveKnowledgeBaseFilesRequest,
  MoveKnowledgeBaseFilesResponse,
} from '../../types/knowledge-base.type';
import type { FileServiceDeps } from './types';
import { assertOwnedKnowledgeBase } from './validation';

/**
 * Get file list for a specified knowledge base
 * Reuses getFileList query logic but uses KNOWLEDGE_BASE_READ permission
 */
export async function getKnowledgeBaseFileList(
  deps: FileServiceDeps,
  knowledgeBaseId: string,
  request: KnowledgeBaseFileListQuery,
): Promise<FileListResponse> {
  try {
    // Permission check (knowledge base read permission)
    const permissionResult = await deps.resolveOperationPermission('KNOWLEDGE_BASE_READ');

    if (!permissionResult.isPermitted) {
      throw deps.createAuthorizationError(permissionResult.message || '无权访问知识库文件列表');
    }

    // Validate knowledge base access permission and existence
    const knowledgeBase = await deps.knowledgeBaseModel.findById(knowledgeBaseId);
    if (!knowledgeBase) {
      throw deps.createNotFoundError('Knowledge base not found or access denied');
    }

    deps.log('info', 'Getting knowledge base file list', {
      knowledgeBaseId,
      request,
    });

    // Reuse getFileList query logic
    const fileListQuery: FileListQuery = {
      ...request,
      knowledgeBaseId,
    };

    const result = await deps.getFileList(fileListQuery);

    deps.log('info', 'Knowledge base file list retrieved successfully', {
      count: result.files.length,
      knowledgeBaseId,
      total: result.total,
    });

    return result;
  } catch (error) {
    deps.handleServiceError(error, '获取知识库文件列表');
  }
}

/**
 * Batch create associations between knowledge bases and files
 */
export async function addFilesToKnowledgeBase(
  deps: FileServiceDeps,
  knowledgeBaseId: string,
  request: KnowledgeBaseFileBatchRequest,
): Promise<KnowledgeBaseFileOperationResult> {
  try {
    await assertOwnedKnowledgeBase(deps, knowledgeBaseId, 'KNOWLEDGE_BASE_UPDATE');

    const uniqueFileIds = Array.from(new Set(request.fileIds));
    if (uniqueFileIds.length === 0) {
      throw deps.createValidationError('文件ID列表不能为空');
    }

    const ownedFiles = await deps.db.query.files.findMany({
      columns: { id: true },
      where: and(inArray(files.id, uniqueFileIds), deps.buildWorkspaceWhere(files)),
    });
    const ownedIds = ownedFiles.map((file) => file.id);

    const failed = uniqueFileIds
      .filter((fileId) => !ownedIds.includes(fileId))
      .map((fileId) => ({ fileId, reason: '文件不存在或无权访问' }));

    if (ownedIds.length) {
      await deps.db
        .insert(knowledgeBaseFiles)
        .values(
          ownedIds.map((fileId) => ({
            fileId,
            knowledgeBaseId,
            ...deps.buildWorkspacePayload({}),
          })),
        )
        .onConflictDoNothing();
    }

    return {
      failed,
      successed: ownedIds,
    };
  } catch (error) {
    deps.handleServiceError(error, '批量添加知识库文件关联');
  }
}

/**
 * Batch remove associations between knowledge bases and files
 */
export async function removeFilesFromKnowledgeBase(
  deps: FileServiceDeps,
  knowledgeBaseId: string,
  request: KnowledgeBaseFileBatchRequest,
): Promise<KnowledgeBaseFileOperationResult> {
  try {
    const uniqueFileIds = Array.from(new Set(request.fileIds));
    if (uniqueFileIds.length === 0) {
      throw deps.createValidationError('文件ID列表不能为空');
    }

    await assertOwnedKnowledgeBase(deps, knowledgeBaseId, 'KNOWLEDGE_BASE_UPDATE');

    const ownedFiles = await deps.db.query.files.findMany({
      columns: { id: true },
      where: and(inArray(files.id, uniqueFileIds), deps.buildWorkspaceWhere(files)),
    });
    const ownedIds = ownedFiles.map((file) => file.id);

    const failed = uniqueFileIds
      .filter((fileId) => !ownedIds.includes(fileId))
      .map((fileId) => ({ fileId, reason: '文件不存在或无权访问' }));

    if (ownedIds.length) {
      await deps.db
        .delete(knowledgeBaseFiles)
        .where(
          and(
            eq(knowledgeBaseFiles.knowledgeBaseId, knowledgeBaseId),
            deps.buildWorkspaceWhere(knowledgeBaseFiles),
            inArray(knowledgeBaseFiles.fileId, ownedIds),
          ),
        );
    }

    return {
      failed,
      successed: ownedIds,
    };
  } catch (error) {
    deps.handleServiceError(error, '批量移除知识库文件关联');
  }
}

/**
 * Batch move files to another knowledge base
 */
export async function moveFilesBetweenKnowledgeBases(
  deps: FileServiceDeps,
  sourceKnowledgeBaseId: string,
  request: MoveKnowledgeBaseFilesRequest,
): Promise<MoveKnowledgeBaseFilesResponse> {
  try {
    if (sourceKnowledgeBaseId === request.targetKnowledgeBaseId) {
      throw deps.createValidationError('目标知识库不能与源知识库相同');
    }

    // Validate knowledge base ownership
    await assertOwnedKnowledgeBase(deps, sourceKnowledgeBaseId, 'KNOWLEDGE_BASE_UPDATE');
    await assertOwnedKnowledgeBase(deps, request.targetKnowledgeBaseId, 'KNOWLEDGE_BASE_UPDATE');

    // Validate file ownership
    const uniqueFileIds = Array.from(new Set(request.fileIds));

    const ownedFiles = await deps.db.query.files.findMany({
      columns: { id: true },
      where: and(inArray(files.id, uniqueFileIds), deps.buildWorkspaceWhere(files)),
    });

    const ownedIds = ownedFiles.map((file) => file.id);

    const failed: MoveKnowledgeBaseFilesResponse['failed'] = uniqueFileIds
      .filter((fileId) => !ownedIds.includes(fileId))
      .map((fileId) => ({ fileId, reason: '文件不存在或无权访问' }));

    if (!ownedIds.length) {
      return {
        failed,
        successed: [],
      };
    }

    await deps.db.transaction(async (trx) => {
      await trx
        .delete(knowledgeBaseFiles)
        .where(
          and(
            eq(knowledgeBaseFiles.knowledgeBaseId, sourceKnowledgeBaseId),
            deps.buildWorkspaceWhere(knowledgeBaseFiles),
            inArray(knowledgeBaseFiles.fileId, ownedIds),
          ),
        );

      await trx
        .insert(knowledgeBaseFiles)
        .values(
          ownedIds.map((fileId) => ({
            fileId,
            knowledgeBaseId: request.targetKnowledgeBaseId,
            ...deps.buildWorkspacePayload({}),
          })),
        )
        .onConflictDoNothing();
    });

    return {
      failed,
      successed: ownedIds,
    };
  } catch (error) {
    deps.handleServiceError(error, '移动知识库文件');
  }
}
