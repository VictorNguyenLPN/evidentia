import { redisService } from '@/server/services/redis';

export interface HomeBriefPair {
  hint: string;
  welcome: string;
}

export interface HomeBriefData {
  pairs: HomeBriefPair[];
}

/**
 * Home Service
 *
 * Encapsulates the read paths for surfaces on the home page that aren't
 * straight DB queries — currently the AI-generated daily brief cached in
 * Redis under `aiGeneration:home_brief:{userId}`.
 */
export class HomeService {
  private readonly userId: string;
  private readonly workspaceId?: string;

  constructor(userId: string, workspaceId?: string) {
    this.userId = userId;
    this.workspaceId = workspaceId;
  }

  /**
   * Read the cached daily brief for this user. Returns `{ pairs: [] }` when
   * Redis is disabled, the key is missing, or the payload is malformed —
   * callers can render unconditionally without a null check.
   *
   * The brief is generated from the user's personal-scope topics and tasks
   * only, so inside a workspace it would surface personal conversations (and
   * links to personal agents). Workspaces get no brief until one is generated
   * per workspace.
   */
  async getDailyBrief(): Promise<HomeBriefData> {
    if (this.workspaceId) return { pairs: [] };

    const data = await redisService.aiGeneration.getHomeBrief<HomeBriefData>(this.userId);
    if (!data || !Array.isArray(data.pairs)) return { pairs: [] };
    return data;
  }
}
