import { describe, expect, it } from 'vitest';

import {
  INTEREST_AREA_KEYS,
  normalizeInterestsForStorage,
  resolveInterestAreaKey,
} from './interests';

describe('interests', () => {
  it('retains every persisted legacy key when adding the legal taxonomy', () => {
    expect(INTEREST_AREA_KEYS).toEqual(
      expect.arrayContaining([
        'writing',
        'coding',
        'design',
        'education',
        'business',
        'marketing',
        'product',
        'sales',
        'operations',
        'hr',
        'finance-legal',
        'creator',
        'investing',
        'parenting',
        'health',
        'hobbies',
        'personal',
      ]),
    );
    expect(resolveInterestAreaKey('criminal-law')).toBe('criminal-law');
    expect(resolveInterestAreaKey('accounting')).toBe('accounting');
    expect(
      normalizeInterestsForStorage(['coding', ' criminal-law ', 'Custom', 'accounting']),
    ).toEqual(['coding', 'criminal-law', 'Custom', 'accounting']);
  });

  it('resolves canonical keys only', () => {
    expect(resolveInterestAreaKey('coding')).toBe('coding');
    expect(resolveInterestAreaKey(' coding ')).toBe('coding');
    expect(resolveInterestAreaKey('编程与开发')).toBeUndefined();
    expect(resolveInterestAreaKey('interests.area.personal')).toBeUndefined();
  });

  it('dedupes predefined keys while preserving freeform values', () => {
    expect(normalizeInterestsForStorage([' coding ', '金融', 'coding', ' 金融 '])).toEqual([
      'coding',
      '金融',
    ]);
  });
});
