// @vitest-environment node
import { RECOMMENDED_SERVICE_MODELS } from '@lobechat/const';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { resolveChannelRoutingConfig } from './routingConfig';

const { settings } = vi.hoisted(() => ({ settings: vi.fn() }));
vi.mock('@/database/models/user', () => ({
  UserModel: class {
    getUserSettings = settings;
  },
}));
afterEach(() => vi.resetAllMocks());

describe('Channel service model configuration', () => {
  it('uses the recommended Orchestrator by default', async () => {
    expect(await resolveChannelRoutingConfig({} as never, 'user')).toEqual(
      RECOMMENDED_SERVICE_MODELS.orchestrator,
    );
  });

  it('routes on the Orchestrator with a legacy model still in the channel slot', async () => {
    const orchestrator = { model: 'orchestrator', provider: 'custom' };
    settings.mockResolvedValue({
      systemAgent: {
        channelRouting: { enabled: true, model: 'old-decision', provider: 'legacy' },
        roles: { orchestrator },
      },
    });

    expect(await resolveChannelRoutingConfig({} as never, 'user')).toEqual(orchestrator);
  });

  it('honors an explicit opt-out', async () => {
    settings.mockResolvedValue({ systemAgent: { channelRouting: { enabled: false } } });
    expect(await resolveChannelRoutingConfig({} as never, 'user')).toBeNull();
  });
});
