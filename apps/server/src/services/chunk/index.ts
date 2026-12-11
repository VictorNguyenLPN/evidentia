import { type LobeChatDatabase } from '@lobechat/database';
import { TRPCError } from '@trpc/server';

import { FILE_PARSE_SIZE_LIMIT_ERROR_MESSAGE, MAX_FILE_PARSE_SIZE } from '@/const/file';
import { AsyncTaskModel } from '@/database/models/asyncTask';
import { ChunkModel } from '@/database/models/chunk';
import { FileModel } from '@/database/models/file';
import { getChunkingLoaderType } from '@/libs/document-loaders/loaderType';
import { type ChunkContentParams } from '@/server/modules/ContentChunk';
import { ContentChunk } from '@/server/modules/ContentChunk';
import {
  AsyncTaskError,
  AsyncTaskErrorType,
  AsyncTaskStatus,
  AsyncTaskType,
  FILE_INDEXING_STOPPED,
  type FileIndexingAction,
  type FileIndexingStage,
} from '@/types/asyncTask';

import { createIndexingAttempt, fileIndexTaskKey } from './indexingAttempt';

const isRunning = (status?: string | null) =>
  status === AsyncTaskStatus.Pending || status === AsyncTaskStatus.Processing;

const staleTask = () =>
  new TRPCError({ code: 'CONFLICT', message: 'The current indexing task has changed.' });

export class ChunkService {
  private userId: string;
  private workspaceId?: string;
  private chunkClient: ContentChunk;
  private fileModel: FileModel;
  private asyncTaskModel: AsyncTaskModel;

  constructor(serverDB: LobeChatDatabase, userId: string, workspaceId?: string) {
    this.userId = userId;
    this.workspaceId = workspaceId;

    this.chunkClient = new ContentChunk();

    this.fileModel = new FileModel(serverDB, userId, workspaceId);
    this.asyncTaskModel = new AsyncTaskModel(serverDB, userId, workspaceId);
  }

  async chunkContent(params: ChunkContentParams) {
    return this.chunkClient.chunkContent(params);
  }

