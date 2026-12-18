import type { HighlighterProps, LobePrimaryColor, MermaidProps, NeutralColors } from '@lobehub/ui';
import { z } from 'zod';

import type { ResponseAnimationStyle } from '../../aiProvider';

export type AnimationMode = 'disabled' | 'agile' | 'elegant';

export type InterfaceDensity = 'compact' | 'loose';

/**
 * What a message sent while the agent runs does: `queue` waits for the run to
 * end and sends one message per turn; `steer` joins the running turn at a
 * point the agent picks.
 */
export type FollowUpBehavior = 'queue' | 'steer';

/** The Follow-up behavior of a user who never picked one. */
export const DEFAULT_FOLLOW_UP_BEHAVIOR: FollowUpBehavior = 'steer';

export const chatUsageModeSchema = z.enum(['economy', 'balanced', 'high']);
export type ChatUsageMode = z.infer<typeof chatUsageModeSchema>;
export const publicLawSearchModeSchema = z.enum(['dense', 'keyword', 'hybrid']);
export type PublicLawSearchMode = z.infer<typeof publicLawSearchModeSchema>;

export const PUBLIC_LAW_TOP_K = { default: 5, max: 50, min: 1 } as const;
export const publicLawTopKSchema = z
  .number()
  .int()
  .min(PUBLIC_LAW_TOP_K.min)
  .max(PUBLIC_LAW_TOP_K.max);

const publicLawTopKSettingsSchema = z.object({ publicLawTopK: publicLawTopKSchema.optional() });

export const resolvePublicLawTopK = (general: unknown): number =>
  publicLawTopKSettingsSchema.safeParse(general).data?.publicLawTopK ?? PUBLIC_LAW_TOP_K.default;

const publicLawSearchSettingsSchema = z.object({
  enablePureCosinePublicLawRetrieval: z.boolean().optional(),
  publicLawSearchMode: publicLawSearchModeSchema.optional(),
});

export const resolvePublicLawSearchMode = (general: unknown): PublicLawSearchMode => {
  const settings = publicLawSearchSettingsSchema.safeParse(general).data;
  return (
    settings?.publicLawSearchMode ??
    (settings?.enablePureCosinePublicLawRetrieval ? 'dense' : 'hybrid')
  );
};

const chatUsageSettingsSchema = z.object({ chatUsageMode: chatUsageModeSchema });

export const resolveChatUsageMode = (general: unknown): ChatUsageMode =>
  chatUsageSettingsSchema.safeParse(general).data?.chatUsageMode ?? 'balanced';

const autoChatTitleSettingsSchema = z.object({ enableAutoChatTitle: z.boolean() });

/** Seed the title preference for users who set a usage mode before it had its own switch. */
export const resolveAutoChatTitleEnabled = (general: unknown): boolean =>
  autoChatTitleSettingsSchema.safeParse(general).data?.enableAutoChatTitle ??
  resolveChatUsageMode(general) !== 'economy';

export const CHAT_USAGE_MODE_EFFORT = {
  balanced: 'medium',
  economy: 'low',
  high: 'high',
} as const satisfies Record<ChatUsageMode, string>;

export interface UserGeneralConfig {
  animationMode?: AnimationMode;
  chatUsageMode?: ChatUsageMode;
  costEstimateWarningThreshold?: number;
  /** Use the Flash model to name new chats and rename existing chats on request. */
  enableAutoChatTitle?: boolean;
  /**
   * Whether to auto-scroll during AI streaming output
   * @default true
   */
  enableAutoScrollOnStreaming?: boolean;
  /**
   * Whether to show the website/favicon icon before links in chat messages.
   * Turning it off renders plain links, which copy cleanly into email and other apps.
   * @default true
   */
  enableMessageLinkIcon?: boolean;
  /**
   * Whether Markdown pasted into the chat input is converted into rich text.
   * Off keeps the pasted text verbatim.
   * @default true
   */
  enablePasteAutoConvert?: boolean;
  /** Rank Public Law chunks directly by cosine similarity in chat. */
  enablePureCosinePublicLawRetrieval?: boolean;
  /**
   * Whether to show the voice message button in the chat input bar.
   * @default false
   */
  enableVoiceMessage?: boolean;
  /**
   * Whether a turn's tool workflow starts expanded while the agent is still
   * running. Off keeps the running turn to a single live headline row.
   * @default false
   */
  expandWorkflowWhileStreaming?: boolean;
  /**
   * Messages sent while the agent runs.
   * @default 'steer'
   */
  followUpBehavior?: FollowUpBehavior;
  /**
   * Grayscale font antialiasing on macOS. Off falls back to the system default rendering.
   * @default true
   */
  fontAntialiasing?: boolean;
  fontSize: number;
  highlighterTheme?: HighlighterProps['theme'];
  interfaceDensity?: InterfaceDensity;
  isLiteMode: boolean;
  mermaidTheme?: MermaidProps['theme'];
  neutralColor?: NeutralColors;
  primaryColor?: LobePrimaryColor;
  publicLawSearchMode?: PublicLawSearchMode;
  publicLawTopK?: number;
  /** A locale chosen by the user. An empty string records an explicit Automatic choice. */
  responseLanguage?: string;
  /**
   * With Follow-up behavior Steer: a message sent while an agent that can't
   * take messages mid-run is running stops that run and starts a new turn with
   * it, instead of waiting for the run to end.
   * @default false
   */
  restartUnsteerableRun?: boolean;
  /**
   * Whether a tool call that only reads an image (e.g. Claude Code `Read` of a
   * PNG) gets its own row with the image expanded. Off folds it into the
   * "N calls" collapse like any other call, collapsed until clicked.
   * @default true
   */
  showImageReadPreview?: boolean;
  /**
   * Whether each answer shows the model that produced it and its token usage.
   * Unset falls back to the retired `isDevMode` switch, so people who had
   * Advanced Tools on keep seeing it.
   * @default false
   */
  showMessageUsage?: boolean;
  telemetry: boolean;
  timezone?: string;
  transitionMode?: ResponseAnimationStyle;
}
