// @vitest-environment node
import { RECOMMENDED_SERVICE_MODELS } from '@lobechat/const';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resolveChannelRoutingConfig } from './routingConfig';

const { getManagedModelCatalog, recommendations, settings, workspaceSettings } = vi.hoisted(() => ({
  getManagedModelCatalog: vi.fn(),
  recommendations: vi.fn(),
  settings: vi.fn(),
  workspaceSettings: vi.fn(),
}));
vi.mock('@/database/models/user', () => ({
  UserModel: class {
    getUserSettings = settings;
  },
}));
vi.mock('@/database/models/workspace', () => ({
  WorkspaceModel: class {
    getSettings = workspaceSettings;
  },
}));
vi.mock('@/database/repositories/aiInfra/serviceModelRecommendations', () => ({
  readServiceModelRecommendations: recommendations,
}));
vi.mock('@/server/services/managedAi', () => ({
  getManagedModelCatalog,
  MANAGED_PROVIDER_ID: 'evidentia',
}));
beforeEach(() => {
  vi.resetAllMocks();
  recommendations.mockResolvedValue({});
});

describe('Channel service model configuration', () => {
  it('uses the recommended Decision Model by default', async () => {
    expect(await resolveChannelRoutingConfig({} as never, 'user')).toEqual(
      RECOMMENDED_SERVICE_MODELS.decision,
    );
  });

  it('uses the administrator recommendation for a personal channel that follows the system', async () => {
    recommendations.mockResolvedValue({ decision: 'managed-decision' });
    getManagedModelCatalog.mockResolvedValue([{ id: 'managed-decision', type: 'decision' }]);
    expect(await resolveChannelRoutingConfig({} as never, 'user')).toEqual({
      model: 'managed-decision',
      provider: 'evidentia',
    });
  });

  it('uses the saved Decision Model instead of the Orchestrator or old channel model', async () => {
    const decision = { model: 'fast-router', provider: 'custom' };
    settings.mockResolvedValue({
      systemAgent: {
        channelRouting: { enabled: true, model: 'old-decision', provider: 'legacy' },
        roles: { decision, orchestrator: { model: 'orchestrator', provider: 'google' } },
      },
    });

    expect(await resolveChannelRoutingConfig({} as never, 'user')).toEqual(decision);
  });

  it('reads the workspace Decision Model for workspace channels', async () => {
    const decision = { model: 'workspace-decision', provider: 'evidentia' };
    getManagedModelCatalog.mockResolvedValue([{ id: decision.model, type: 'decision' }]);
    workspaceSettings.mockResolvedValue({ serviceModelRoles: { decision } });
    settings.mockResolvedValue({
      systemAgent: { roles: { decision: { model: 'personal-decision', provider: 'google' } } },
    });

    expect(await resolveChannelRoutingConfig({} as never, 'user', 'workspace')).toEqual(decision);
    expect(workspaceSettings).toHaveBeenCalledWith('workspace');
  });

  it('honors an explicit opt-out', async () => {
    settings.mockResolvedValue({ systemAgent: { channelRouting: { enabled: false } } });
    expect(await resolveChannelRoutingConfig({} as never, 'user')).toBeNull();
  });
});
