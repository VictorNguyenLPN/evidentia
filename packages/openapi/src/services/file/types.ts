import type { SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

import type { ALL_SCOPE, PERMISSION_ACTIONS } from '@/const/rbac';
import type { AsyncTaskModel } from '@/database/models/asyncTask';
import type { ChunkModel } from '@/database/models/chunk';
import type { DocumentModel } from '@/database/models/document';
import type { FileModel } from '@/database/models/file';
import type { KnowledgeBaseModel } from '@/database/models/knowledgeBase';
import type { FileItem } from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import type { S3 } from '@/server/modules/S3';
import type { DocumentService } from '@/server/services/document';
import type { FileService as CoreFileService } from '@/server/services/file';

import type { TTarget } from '../../types';
import type {
  FileDetailResponse,
  FileListQuery,
  FileListResponse,
  FileParseRequest,
  FileParseResponse,
  PublicFileUploadRequest,
} from '../../types/file.type';

export interface FilePermissionResult {
  condition?: { userId?: string };
  isPermitted: boolean;
  message?: string;
}

export type FileListItem = FileItem & {
  knowledgeBases?: any[];
  user?: any;
};

export interface FileServiceDeps {
  asyncTaskModel: AsyncTaskModel;
  buildPermissionWhere: (
    cols: { userId: AnyPgColumn; workspaceId: AnyPgColumn },
    condition?: { userId?: string },
  ) => SQL | undefined;
  buildWorkspacePayload: <T extends object>(
    base: T,
  ) => T & { userId: string; workspaceId: string | null };
  buildWorkspaceWhere: (cols: { userId: AnyPgColumn; workspaceId: AnyPgColumn }) => SQL;
  chunkModel: ChunkModel;
  convertToResponse: (file: FileItem) => Promise<FileDetailResponse['file']>;
  coreFileService: CoreFileService;
  createAuthorizationError: (message: string) => Error;
  createBusinessError: (message: string) => Error;
  createCommonError: (message: string) => Error;
  createNotFoundError: (message: string) => Error;
  createValidationError: (message: string) => Error;
  db: LobeChatDatabase;
  documentModel: DocumentModel;
  documentService: DocumentService;
  fileModel: FileModel;
  findFileByIdWithPermission: (
    fileId: string,
    permissionResult: { condition?: { userId?: string } },
  ) => Promise<FileItem>;
  getFileDetail: (fileId: string) => Promise<FileDetailResponse>;
  getFileList: (request: FileListQuery) => Promise<FileListResponse>;
  handleServiceError: (error: unknown, operation: string) => never;
  hasGlobalPermission: (permissionKey: keyof typeof PERMISSION_ACTIONS) => Promise<boolean>;
  knowledgeBaseModel: KnowledgeBaseModel;
  log: (level: 'info' | 'warn' | 'error' | 'debug', message: string, data?: any) => void;
  parseFile: (fileId: string, options?: Partial<FileParseRequest>) => Promise<FileParseResponse>;
  resolveOperationPermission: (
    permissionKey: keyof typeof PERMISSION_ACTIONS,
    resourceInfo?: TTarget | typeof ALL_SCOPE,
  ) => Promise<FilePermissionResult>;
  s3Service: S3;
  uploadFile: (file: File, options?: PublicFileUploadRequest) => Promise<FileDetailResponse>;
  userId: string;
  workspaceId?: string;
}
