import debug from 'debug';

import { buildRuntimeKey, parseRuntimeKey } from '@/server/services/bot/platforms';
import { redisService } from '@/server/services/redis';

const log = debug('lobe-server:bot:connect-queue');

export const BOT_CONNECT_QUEUE_EXPIRE_MS = 10 * 60 * 1000; // 10 minutes

interface ConnectEntry {
  timestamp: number;
  userId: string;
}

export interface BotConnectItem {
  applicationId: string;
  platform: string;
  userId: string;
}

export class BotConnectQueue {
  async push(platform: string, applicationId: string, userId: string): Promise<void> {
    const field = buildRuntimeKey(platform, applicationId);
    const value: ConnectEntry = { timestamp: Date.now(), userId };

    await redisService.botConnectQueue.push(field, JSON.stringify(value));
    log('Pushed connect request: %s (userId=%s)', field, userId);
  }

  async popAll(): Promise<BotConnectItem[]> {
    const all = await redisService.botConnectQueue.getAll();
    if (!all || Object.keys(all).length === 0) return [];

    const now = Date.now();
    const items: BotConnectItem[] = [];
    const expiredFields: string[] = [];

    for (const [field, raw] of Object.entries(all)) {
      try {
        const entry: ConnectEntry = JSON.parse(raw);

        if (now - entry.timestamp > BOT_CONNECT_QUEUE_EXPIRE_MS) {
          expiredFields.push(field);
          continue;
        }

        const parsed = parseRuntimeKey(field);
        if (!parsed.platform || !parsed.applicationId) continue;

        items.push({
          applicationId: parsed.applicationId,
          platform: parsed.platform,
          userId: entry.userId,
        });
      } catch {
        expiredFields.push(field);
      }
    }

    if (expiredFields.length > 0) {
      await redisService.botConnectQueue.removeFields(...expiredFields);
      log('Cleaned %d expired entries', expiredFields.length);
    }

    log('Popped %d connect requests (%d expired)', items.length, expiredFields.length);
    return items;
  }

  async remove(platform: string, applicationId: string): Promise<void> {
    const field = buildRuntimeKey(platform, applicationId);
    await redisService.botConnectQueue.removeFields(field);
    log('Removed connect request: %s', field);
  }
}
