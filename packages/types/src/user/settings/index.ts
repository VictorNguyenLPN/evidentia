import { z } from 'zod';

import type { LobeAgentSettings } from '../../session';
import {
  chatUsageModeSchema,
  publicLawSearchModeSchema,
  publicLawTopKSchema,
  type UserGeneralConfig,
} from './general';
import type { UserHotkeyConfig } from './hotkey';
import type { UserImageConfig } from './image';
import type { UserKeyVaults } from './keyVaults';
import type { MarketAuthTokens } from './market';
import type { UserMemorySettings } from './memory';
import type { UserModelProviderConfig } from './modelProvider';
import type { NotificationSettings } from './notification';
import type { ServiceModelSelection } from './serviceModels';
import type { ServiceModelTierConfig, UserServiceModelConfig } from './systemAgent';
import type { UserToolConfig } from './tool';
import type { UserTTSConfig } from './tts';

export type UserDefaultAgent = LobeAgentSettings;

export * from './filesConfig';
export * from './general';
export * from './hotkey';
export * from './image';
export * from './keyVaults';
export * from './market';
export * from './memory';
export * from './modelProvider';
export * from './notification';
export * from './serviceModels';
export * from './sync';
export * from './systemAgent';
export * from './tool';
export * from './tts';

/**
 * User configuration settings
 */
export interface UserSettings {
  defaultAgent: UserDefaultAgent;
  general: UserGeneralConfig;
  hotkey: UserHotkeyConfig;
  image: UserImageConfig;
  keyVaults: UserKeyVaults;
  languageModel: UserModelProviderConfig;
  market?: MarketAuthTokens;
  memory?: UserMemorySettings;
  notification?: NotificationSettings;
  systemAgent: UserServiceModelConfig & {
    roles?: ServiceModelSelection;
    tiers?: ServiceModelTierConfig;
  };
  tool: UserToolConfig;
  tts: UserTTSConfig;
}

/**
 * Zod schema for partial UserSettings updates
 * Uses passthrough to allow any nested settings fields
 */
export const UserSettingsSchema = z
  .object({
    defaultAgent: z.any().optional(),
    general: z
      .any()
      .refine(
        (value) =>
          value?.chatUsageMode === undefined ||
          chatUsageModeSchema.safeParse(value.chatUsageMode).success,
      )
      .refine(
        (value) =>
          value?.enableAutoChatTitle === undefined ||
          typeof value.enableAutoChatTitle === 'boolean',
      )
      .refine(
        (value) =>
          value?.enablePureCosinePublicLawRetrieval === undefined ||
          typeof value.enablePureCosinePublicLawRetrieval === 'boolean',
      )
      .refine(
        (value) =>
          value?.publicLawSearchMode === undefined ||
          publicLawSearchModeSchema.safeParse(value.publicLawSearchMode).success,
      )
      .refine(
        (value) =>
          value?.publicLawTopK === undefined ||
          publicLawTopKSchema.safeParse(value.publicLawTopK).success,
        { path: ['publicLawTopK'] },
      )
      .optional(),
    hotkey: z.any().optional(),
    image: z.any().optional(),
    keyVaults: z.any().optional(),
    languageModel: z.any().optional(),
    market: z.any().optional(),
    memory: z.any().optional(),
    notification: z.any().optional(),
    systemAgent: z.any().optional(),
    tool: z.any().optional(),
    tts: z.any().optional(),
  })
  .passthrough()
  .partial();
