import { type GlobalState } from '@/store/global/initialState';
import { initialState } from '@/store/global/initialState';
import { merge } from '@/utils/merge';

import { globalGeneralSelectors } from './general';

describe('settingsSelectors', () => {
  describe('currentLanguage', () => {
    it('returns the selected supported language', () => {
      const s: GlobalState = merge(initialState, {
        status: { language: 'vi-VN' },
      });

      const result = globalGeneralSelectors.currentLanguage(s);

      expect(result).toBe('vi-VN');
    });

    it('falls back to English for a previously saved language', () => {
      const s: GlobalState = merge(initialState, { status: { language: 'fr-FR' } });

      expect(globalGeneralSelectors.language(s)).toBe('en-US');
      expect(globalGeneralSelectors.currentLanguage(s)).toBe('en-US');
    });
  });
});
