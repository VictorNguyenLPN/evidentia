import { describe, expect, it } from 'vitest';

import { normalizeLocale } from '@/locales/resources';

import { parseBrowserLanguage } from './locale';

describe('normalizeLocale', () => {
  it('should normalize simplified Chinese script locales to zh-CN', () => {
    expect(normalizeLocale('zh-Hans')).toBe('zh-CN');
    expect(normalizeLocale('zh-Hans-CN')).toBe('zh-CN');
  });

  it('falls back to English for a removed locale', () => {
    expect(normalizeLocale('zh-Hant-TW')).toBe('en-US');
  });
});

describe('parseBrowserLanguage', () => {
  // Helper function to create Headers with accept-language
  const createHeaders = (acceptLanguage?: string) => {
    const headers = new Headers();
    if (acceptLanguage) {
      headers.set('accept-language', acceptLanguage);
    }
    return headers;
  };

  describe('when DEFAULT_LANG is en-US', () => {
    it('should return en-US for empty accept-language header', () => {
      const headers = createHeaders();
      expect(parseBrowserLanguage(headers)).toBe('en-US');
    });

    it('should return en-US for English language preference', () => {
      const headers = createHeaders('en-US,en;q=0.9');
      expect(parseBrowserLanguage(headers)).toBe('en-US');
    });

    it('skips an unsupported language when the browser also requests Vietnamese', () => {
      expect(parseBrowserLanguage(createHeaders('ar-EG,vi-VN;q=0.9'))).toBe('vi-VN');
    });

    it('should handle multiple language preferences', () => {
      const headers = createHeaders('zh-CN,zh;q=0.9,en;q=0.8');
      expect(parseBrowserLanguage(headers)).toBe('zh-CN');
    });

    it('should normalize simplified Chinese script language preferences', () => {
      const headers = createHeaders('zh-Hans-CN,zh-Hans;q=0.9,en;q=0.8');
      expect(parseBrowserLanguage(headers)).toBe('zh-CN');
    });

    it('uses the next supported preference for a removed Chinese locale', () => {
      const headers = createHeaders('zh-Hant-TW,zh-Hant;q=0.9,en;q=0.8');
      expect(parseBrowserLanguage(headers)).toBe('en-US');
    });
  });

  describe('when DEFAULT_LANG is not en-US', () => {
    it('should return the non-en-US DEFAULT_LANG regardless of accept-language', () => {
      const headers = createHeaders('en-US,en;q=0.9');
      expect(parseBrowserLanguage(headers, 'zh-CN')).toBe('zh-CN');
    });
  });

  describe('error handling', () => {
    it('should handle invalid accept-language header format', () => {
      const headers = createHeaders('invalid-format');
      expect(parseBrowserLanguage(headers)).toBe('en-US');
    });

    it('should handle empty Headers object', () => {
      const headers = new Headers();
      expect(parseBrowserLanguage(headers)).toBe('en-US');
    });
  });
});
