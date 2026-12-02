import type { FileMetadata } from '@lobechat/types';
import { and, eq } from 'drizzle-orm';

import { businessFileUploadCheck } from '@/business/server/lambda-routers/file';
import type { PERMISSION_ACTIONS } from '@/const/rbac';
import type { FileItem } from '@/database/schemas';
import { agentsToSessions, files, filesToSessions, knowledgeBases } from '@/database/schemas';
import type { Transaction } from '@/database/types';
import { nanoid } from '@/utils/uuid';

import type { FileDetailResponse, PublicFileUploadRequest } from '../../types/file.type';
import { projectPublicFile } from '../../utils/public-fields';
import type { FileServiceDeps } from './types';

const MAX_UPLOAD_SIZE_BYTES = 100 * 1024 * 1024;
const MAX_FILENAME_LENGTH = 255;

const ALLOWED_MIME_PREFIXES = [
  'image/',
  'video/',
  'audio/',
  'text/',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/x-yaml',
  'application/yaml',
  'application/json',
];

// Additional validation based on file extension (for handling generic types like application/octet-stream)
const ALLOWED_FILE_EXTENSIONS = [
  '.yaml',
  '.yml',
  '.json',
  '.txt',
  '.md',
  '.xml',
  '.csv',
  '.tsv',
  '.ipynb',
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.bmp',
  '.webp',
  '.svg',
  '.mp4',
  '.avi',
  '.mov',
  '.wmv',
  '.flv',
  '.webm',
  '.mp3',
  '.wav',
  '.ogg',
  '.aac',
  '.flac',
  '.m4a',
];

/**
 * Ensure a full URL is obtained, avoiding duplicate concatenation
 * Checks whether the URL is already a full URL; if not, generates the full URL
 */
export async function ensureFullUrl(deps: FileServiceDeps, url?: string): Promise<string> {
  if (!url) {
    return '';
  }

  // Check if URL is already a full URL (backward compatible with historical data)
  if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
    return url; // Already a full URL, return directly
  } else {
    // Relative path, generate full URL
    return await deps.coreFileService.getFullFileUrl(url);
  }
}

/**
 * Convert to upload response format
 */
export async function convertToResponse(
  deps: FileServiceDeps,
  file: FileItem,
): Promise<FileDetailResponse['file']> {
  const fullUrl = await ensureFullUrl(deps, file.url);

  return {
    ...projectPublicFile(file),
    url: fullUrl || file.url,
  };
}

/**
 * Validate knowledge base ownership (only allows the current user's knowledge bases)
 */
export async function assertOwnedKnowledgeBase(
  deps: FileServiceDeps,
  knowledgeBaseId: string,
  action: keyof typeof PERMISSION_ACTIONS,
) {
  const permissionResult = await deps.resolveOperationPermission(action, {
    targetKnowledgeBaseId: knowledgeBaseId,
  });
  if (!permissionResult.isPermitted) {
    throw deps.createAuthorizationError(permissionResult.message || '无权访问知识库文件');
  }

  const knowledgeBase = await deps.db.query.knowledgeBases.findFirst({
    where: and(eq(knowledgeBases.id, knowledgeBaseId), deps.buildWorkspaceWhere(knowledgeBases)),
  });

  if (!knowledgeBase) {
    throw deps.createNotFoundError('知识库不存在或无权访问');
  }

  // `KNOWLEDGE_BASE_UPDATE:all` is a curation scope (restricted-KB
  // visibility / permission management) that admins also hold, so it must
  // not bypass the row gate. Mirror the lambda routers' creator/owner
  // check — `KNOWLEDGE_BASE_DELETE:all` is owner-only in the role matrix.
  if (
    deps.workspaceId &&
    knowledgeBase.userId !== deps.userId &&
    !(await deps.hasGlobalPermission('KNOWLEDGE_BASE_DELETE'))
  ) {
    throw deps.createAuthorizationError('仅创建者或工作区所有者可修改此知识库');
  }

  return knowledgeBase;
}

/**
 * This surface streams the whole payload through the request body rather than
 * a pre-signed URL, so there is no reservation to hold: the size is known up
 * front and the server owns the write. Check the quota directly instead, once
 * per path that actually adds bytes. The transaction is what lets the business
 * slot lock the owner row, so admission and the row it authorizes cannot
 * interleave with a concurrent upload.
 */
