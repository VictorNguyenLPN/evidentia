import { matchLocaleTag } from '@lobehub/edge-contract/request-locale';

import { DEFAULT_LANG } from '@/const/locale';

import type resources from './default';

export const locales = ['en-US', 'zh-CN', 'vi-VN'] as const;

export type DefaultResources = typeof resources;
export type NS = keyof DefaultResources;
export type Locales = (typeof locales)[number];

export const matchLocale = (locale?: string): Locales | undefined =>
  matchLocaleTag(locale, locales);

export const normalizeLocale = (locale?: string): Locales => matchLocale(locale) ?? DEFAULT_LANG;

type LocaleOptions = {
  label: string;
  value: Locales;
}[];

export const localeOptions: LocaleOptions = [
  {
    label: 'English',
    value: 'en-US',
  },
  {
    label: '简体中文',
    value: 'zh-CN',
  },
  {
    label: 'Tiếng Việt',
    value: 'vi-VN',
  },
];

export const supportLocales: string[] = [...locales, 'en', 'zh', 'vi'];
