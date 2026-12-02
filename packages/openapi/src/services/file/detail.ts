import { and, eq } from 'drizzle-orm';

import { knowledgeBaseFiles } from '@/database/schemas';

import type { DeletedResource } from '../../types/common.type';
import type { FileDetailResponse, FileUrlRequest, FileUrlResponse } from '../../types/file.type';
import type { FileServiceDeps } from './types';

/**
 * Get file detail
 */
export async function getFileDetail(
  deps: FileServiceDeps,
  fileId: string,
): Promise<FileDetailResponse> {
  try {
    // Permission check
    const permissionResult = await deps.resolveOperationPermission('FILE_READ', {
      targetFileId: fileId,
    });

    if (!permissionResult.isPermitted) {
      throw deps.createAuthorizationError(permissionResult.message || '无权访问此文件');
    }

    const file = await deps.findFileByIdWithPermission(fileId, permissionResult);

    // Check if the file is an image
    const isImage = file.fileType.startsWith('image/');

    const convertedFile = await deps.convertToResponse(file);

    if (!isImage) {
      // Non-image file: get parse result
      try {
        const parseResult = await deps.parseFile(fileId, { skipExist: true });

        return {
          file: convertedFile,
          parsed: parseResult,
        };
      } catch (parseError) {
        // If parsing fails, still return file details without parse result
        deps.log('warn', 'Failed to parse file content', {
          error: parseError,
          fileId,
        });

        return {
          file: convertedFile,
          parsed: {
            error: parseError instanceof Error ? parseError.message : 'Unknown error',
            fileId,
            fileType: file.fileType,
            name: file.name,
            parseStatus: 'failed',
          },
        };
      }
    }

    return {
      file: convertedFile,
    };
  } catch (error) {
    deps.handleServiceError(error, '获取文件详情');
  }
}

/**
 * Get file pre-signed access URL
 */
export async function getFileUrl(
  deps: FileServiceDeps,
  fileId: string,
  options: FileUrlRequest = {},
): Promise<FileUrlResponse> {
  try {
    // Permission check
    const permissionResult = await deps.resolveOperationPermission('FILE_READ', {
      targetFileId: fileId,
    });

    if (!permissionResult.isPermitted) {
      throw deps.createAuthorizationError(permissionResult.message || '无权访问此文件');
    }

    const file = await deps.findFileByIdWithPermission(fileId, permissionResult);

    // Set expiry time (default 1 hour)
    const expiresIn = options.expiresIn || 3600;

    // Use S3 service to generate pre-signed URL
    const signedUrl = await deps.s3Service.createPreSignedUrlForPreview(file.url, expiresIn);

    // Calculate expiry timestamp
    const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();

    deps.log('info', 'File URL generated successfully', {
      expiresIn,
      fileId,
      name: file.name,
    });

    return {
      expiresAt,
      expiresIn,
      fileId,
      name: file.name,
      url: signedUrl,
    };
  } catch (error) {
    deps.handleServiceError(error, '获取文件URL');
  }
}

/**
 * Delete file
 */
export async function deleteFile(deps: FileServiceDeps, fileId: string): Promise<DeletedResource> {
  try {
    const permissionResult = await deps.resolveOperationPermission('FILE_DELETE', {
      targetFileId: fileId,
    });

    if (!permissionResult.isPermitted) {
      throw deps.createAuthorizationError(permissionResult.message || '无权删除此文件');
    }

    const file = await deps.findFileByIdWithPermission(fileId, permissionResult);

    // Delete S3 file
    await deps.coreFileService.deleteFile(file.url);

    // Delete database record and associated chunks / global_files
    await deps.fileModel.delete(fileId);

    deps.log('info', 'File deleted successfully', { fileId, key: file.url });

    return { deleted: true, id: fileId };
  } catch (error) {
    deps.handleServiceError(error, '删除文件');
  }
}

/**
 * Update file
 * PATCH /files/:id
 */
export async function updateFile(
  deps: FileServiceDeps,
  fileId: string,
  updateData: { knowledgeBaseId?: string | null },
): Promise<FileDetailResponse> {
  try {
    // 1. Permission check
    const permissionResult = await deps.resolveOperationPermission('FILE_UPDATE', {
      targetFileId: fileId,
    });
    if (!permissionResult.isPermitted) {
      throw deps.createAuthorizationError(permissionResult.message || '无权更新文件');
    }

    // 2. Verify the file exists and is writable by the caller.
    await deps.findFileByIdWithPermission(fileId, permissionResult);

    // 3. Handle knowledge base association
    if ('knowledgeBaseId' in updateData) {
      await deps.db.transaction(async (trx) => {
        // Delete the existing knowledge base association within the active workspace scope.
        await trx
          .delete(knowledgeBaseFiles)
          .where(
            and(
              eq(knowledgeBaseFiles.fileId, fileId),
              deps.buildWorkspaceWhere(knowledgeBaseFiles),
            ),
          );

        // If a new knowledge base ID is provided, create a new association
        if (updateData.knowledgeBaseId) {
          // Validate that the knowledge base exists and the user has access
          const knowledgeBase = await deps.knowledgeBaseModel.findById(updateData.knowledgeBaseId);

          if (!knowledgeBase) {
            throw deps.createNotFoundError('知识库不存在或无权访问');
          }

          await trx.insert(knowledgeBaseFiles).values({
            fileId,
            knowledgeBaseId: updateData.knowledgeBaseId,
            ...deps.buildWorkspacePayload({}),
          });
        }
      });
    }

    // 4. Get updated file detail
    const updatedFile = await deps.getFileDetail(fileId);

    return updatedFile;
  } catch (error) {
    deps.handleServiceError(error, '更新文件');
  }
}
