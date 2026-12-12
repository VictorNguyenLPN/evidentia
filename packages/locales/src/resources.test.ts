import { describe, expect, it } from 'vitest';

import { localeOptions, locales, matchLocale, normalizeLocale } from './resources';

describe('supported app locales', () => {
  it('offers only the languages that ship app resources', () => {
    expect(locales).toEqual(['en-US', 'zh-CN', 'vi-VN']);
    expect(localeOptions.map(({ value }) => value)).toEqual([...locales]);
  });

  it.each([
    ['en', 'en-US'],
    ['EN-us', 'en-US'],
    ['zh-Hans-CN', 'zh-CN'],
    ['zh-cn', 'zh-CN'],
    ['vi', 'vi-VN'],
    ['vi-VN', 'vi-VN'],
  ])('matches %s as %s', (input, expected) => {
    expect(matchLocale(input)).toBe(expected);
    expect(normalizeLocale(input)).toBe(expected);
  });

  it.each([undefined, 'unknown', 'en-GB', 'fr', 'ja-JP', 'ar-EG', 'zh-TW', 'zh-Hant'])(
    'falls back to English for %s',
    (input) => {
      expect(matchLocale(input)).toBeUndefined();
      expect(normalizeLocale(input)).toBe('en-US');
    },
  );
});
