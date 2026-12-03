import { AsyncTaskModel } from '@/database/models/asyncTask';
import { ChunkModel } from '@/database/models/chunk';
import { DocumentModel } from '@/database/models/document';
import { FileModel } from '@/database/models/file';
import { KnowledgeBaseModel } from '@/database/models/knowledgeBase';
import type { FileItem } from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import type { S3 } from '@/server/modules/S3';
import { FileS3 } from '@/server/modules/S3';
import { DocumentService } from '@/server/services/document';
import { FileService as CoreFileService } from '@/server/services/file';

import { BaseService } from '../common/base.service';
import type { DeletedResource } from '../types/common.type';
import type {
  BatchFileUploadRequest,
  BatchFileUploadResponse,
  BatchGetFilesRequest,
  BatchGetFilesResponse,
  FileChunkRequest,
  FileChunkResponse,
  FileDetailResponse,
  FileListQuery,
  FileListResponse,
  FileParseRequest,
  FileParseResponse,
  FileUrlRequest,
  FileUrlResponse,
  PublicFileUploadRequest,
} from '../types/file.type';
import type {
  KnowledgeBaseFileBatchRequest,
  KnowledgeBaseFileListQuery,
  KnowledgeBaseFileOperationResult,
  MoveKnowledgeBaseFilesRequest,
  MoveKnowledgeBaseFilesResponse,
} from '../types/knowledge-base.type';
import {
  deleteFile as deleteFileImpl,
  getFileDetail as getFileDetailImpl,
  getFileUrl as getFileUrlImpl,
  updateFile as updateFileImpl,
} from './file/detail';
import {
  addFilesToKnowledgeBase as addFilesToKnowledgeBaseImpl,
  getKnowledgeBaseFileList as getKnowledgeBaseFileListImpl,
  moveFilesBetweenKnowledgeBases as moveFilesBetweenKnowledgeBasesImpl,
  removeFilesFromKnowledgeBase as removeFilesFromKnowledgeBaseImpl,
} from './file/knowledge-base';
import { getFileList as getFileListImpl, handleQueries as handleQueriesImpl } from './file/list';
import {
  createChunkTask as createChunkTaskImpl,
  getFileChunkStatus as getFileChunkStatusImpl,
  parseFile as parseFileImpl,
} from './file/parsing';
import type { FileServiceDeps } from './file/types';
import { uploadFile as uploadFileImpl, uploadFiles as uploadFilesImpl } from './file/upload';
import {
  convertToResponse as convertToResponseImpl,
  findFileByIdWithPermission as findFileByIdWithPermissionImpl,
} from './file/validation';

/**
 * File upload service class
 * Handles file upload and management functionality in server mode
 */
export class FileUploadService extends BaseService {
  private fileModel: FileModel;
  private documentModel: DocumentModel;
  private coreFileService: CoreFileService;
  private documentService: DocumentService;
  private s3Service: S3;
  private chunkModel: ChunkModel;
  private asyncTaskModel: AsyncTaskModel;
  private knowledgeBaseModel: KnowledgeBaseModel;
  // Lazy import ChunkService to avoid circular dependency overhead
  // Note: ChunkService is only available in server-side environments

  constructor(db: LobeChatDatabase, userId: string, workspaceId?: string) {
    super(db, userId, workspaceId);
    this.fileModel = new FileModel(db, userId, workspaceId);
    this.documentModel = new DocumentModel(db, userId, workspaceId);
    this.coreFileService = new CoreFileService(db, userId!, workspaceId);
    this.documentService = new DocumentService(db, userId, workspaceId);
    this.s3Service = new FileS3();
    this.chunkModel = new ChunkModel(db, userId, workspaceId);
    this.asyncTaskModel = new AsyncTaskModel(db, userId, workspaceId);
    this.knowledgeBaseModel = new KnowledgeBaseModel(db, userId, workspaceId);
  }

  /**
   * Resolve runtime collaborators on every call so instance monkey-patches in tests stay active.
   */
  private getDeps(): FileServiceDeps {
    return {
      asyncTaskModel: this.asyncTaskModel,
      buildPermissionWhere: (cols, condition) => this.buildPermissionWhere(cols, condition),
      buildWorkspacePayload: (base) => this.buildWorkspacePayload(base),
      buildWorkspaceWhere: (cols) => this.buildWorkspaceWhere(cols),
      chunkModel: this.chunkModel,
      convertToResponse: (file) => this.convertToResponse(file),
      coreFileService: this.coreFileService,
      createAuthorizationError: (message) => this.createAuthorizationError(message),
      createBusinessError: (message) => this.createBusinessError(message),
      createCommonError: (message) => this.createCommonError(message),
      createNotFoundError: (message) => this.createNotFoundError(message),
      createValidationError: (message) => this.createValidationError(message),
      db: this.db,
      documentModel: this.documentModel,
      documentService: this.documentService,
      fileModel: this.fileModel,
      findFileByIdWithPermission: (fileId, permissionResult) =>
        this.findFileByIdWithPermission(fileId, permissionResult),
      getFileDetail: (fileId) => this.getFileDetail(fileId),
      getFileList: (request) => this.getFileList(request),
      handleServiceError: (error, operation) => this.handleServiceError(error, operation),
      hasGlobalPermission: (permissionKey) => this.hasGlobalPermission(permissionKey),
      knowledgeBaseModel: this.knowledgeBaseModel,
      log: (level, message, data) => this.log(level, message, data),
      parseFile: (fileId, options) => this.parseFile(fileId, options),
      resolveOperationPermission: (permissionKey, resourceInfo) =>
        this.resolveOperationPermission(permissionKey, resourceInfo),
      s3Service: this.s3Service,
      uploadFile: (file, options) => this.uploadFile(file, options),
      userId: this.userId,
      workspaceId: this.workspaceId,
    };
  }

