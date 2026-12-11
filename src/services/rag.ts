import { lambdaClient } from '@/libs/trpc/client';
import type { FileIndexingAction, FileIndexingStage } from '@/types/asyncTask';
import { type SemanticSearchSchemaType } from '@/types/rag';

class RAGService {
  controlFileIndexing = async (input: {
    action: FileIndexingAction;
    embedAfterChunking?: boolean;
    expectedEmbeddingTaskId?: string | null;
    id: string;
    stage: FileIndexingStage;
    taskId: string | null;
  }) => lambdaClient.chunk.controlFileIndexing.mutate(input);

  parseFileContent = async (id: string, skipExist?: boolean) => {
    return lambdaClient.document.parseFileContent.mutate({ id, skipExist });
  };

  createParseFileTask = async (
    id: string,
    options?: { skipEmbedding?: boolean; skipExist?: boolean },
  ) => {
    return lambdaClient.chunk.createParseFileTask.mutate({ id, ...options });
  };

  retryParseFile = async (id: string, options?: { skipEmbedding?: boolean }) => {
    return lambdaClient.chunk.retryParseFileTask.mutate({ id, ...options });
  };

  createEmbeddingChunksTask = async (id: string) => {
    return lambdaClient.chunk.createEmbeddingChunksTask.mutate({ id });
  };

  semanticSearch = async (query: string, fileIds?: string[]) => {
    return lambdaClient.chunk.semanticSearch.mutate({ fileIds, query });
  };

  semanticSearchForChat = async (params: SemanticSearchSchemaType, signal?: AbortSignal) => {
    return lambdaClient.chunk.semanticSearchForChat.mutate(params, { signal });
  };

  getFileContents = async (fileIds: string[], signal?: AbortSignal) => {
    return lambdaClient.chunk.getFileContents.mutate({ fileIds }, { signal });
  };

  deleteMessageRagQuery = async (id: string) => {
    return lambdaClient.message.removeMessageQuery.mutate({ id });
  };
}

export const ragService = new RAGService();
