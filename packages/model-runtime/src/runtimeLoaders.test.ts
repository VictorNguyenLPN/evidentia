import { describe, expect, it } from 'vitest';

import { LobeAnthropicAI } from './providers/anthropic';
import { LobeOpenAI } from './providers/openai';
import { LobeTypeSafeAI } from './providers/typesafe';
import { loadProviderRuntime, providerRuntimeLoaders } from './runtimeLoaders';
import { providerRuntimeMap } from './runtimeMap';

describe('providerRuntimeLoaders', () => {
  it('covers the exact same provider keys as providerRuntimeMap', () => {
    expect(Object.keys(providerRuntimeLoaders).sort()).toEqual(
      Object.keys(providerRuntimeMap).sort(),
    );
  });

  it('loads known provider runtimes dynamically and falls back to LobeOpenAI', async () => {
    await expect(loadProviderRuntime('openai')).resolves.toBe(LobeOpenAI);
    await expect(loadProviderRuntime('anthropic')).resolves.toBe(LobeAnthropicAI);
    await expect(loadProviderRuntime('typesafe')).resolves.toBe(LobeTypeSafeAI);
    await expect(loadProviderRuntime('custom-unknown-provider')).resolves.toBe(LobeOpenAI);
  });
});