export async function assertStorageQuota(
  deps: FileServiceDeps,
  size: number,
  url: string,
  transaction?: Transaction,
): Promise<void> {
  try {
    await businessFileUploadCheck({
      actualSize: size,
      inputSize: size,
      transaction,
      url,
      userId: deps.userId,
      workspaceId: deps.workspaceId,
    });
  } catch (error) {
    // The business slot rejects with a tRPC FORBIDDEN. Without this mapping
    // `handleServiceError` would wrap it as a generic business error and the
    // caller would see a 500 for an over-quota upload.
    if ((error as { code?: string })?.code !== 'FORBIDDEN') throw error;

    throw deps.createAuthorizationError(
      error instanceof Error ? error.message : 'File storage is beyond the plan limit',
    );
  }
}

/**
 * Validate file size, filename length, MIME prefix, and extension
 */
export async function validateFile(
  createBusinessError: (message: string) => Error,
  file: File,
  skipCheckFileType = false,
): Promise<void> {
  // File size limit (100MB)
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    throw createBusinessError(
      `File size exceeds maximum limit of ${MAX_UPLOAD_SIZE_BYTES / 1024 / 1024}MB`,
    );
  }

  // Filename length limit
  if (file.name.length > MAX_FILENAME_LENGTH) {
    throw createBusinessError('Filename is too long (max 255 characters)');
  }

  // Check file type (if check is not skipped)
  if (!skipCheckFileType) {
    const isAllowed = ALLOWED_MIME_PREFIXES.some((type) => file.type.startsWith(type));
    const fileExtension = file.name.toLowerCase().slice(Math.max(0, file.name.lastIndexOf('.')));
    const isExtensionAllowed = ALLOWED_FILE_EXTENSIONS.includes(fileExtension);

    // If file type is not allowed but extension is allowed (handles application/octet-stream cases)
    if (!isAllowed && !isExtensionAllowed) {
      throw createBusinessError(`File type '${file.type}' is not supported`);
    }
  }
}

/**
 * Generate file metadata
 */
export function generateFileMetadata(file: File, directory?: string): FileMetadata {
  const now = new Date();
  const datePath = now.toISOString().slice(0, 10); // YYYY-MM-DD
  const dir = directory || 'uploads';
  const filename = `${nanoid()}_${file.name}`;
  const path = `${dir}/${datePath}/${filename}`;

  return {
    date: now.toISOString(),
    dirname: dir,
    filename,
    path,
  };
}

/**
 * Resolve sessionId from upload request (agentId takes priority, sessionId as fallback)
 */
export async function resolveSessionId(
  deps: FileServiceDeps,
  options: PublicFileUploadRequest,
): Promise<string | undefined> {
  if (!options.agentId) {
    return options.sessionId;
  }

  const relation = await deps.db.query.agentsToSessions.findFirst({
    columns: { sessionId: true },
    where: and(
      eq(agentsToSessions.agentId, options.agentId),
      deps.buildWorkspaceWhere(agentsToSessions),
    ),
  });

  if (!relation) {
    deps.log('warn', 'No session relation found for agent, fallback to sessionId', {
      agentId: options.agentId,
      sessionId: options.sessionId,
    });
    return options.sessionId;
  }

  return relation.sessionId;
}

/**
 * Create file-session association
 */
export async function createFileSessionRelation(
  deps: FileServiceDeps,
  fileId: string,
  sessionId: string,
): Promise<void> {
  try {
    await deps.db
      .insert(filesToSessions)
      .values({
        fileId,
        sessionId,
        ...deps.buildWorkspacePayload({}),
      })
      .onConflictDoNothing();

    deps.log('info', 'File-session relation created', {
      fileId,
      sessionId,
      userId: deps.userId,
    });
  } catch (error) {
    deps.handleServiceError(error, '创建文件和会话的关联关系');
  }
}

/**
 * Find whether the user already has a file record for the specified hash
 */
export async function findExistingUserFile(
  deps: FileServiceDeps,
  hash: string,
): Promise<FileItem | null> {
  try {
    const existingFile = await deps.db.query.files.findFirst({
      where: and(eq(files.fileHash, hash), deps.buildWorkspaceWhere(files)),
    });

    return existingFile || null;
  } catch (error) {
    deps.handleServiceError(error, '查找用户是否已有指定哈希的文件记录');
  }
}

/**
 * Query a single file based on permission result
 */
export async function findFileByIdWithPermission(
  deps: FileServiceDeps,
  fileId: string,
  permissionResult: { condition?: { userId?: string } },
): Promise<FileItem> {
  const whereConditions = [eq(files.id, fileId)];
  const permissionWhere = deps.buildPermissionWhere(files, permissionResult.condition);
  if (permissionWhere) whereConditions.push(permissionWhere);

  const file = await deps.db.query.files.findFirst({
    where: and(...whereConditions),
  });

  if (!file) {
    throw deps.createCommonError('File not found');
  }

  return file;
}
