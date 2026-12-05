import { redisService } from '@/server/services/redis';

/**
 * Cross-process state for the step-aware reaction feature used by the queue
 * mode. The in-memory mode tracks the same data in `AgentBridgeService`'s
 * static Map — this module exists because webhook callbacks land in a fresh
 * process and cannot reach that Map.
 *
 * Key layout: `bot:reaction:<platform>:<appId>:<userMessageId>`. Scoped by
 * `userMessageId` rather than `platformThreadId` because multiple concurrent
 * mentions in the same thread (Slack, Discord with fast users) must not clobber
 * each other's current-emoji state.
 *
 * TTL matches the agent execution ceiling (30 min) so a crashed run can't leak
 * state forever. If Redis is disabled, all operations become no-ops — the
 * caller falls back to hardcoded defaults.
 */
export interface ReactionState {
  emoji: string;
  reactionThreadId: string;
}

const TTL_SECONDS = 30 * 60;

export function saveReactionState(
  platform: string,
  applicationId: string,
  userMessageId: string,
  state: ReactionState,
): Promise<void> {
  return redisService.botReaction.saveReaction(
    platform,
    applicationId,
    userMessageId,
    state,
    TTL_SECONDS,
  );
}

export function getReactionState(
  platform: string,
  applicationId: string,
  userMessageId: string,
): Promise<ReactionState | null> {
  return redisService.botReaction.getReaction<ReactionState>(
    platform,
    applicationId,
    userMessageId,
  );
}

export function clearReactionState(
  platform: string,
  applicationId: string,
  userMessageId: string,
): Promise<void> {
  return redisService.botReaction.clearReaction(platform, applicationId, userMessageId);
}
