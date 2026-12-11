import { AsyncTaskStatus } from '@lobechat/types';

import { isChunkingUnsupported } from '@/utils/isChunkingUnsupported';

import type {
  FileChunkRequest,
  FileChunkResponse,
  FileParseRequest,
  FileParseResponse,
} from '../../types/file.type';
import type { FileServiceDeps } from './types';

/**
 * Parse file content
 */
export async function parseFile(
  deps: FileServiceDeps,
  fileId: string,
  options: Partial<FileParseRequest> = {},
): Promise<FileParseResponse> {
  try {
    // 1. Permission check
    const permissionResult = await deps.resolveOperationPermission('FILE_READ', {
      targetFileId: fileId,
    });

    if (!permissionResult.isPermitted) {
      throw deps.createAuthorizationError(permissionResult.message || '无权访问此文件');
    }

    // 2. Query file
    const file = await deps.findFileByIdWithPermission(fileId, permissionResult);

    // 3. Check if file type supports parsing
    if (isChunkingUnsupported(file.fileType)) {
      throw deps.createBusinessError(
        `File type '${file.fileType}' does not support content parsing`,
      );
    }

    // 4. Check if file has already been parsed (if not skipping existing)
    if (!options.skipExist) {
      const existingDocument = await deps.documentModel.findByFileId(fileId);
      if (existingDocument) {
        deps.log('info', 'File already parsed, returning existing result', { fileId });

        return {
          content: existingDocument.content as string,
          fileId,
          fileType: file.fileType,
          metadata: {
            pages: existingDocument.pages?.length || 0,
            title: existingDocument.title || undefined,
            totalCharCount: existingDocument.totalCharCount || undefined,
            totalLineCount: existingDocument.totalLineCount || undefined,
          },
          name: file.name,
          parseStatus: 'completed',
          parsedAt: existingDocument.createdAt.toISOString(),
        };
      }
    }

    deps.log('info', 'Starting file parsing', {
      fileId,
      fileType: file.fileType,
      name: file.name,
      skipExist: options.skipExist,
    });

    try {
      // 5. Use DocumentService to parse file
      const document = await deps.documentService.parseFile(fileId);

      deps.log('info', 'File parsed successfully', {
        contentLength: document.content?.length || 0,
        fileId,
        pages: document.pages,
        totalCharCount: document.totalCharCount,
      });

      // 6. Return parse result
      return {
        content: document.content || '',
        fileId,
        fileType: file.fileType,
        metadata: {
          pages: document.pages?.length || 0,
          title: document.title || undefined,
          totalCharCount: document.totalCharCount || undefined,
          totalLineCount: document.totalLineCount || undefined,
        },
        name: file.name,
        parseStatus: 'completed',
        parsedAt: new Date().toISOString(),
      };
    } catch (parseError) {
      const errorMessage =
        parseError instanceof Error ? parseError.message : 'Unknown parsing error';

      deps.log('error', 'File parsing failed', {
        error: errorMessage,
        fileId,
        name: file.name,
      });

      // Return failure result
      return {
        content: '',
        error: errorMessage,
        fileId,
        fileType: file.fileType,
        name: file.name,
        parseStatus: 'failed',
        parsedAt: new Date().toISOString(),
      };
    }
  } catch (error) {
    deps.handleServiceError(error, '解析文件');
  }
}

/**
 * Create chunking task (optionally auto-trigger embedding)
 */
export async function createChunkTask(
  deps: FileServiceDeps,
  fileId: string,
  req: Partial<FileChunkRequest> = {},
): Promise<FileChunkResponse> {
  try {
    // Permission: file update is sufficient
    const permissionResult = await deps.resolveOperationPermission('FILE_UPDATE', {
      targetFileId: fileId,
    });
    if (!permissionResult.isPermitted) {
      throw deps.createAuthorizationError(permissionResult.message || '无权操作该文件');
    }

    const file = await deps.findFileByIdWithPermission(fileId, permissionResult);

    if (isChunkingUnsupported(file.fileType)) {
      throw deps.createBusinessError(`File type '${file.fileType}' does not support chunking`);
    }

    // Trigger async chunking task (lazy import ChunkService to avoid circular dependency overhead)
    const { ChunkService } = await import('@/server/services/chunk');
    const chunkService = new ChunkService(deps.db, deps.userId, deps.workspaceId);

    const chunkTaskId = await chunkService.asyncParseFileToChunks(fileId, {
      skipExist: req.skipExist,
    });

    let embeddingTaskId: string | null | undefined = null;
    if (req.autoEmbedding) {
      embeddingTaskId = await chunkService.asyncEmbeddingFileChunks(fileId);
    }

    deps.log('info', 'Chunk task created', {
      autoEmbedding: !!req.autoEmbedding,
      chunkTaskId,
      embeddingTaskId,
      fileId,
    });

    return {
      chunkTaskId: chunkTaskId || null,
      embeddingTaskId: embeddingTaskId || null,
      fileId,
      message: 'Task created',
      success: true,
    };
  } catch (error) {
    deps.handleServiceError(error, '创建分块任务');
  }
}

/**
 * Query file chunking and embedding task status
 */
export async function getFileChunkStatus(deps: FileServiceDeps, fileId: string) {
  try {
    // Permission: file read is sufficient
    const permissionResult = await deps.resolveOperationPermission('FILE_READ', {
      targetFileId: fileId,
    });

    if (!permissionResult.isPermitted) {
      throw deps.createAuthorizationError(permissionResult.message || '无权访问此文件');
    }

    const file = await deps.findFileByIdWithPermission(fileId, permissionResult);

    const [chunkCount, chunkTask, embeddingTask] = await Promise.all([
      deps.chunkModel.countByFileId(fileId),
      file.chunkTaskId ? deps.asyncTaskModel.findById(file.chunkTaskId) : Promise.resolve(null),
      file.embeddingTaskId
        ? deps.asyncTaskModel.findById(file.embeddingTaskId)
        : Promise.resolve(null),
    ]);

    return {
      chunkCount,
      chunkingError: (chunkTask?.error as any) || null,
      chunkingStatus: (chunkTask?.status as AsyncTaskStatus | null | undefined) || null,
      embeddingError: (embeddingTask?.error as any) || null,
      embeddingStatus: (embeddingTask?.status as AsyncTaskStatus | null | undefined) || null,
      finishEmbedding: embeddingTask?.status === AsyncTaskStatus.Success,
    };
  } catch (error) {
    deps.handleServiceError(error, '查询文件分块状态');
  }
}
