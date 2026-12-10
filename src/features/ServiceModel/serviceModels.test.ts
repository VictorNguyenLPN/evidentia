import { RECOMMENDED_SERVICE_MODELS, resolveServiceModel } from '@lobechat/const';
import {
  EVIDENTIA_SERVICE_MODEL_ROLES,
  evidentiaServiceModelSelectionSchema,
  serviceModelSelectionSchema,
} from '@lobechat/types';
import { describe, expect, it } from 'vitest';

describe('service model choices', () => {
  it('recommends Jev 1.13 on OpenRouter for Decision Model and Google for the other roles', () => {
    expect(EVIDENTIA_SERVICE_MODEL_ROLES).toEqual(['llm', 'flash', 'embedding', 'decision']);
    expect(resolveServiceModel('decision')).toEqual({
      model: 'typesafe/jev-1.13',
      provider: 'openrouter',
    });
    for (const role of EVIDENTIA_SERVICE_MODEL_ROLES) {
      expect(resolveServiceModel(role)).toEqual(RECOMMENDED_SERVICE_MODELS[role]);
      if (role !== 'decision') expect(resolveServiceModel(role).provider).toBe('google');
    }
  });

  it('uses the legacy executor for chat until the user chooses or resets the new LLM role', () => {
    const executor = { model: 'saved', provider: 'provider' };
    const llm = { model: 'current', provider: 'provider' };
    expect(resolveServiceModel('llm', { systemAgent: { roles: { executor } } })).toEqual(executor);
    expect(resolveServiceModel('llm', { systemAgent: { roles: { executor, llm } } })).toEqual(llm);
    expect(resolveServiceModel('llm', { systemAgent: { roles: { executor, llm: null } } })).toEqual(
      RECOMMENDED_SERVICE_MODELS.llm,
    );
    expect(evidentiaServiceModelSelectionSchema.safeParse({ executor }).success).toBe(false);
    expect(evidentiaServiceModelSelectionSchema.safeParse({ llm }).success).toBe(true);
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
    expect(serviceModelSelectionSchema.safeParse({ decision: null }).success).toBe(true);
    expect(serviceModelSelectionSchema.safeParse({ asr: null }).success).toBe(false);
    expect(
      serviceModelSelectionSchema.safeParse({ flash: { provider: 'openrouter' } }).success,
    ).toBe(false);
  });
});
