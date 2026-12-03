import type { FileMetadata } from '@lobechat/types';
import { sha256 } from 'js-sha256';

import type {
  BatchFileUploadRequest,
  BatchFileUploadResponse,
  FileDetailResponse,
  PublicFileUploadRequest,
} from '../../types/file.type';
import type { FileServiceDeps } from './types';
import {
  assertStorageQuota,
  createFileSessionRelation,
  findExistingUserFile,
  generateFileMetadata,
  resolveSessionId,
  validateFile,
} from './validation';

/**
 * Batch file upload
 */
export async function uploadFiles(
  deps: FileServiceDeps,
  request: BatchFileUploadRequest,
): Promise<BatchFileUploadResponse> {
  try {
    const isPermitted = await deps.resolveOperationPermission('FILE_UPLOAD');
    if (!isPermitted.isPermitted) {
      throw deps.createAuthorizationError(isPermitted.message || '无权上传文件');
    }

    const results: BatchFileUploadResponse = {
      failed: [],
      successful: [],
      summary: {
        failed: 0,
        successful: 0,
        total: request.files.length,
      },
    };

    for (const file of request.files) {
      try {
        const result = await deps.uploadFile(file, {
          agentId: request.agentId,
          directory: request.directory,
          knowledgeBaseId: request.knowledgeBaseId,
          sessionId: request.sessionId,
          skipCheckFileType: request.skipCheckFileType,
        });
        results.successful.push(result);
        results.summary.successful++;
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        results.failed.push({
          error: errorMessage,
          name: file.name,
        });
        results.summary.failed++;
        deps.log('warn', 'File upload failed in batch', {
          error: errorMessage,
          name: file.name,
        });
      }
    }

    return results;
  } catch (error) {
    deps.handleServiceError(error, '批量上传文件');
  }
}

/**
 * Single file upload with hash deduplication, quota enforcement, S3 persistence, and session linking
 */
export async function uploadFile(
  deps: FileServiceDeps,
  file: File,
  options: PublicFileUploadRequest = {},
): Promise<FileDetailResponse> {
  try {
    const isPermitted = await deps.resolveOperationPermission('FILE_UPLOAD');

    if (!isPermitted.isPermitted) {
      throw deps.createAuthorizationError(isPermitted.message || '无权上传文件');
    }

    deps.log('info', 'Starting public file upload', {
      directory: options.directory,
      name: file.name,
      size: file.size,
      type: file.type,
    });

    // 1. Validate file
    await validateFile(deps.createBusinessError, file, options.skipCheckFileType);

    // 2. Calculate file hash
    const fileArrayBuffer = await file.arrayBuffer();
    const hash = sha256(fileArrayBuffer);
    const resolvedSessionId = await resolveSessionId(deps, options);

    // 3. Check if file already exists (deduplication logic)
    if (!options.skipDeduplication) {
      const existingFileCheck = await deps.fileModel.checkHash(hash);

      if (existingFileCheck.isExist) {
        deps.log('info', 'Public file already exists, checking user file record', {
          existingUrl: existingFileCheck.url,
          hash,
          name: file.name,
        });

        // Check if the current user already has a record for this file
        const existingUserFile = await findExistingUserFile(deps, hash);

        if (existingUserFile) {
          // Re-requesting a record the caller already owns adds no bytes, so
          // the quota gate below is deliberately skipped here.
          // User already has this file record, return directly
          deps.log('info', 'User already has this public file record', {
            fileId: existingUserFile.id,
            name: existingUserFile.name,
          });

          // If sessionId is provided (supports agentId resolution), create file-session association
          if (resolvedSessionId) {
            await createFileSessionRelation(deps, existingUserFile.id, resolvedSessionId);
            deps.log('info', 'Existing public file associated with session', {
              fileId: existingUserFile.id,
              sessionId: resolvedSessionId,
            });
          }

          return await deps.getFileDetail(existingUserFile.id);
        } else {
          // File exists in global table but user has no record, create user file record
          deps.log('info', 'Public file exists globally, creating user file record', {
            hash,
            name: file.name,
          });

          const fileRecord = {
            chunkTaskId: null,
            clientId: null,
            embeddingTaskId: null,
            fileHash: hash,
            fileType: file.type,
            knowledgeBaseId: options.knowledgeBaseId,
            metadata: existingFileCheck.metadata as FileMetadata,
            name: file.name,
            size: file.size,
            url: existingFileCheck.url || '',
            userId: deps.userId,
          };

          // Skip inserting into global table since it already exists
          const createResult = await deps.db.transaction(async (tx) => {
            await assertStorageQuota(deps, file.size, existingFileCheck.url || '', tx);

            return deps.fileModel.create(fileRecord, false, tx);
          });

          // If sessionId is provided (supports agentId resolution), create file-session association
          if (resolvedSessionId) {
            await createFileSessionRelation(deps, createResult.id, resolvedSessionId);
            deps.log('info', 'Deduplicated public file associated with session', {
              fileId: createResult.id,
              sessionId: resolvedSessionId,
            });
          }

          deps.log('info', 'Deduplicated public file created successfully', {
            fileId: createResult.id,
            path: existingFileCheck.url,
            sessionId: resolvedSessionId,
            size: file.size,
            url: existingFileCheck.url,
          });

          return await deps.getFileDetail(createResult.id);
        }
      }
    }

    // 4. File does not exist, proceed with normal upload flow
    const metadata = generateFileMetadata(file, options.directory);
    const fileBuffer = Buffer.from(fileArrayBuffer);

    // 7. Save file record to database
    const fileRecord = {
      chunkTaskId: null,
      clientId: null,
      embeddingTaskId: null,
      fileHash: hash,
      fileType: file.type,
      knowledgeBaseId: options.knowledgeBaseId,
      metadata,
      name: file.name,
      size: file.size,
      url: metadata.path,
      userId: deps.userId,
    };

    // Reject an obviously over-quota upload before spending the transfer. The
    // authoritative check runs again under the owner lock once the bytes land,
    // because only that one is atomic with the row it authorizes.
    await assertStorageQuota(deps, file.size, metadata.path);

    // 5. Upload to S3
    await deps.s3Service.uploadBuffer(metadata.path, fileBuffer, file.type);

    const createResult = await deps.db
      .transaction(async (tx) => {
        await assertStorageQuota(deps, file.size, metadata.path, tx);

        return deps.fileModel.create(fileRecord, true, tx);
      })
      .catch(async (error) => {
        await deps.s3Service.deleteFile(metadata.path).catch(() => {});
        throw error;
      });

    // If sessionId is provided (supports agentId resolution), create file-session association
    if (resolvedSessionId) {
      await createFileSessionRelation(deps, createResult.id, resolvedSessionId);
      deps.log('info', 'Public file associated with session', {
        fileId: createResult.id,
        sessionId: resolvedSessionId,
      });
    }

    return await deps.getFileDetail(createResult.id);
  } catch (error) {
    deps.handleServiceError(error, '上传文件');
  }
}
