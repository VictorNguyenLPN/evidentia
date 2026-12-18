import { expect, it } from 'vitest';

import { resolvePublicLawTopK, UserSettingsSchema } from './index';

it.each([1, 50])('preserves valid Public Law Top K %s', (publicLawTopK) => {
  const { general } = UserSettingsSchema.parse({ general: { publicLawTopK } });
  expect(resolvePublicLawTopK(general)).toBe(publicLawTopK);
});

it.each([0, 51, 2.5, '5', null])(
  'rejects invalid Public Law Top K %s and defaults stored values',
  (publicLawTopK) => {
    const general = { publicLawTopK };
    expect(UserSettingsSchema.safeParse({ general }).success).toBe(false);
    expect(resolvePublicLawTopK(general)).toBe(5);
  },
);
