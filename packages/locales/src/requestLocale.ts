import { resolveRequestLocale as resolveWithVocabulary } from '@lobehub/edge-contract/request-locale';

import { DEFAULT_LANG } from '@/const/locale';

import { type Locales, locales } from './resources';

// Use the gateway's matcher with Evidentia's supported locales.
export const resolveRequestLocale = (request: Request): Locales =>
  resolveWithVocabulary(request, { fallback: DEFAULT_LANG, tags: locales });