  private async convertToResponse(file: FileItem): Promise<FileDetailResponse['file']> {
    return convertToResponseImpl(this.getDeps(), file);
  }

  private async findFileByIdWithPermission(
    fileId: string,
    permissionResult: { condition?: { userId?: string } },
  ): Promise<FileItem> {
    return findFileByIdWithPermissionImpl(this.getDeps(), fileId, permissionResult);
  }

  /**
   * Batch file upload
   */
  async uploadFiles(request: BatchFileUploadRequest): Promise<BatchFileUploadResponse> {
    return uploadFilesImpl(this.getDeps(), request);
  }

  /**
   * Get file list
   */
  async getFileList(request: FileListQuery): Promise<FileListResponse> {
    return getFileListImpl(this.getDeps(), request);
  }

  /**
   * Get file list for a specified knowledge base
   */
  async getKnowledgeBaseFileList(
    knowledgeBaseId: string,
    request: KnowledgeBaseFileListQuery,
  ): Promise<FileListResponse> {
    return getKnowledgeBaseFileListImpl(this.getDeps(), knowledgeBaseId, request);
  }

  /**
   * Batch create associations between knowledge bases and files
   */
  async addFilesToKnowledgeBase(
    knowledgeBaseId: string,
    request: KnowledgeBaseFileBatchRequest,
  ): Promise<KnowledgeBaseFileOperationResult> {
    return addFilesToKnowledgeBaseImpl(this.getDeps(), knowledgeBaseId, request);
  }

  /**
   * Batch remove associations between knowledge bases and files
   */
  async removeFilesFromKnowledgeBase(
    knowledgeBaseId: string,
    request: KnowledgeBaseFileBatchRequest,
  ): Promise<KnowledgeBaseFileOperationResult> {
    return removeFilesFromKnowledgeBaseImpl(this.getDeps(), knowledgeBaseId, request);
  }

  /**
   * Batch move files to another knowledge base
   */
  async moveFilesBetweenKnowledgeBases(
    sourceKnowledgeBaseId: string,
    request: MoveKnowledgeBaseFilesRequest,
  ): Promise<MoveKnowledgeBaseFilesResponse> {
    return moveFilesBetweenKnowledgeBasesImpl(this.getDeps(), sourceKnowledgeBaseId, request);
  }

  /**
   * Get file detail
   */
  async getFileDetail(fileId: string): Promise<FileDetailResponse> {
    return getFileDetailImpl(this.getDeps(), fileId);
  }

  /**
   * Get file pre-signed access URL
   */
  async getFileUrl(fileId: string, options: FileUrlRequest = {}): Promise<FileUrlResponse> {
    return getFileUrlImpl(this.getDeps(), fileId, options);
  }

  /**
   * File upload
   */
  async uploadFile(file: File, options: PublicFileUploadRequest = {}): Promise<FileDetailResponse> {
    return uploadFileImpl(this.getDeps(), file, options);
  }

  /**
   * Parse file content
   */
  async parseFile(
    fileId: string,
    options: Partial<FileParseRequest> = {},
  ): Promise<FileParseResponse> {
    return parseFileImpl(this.getDeps(), fileId, options);
  }

  /**
   * Create chunking task (optionally auto-trigger embedding)
   */
  async createChunkTask(
    fileId: string,
    req: Partial<FileChunkRequest> = {},
  ): Promise<FileChunkResponse> {
    return createChunkTaskImpl(this.getDeps(), fileId, req);
  }

  /**
   * Query file chunking and embedding task status
   */
  async getFileChunkStatus(fileId: string) {
    return getFileChunkStatusImpl(this.getDeps(), fileId);
  }

  /**
   * Delete file
   */
  async deleteFile(fileId: string): Promise<DeletedResource> {
    return deleteFileImpl(this.getDeps(), fileId);
  }

  /**
   * Batch retrieve file details and content
   */
  async handleQueries(request: BatchGetFilesRequest): Promise<BatchGetFilesResponse> {
    return handleQueriesImpl(this.getDeps(), request);
  }

  /**
   * Update file
   * PATCH /files/:id
   */
  async updateFile(
    fileId: string,
    updateData: { knowledgeBaseId?: string | null },
  ): Promise<FileDetailResponse> {
    return updateFileImpl(this.getDeps(), fileId, updateData);
  }
}
