import { getWechatTextSendCount } from '@lobechat/chat-adapter-wechat';

import type { WechatPendingPush } from './contextWindowStore';

export {
  consumeSendCredits,
  type ConsumeSendCreditsResult,
  drainPendingPushes,
  type DrainPendingResult,
  enqueuePendingPush,
  peekWindow,
  recordInboundToken,
  WECHAT_WINDOW_MAX_SENDS,
  WECHAT_WINDOW_TTL_SECONDS,
  wechatLegacyTokenKey,
  type WechatPendingPush,
  wechatPendingPushKey,
  type WechatSendWindow,
  wechatWindowKey,
  type WechatWindowRedis,
} from './contextWindowStore';

/** Number of `sendmessage` calls a payload will consume. */
export const pendingPushSendCount = (payload: Pick<WechatPendingPush, 'attachments' | 'content'>) =>
  Math.max(
    1,
    (payload.content?.trim() ? getWechatTextSendCount(payload.content) : 0) +
      (payload.attachments?.length ?? 0),
  );
