import { RECOMMENDED_SERVICE_MODELS, resolveServiceModel } from '@lobechat/const';
import { SERVICE_MODEL_ROLES, serviceModelSelectionSchema } from '@lobechat/types';
import { describe, expect, it } from 'vitest';

describe('service model choices', () => {
  it('recommends an OpenRouter model for each supported role', () => {
    expect(SERVICE_MODEL_ROLES).toHaveLength(5);
    for (const role of SERVICE_MODEL_ROLES) {
      expect(resolveServiceModel(role)).toEqual(RECOMMENDED_SERVICE_MODELS[role]);
      expect(resolveServiceModel(role).provider).toBe('openrouter');
    }
  });

  it('preserves the legacy choice until a role is selected or reset', () => {
    const legacy = { model: 'existing', provider: 'google' };
    const custom = { model: 'custom-model', provider: 'custom-provider' };
    const systemAgent = { tiers: { flash: legacy } };
    expect(resolveServiceModel('flash', { systemAgent })).toEqual(legacy);
    expect(
      resolveServiceModel('flash', {
        systemAgent: { ...systemAgent, roles: { flash: custom } },
      }),
    ).toEqual(custom);
    expect(
      resolveServiceModel('flash', {
        systemAgent: { ...systemAgent, roles: { flash: null } },
      }),
    ).toEqual(RECOMMENDED_SERVICE_MODELS.flash);
  });

  it('accepts per-role patches and rejects arbitrary roles or incomplete coordinates', () => {
    expect(serviceModelSelectionSchema.safeParse({ auditor: null }).success).toBe(true);
    expect(serviceModelSelectionSchema.safeParse({ asr: null }).success).toBe(false);
    expect(
      serviceModelSelectionSchema.safeParse({ flash: { provider: 'openrouter' } }).success,
    ).toBe(false);
  });
});
