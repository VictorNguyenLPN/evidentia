import { expect, it, vi } from 'vitest';

import { getCanonicalUrl } from './url';

vi.mock('@/envs/app', () => ({ appEnv: { APP_URL: 'https://legal.example.test' } }));

it('builds canonical URLs on the configured Evidentia origin', () => {
  expect(getCanonicalUrl()).toBe('https://legal.example.test');
  expect(getCanonicalUrl('/signin')).toBe('https://legal.example.test/signin');
  expect(getCanonicalUrl('/documents', 'law-1')).toBe('https://legal.example.test/documents/law-1');
});