  async controlFileIndexing(
    fileId: string,
    stage: FileIndexingStage,
    action: FileIndexingAction,
    expectedTaskId: string | null,
    options?: { embedAfterChunking?: boolean; expectedEmbeddingTaskId?: string | null },
  ) {
    if (stage === 'chunk' && (action === 'stop' || action === 'resume'))
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Stop and resume are only available for embedding.',
      });
    if (options?.embedAfterChunking && (stage !== 'chunk' || action !== 'restart'))
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Running both stages requires restarting chunking.',
      });

    const kind = fileIndexTaskKey(stage);
    const newTaskId = await this.fileModel.withIndexingLock(fileId, async (file, tx) => {
      if (!file) throw new TRPCError({ code: 'NOT_FOUND', message: 'File not found.' });
      const currentTaskId = file[kind];
      if (currentTaskId !== expectedTaskId) throw staleTask();

      const tasks = new AsyncTaskModel(tx, this.userId, this.workspaceId);
      const task = currentTaskId ? await tasks.findById(currentTaskId) : undefined;
      if (action === 'stop') {
        if (!currentTaskId || !isRunning(task?.status)) throw staleTask();
        await tasks.update(currentTaskId, { status: FILE_INDEXING_STOPPED });
        return null;
      }

      if (
        isRunning(task?.status) ||
        (action === 'start' && currentTaskId) ||
        (action === 'resume' && task?.status !== FILE_INDEXING_STOPPED) ||
        (action === 'restart' && !currentTaskId)
      )
        throw staleTask();

      const chunkModel = new ChunkModel(tx, this.userId, this.workspaceId);
      if (stage === 'chunk') {
        if (!getChunkingLoaderType(file.name))
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'This file cannot be chunked.' });
        if (
          options?.expectedEmbeddingTaskId !== undefined &&
          file.embeddingTaskId !== options.expectedEmbeddingTaskId
        )
          throw staleTask();
        const embedding = file.embeddingTaskId
          ? await tasks.findById(file.embeddingTaskId)
          : undefined;
        if (isRunning(embedding?.status)) throw staleTask();
      } else {
        const chunk = file.chunkTaskId ? await tasks.findById(file.chunkTaskId) : undefined;
        if (chunk?.status !== AsyncTaskStatus.Success || !(await chunkModel.countByFileId(fileId)))
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Finish chunking before embedding.',
          });
      }

      if (action === 'restart') {
        await chunkModel.clearFileIndex(fileId, stage);
        if (stage === 'chunk' && file.embeddingTaskId) await tasks.delete(file.embeddingTaskId);
      }
      if (currentTaskId) await tasks.delete(currentTaskId);

      const taskId = await tasks.create({
        ...(action === 'resume' && { metadata: task?.metadata }),
        status: stage === 'chunk' ? AsyncTaskStatus.Processing : AsyncTaskStatus.Pending,
        type: stage === 'chunk' ? AsyncTaskType.Chunking : AsyncTaskType.Embedding,
      });
      await new FileModel(tx, this.userId, this.workspaceId).update(fileId, { [kind]: taskId });
      return taskId;
    });

    if (newTaskId) {
      const work =
        stage === 'chunk'
          ? this.#dispatchChunking(fileId, newTaskId, {
              embedAfterChunking: options?.embedAfterChunking,
              skipEmbedding: true,
            })
          : this.dispatchEmbeddingTask(fileId, newTaskId, action === 'resume');
      void work.catch((error) => console.error('[indexing] failed to dispatch task', error));
    }
  }

  #attempt = (fileId: string, taskId: string, stage: FileIndexingStage) =>
    createIndexingAttempt({
      fileId,
      fileModel: this.fileModel,
      stage,
      taskId,
      userId: this.userId,
      workspaceId: this.workspaceId,
    });

  async asyncEmbeddingFileChunks(fileId: string) {
    const result = await this.fileModel.findById(fileId);

    if (!result) return;

    // 1. create a asyncTaskId
    const asyncTaskId = await this.asyncTaskModel.create({
      status: AsyncTaskStatus.Pending,
      type: AsyncTaskType.Embedding,
    });

    await this.fileModel.update(fileId, { embeddingTaskId: asyncTaskId });

    await this.dispatchEmbeddingTask(fileId, asyncTaskId);
    return asyncTaskId;
  }

  async dispatchEmbeddingTask(fileId: string, taskId: string, resume?: boolean) {
    // Async router will read keyVaults from DB, no need to pass jwtPayload.
    // Kept dynamic on purpose: the async router imports this chunk service, so a
    // static import here would form a real module cycle that `lint:circular`
    // (madge) rejects. Call-time import breaks the static edge.
    // trigger embedding task asynchronously
    try {
      const { createAsyncCaller } = await import('@/server/routers/async');
      const asyncCaller = await createAsyncCaller({ userId: this.userId });
      await asyncCaller.file.embeddingChunks({
        fileId,
        ...(resume && { resume: true }),
        taskId,
        workspaceId: this.workspaceId,
      });
    } catch (e) {
      console.error('[embeddingFileChunks] error:', e);

      // The async procedure ran and rejected the task itself (for example, a business
      // middleware recorded that the vector quota is full). Keep that error: the generic
      // APP_URL hint below is only right when the request never reached the server.
      const task = await this.asyncTaskModel.findById(taskId);
      if (task?.status === AsyncTaskStatus.Error) return;

      await this.#attempt(fileId, taskId, 'embedding').update({
        error: new AsyncTaskError(
          AsyncTaskErrorType.TaskTriggerError,
          'trigger chunk embedding async task error. Please make sure the APP_URL is available from your server. You can check the proxy config or WAF blocking',
        ),
        status: AsyncTaskStatus.Error,
      });
    }
  }

  /**
   * parse file to chunks with async task
   */
  async asyncParseFileToChunks(
    fileId: string,
    options?: { skipEmbedding?: boolean; skipExist?: boolean },
  ) {
    const result = await this.fileModel.findById(fileId);

    if (!result) return;

    // skip if already exist chunk tasks
    if (options?.skipExist && result.chunkTaskId) return;

    // No chunking loader can parse this format (e.g. `.dwg`): creating a task would only
    // surface a retryable "Chunking failed" for a limitation retrying cannot fix.
    if (!getChunkingLoaderType(result.name)) return;

    // 1. create a asyncTaskId
    const asyncTaskId = await this.asyncTaskModel.create({
      status:
        result.size > MAX_FILE_PARSE_SIZE ? AsyncTaskStatus.Error : AsyncTaskStatus.Processing,
      type: AsyncTaskType.Chunking,
    });

    await this.fileModel.update(fileId, { chunkTaskId: asyncTaskId });

    if (result.size > MAX_FILE_PARSE_SIZE) {
      await this.asyncTaskModel.update(asyncTaskId, {
        error: new AsyncTaskError(
          AsyncTaskErrorType.FileTooLargeToParse,
          FILE_PARSE_SIZE_LIMIT_ERROR_MESSAGE,
        ),
        status: AsyncTaskStatus.Error,
      });

      return asyncTaskId;
    }

    void this.#dispatchChunking(fileId, asyncTaskId, options).catch((error) =>
      console.error('[indexing] failed to dispatch chunking task', error),
    );
    return asyncTaskId;
  }

  async #dispatchChunking(
    fileId: string,
    taskId: string,
    options?: { embedAfterChunking?: boolean; skipEmbedding?: boolean },
  ) {
    try {
      const { createAsyncCaller } = await import('@/server/routers/async');
      const asyncCaller = await createAsyncCaller({ userId: this.userId });
      await asyncCaller.file.parseFileToChunks({
        ...(options?.embedAfterChunking && { embedAfterChunking: true }),
        fileId,
        ...(options?.skipEmbedding && { skipEmbedding: true }),
        taskId,
        workspaceId: this.workspaceId,
      });
    } catch (e) {
      console.error('[ParseFileToChunks] error:', e);
      const task = await this.asyncTaskModel.findById(taskId);
      if (task?.status === AsyncTaskStatus.Error) return;

      await this.#attempt(fileId, taskId, 'chunk').update({
        error: new AsyncTaskError(
          AsyncTaskErrorType.TaskTriggerError,
          'trigger chunk embedding async task error. Please make sure the APP_URL is available from your server. You can check the proxy config or WAF blocking',
        ),
        status: AsyncTaskStatus.Error,
      });
    }
  }
}
