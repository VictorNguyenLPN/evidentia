import type { BlobRef, BlobStore } from '@lobechat/agent-runtime';
import type { LobeChatDatabase } from '@lobechat/database';

import { FileService } from '@/server/services/file';
import { findReadableFile } from '@/server/services/file/readableFile';

export class ServerBlobStore implements BlobStore {
  private fileService?: FileService;

  constructor(
    private readonly db: LobeChatDatabase,
    private readonly userId: string,
    private readonly workspaceId?: string,
  ) {}

  async persistBase64(base64Data: string, pathname: string) {
    return this.getFileService().uploadBase64(base64Data, pathname);
  }

  async resolveUrl(ref: BlobRef) {
    const id = ref.fileId || ref.id;
    if (!id) return '';
    const file = await findReadableFile(this.db, this.userId, id, this.workspaceId);
    return file ? this.getFileService().createCachedPreSignedUrlForPreview(file.url) : '';
  }

  private getFileService() {
    this.fileService ??= new FileService(this.db, this.userId, this.workspaceId);
    return this.fileService;
  }
}
