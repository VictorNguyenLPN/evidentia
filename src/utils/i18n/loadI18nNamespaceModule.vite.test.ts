// @vitest-environment node
import { expect, it } from 'vitest';

import { loadI18nNamespaceModule } from './loadI18nNamespaceModule.vite';

const params = { defaultLang: 'en-US', lng: 'en-US', normalizeLocale: (lng: string) => lng };

it('loads shipped dictionaries without exposing test modules as namespaces', async () => {
  const dictionary = await loadI18nNamespaceModule({ ...params, ns: 'common' });
  expect(dictionary.default).toHaveProperty('copy');
  await expect(loadI18nNamespaceModule({ ...params, ns: 'spend.test' })).rejects.toThrow(
    'Missing default namespace: spend.test',
  );
});
