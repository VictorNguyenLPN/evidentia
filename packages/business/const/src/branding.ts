// the code below can only be modified with commercial license
// if you want to use it in the commercial usage
// please contact us for more information: hello@lobehub.com

export const LOBE_CHAT_CLOUD: string = 'Evidentia Cloud';

export const BRANDING_NAME: string = 'Evidentia';
export const BRANDING_DESCRIPTION: string = 'Agentic AI for the Legal Domain · CS Capstone Project';
export const BRANDING_LOGO_URL: string = '/logo.svg';

/**
 * Display name of the built-in default assistant (the inbox agent).
 *
 * Kept separate from `BRANDING_NAME` because it reads as a persona, not a
 * product: white-label deployments usually want something like
 * `'<Brand> AI'` rather than the bare product name. Drives
 * `DEFAULT_INBOX_TITLE` and the i18n brand post-processor, so overriding this
 * one constant renames the assistant everywhere.
 */
export const BRANDING_INBOX_TITLE: string = 'Evid AI';

export const ORG_NAME: string = 'Evidentia';

export const BRANDING_URL = {
  help: undefined,
  privacy: undefined,
  subscription: undefined,
  support: undefined,
  terms: undefined,
};

export const SOCIAL_URL = {
  discord: '',
  github: 'https://github.com/VictorNguyenLPN/evidentia',
  medium: '',
  x: '',
  youtube: '',
};

export const FILE_URL = {
  importFromNotionGuide: '',
};

export const BRANDING_EMAIL = {
  business: '',
  replyTo: undefined,
  support: 'nqhuy.aie@gmail.com',
};

export const BRANDING_PROVIDER = 'lobehub';

/**
 * Model ids the product provides itself rather than a model vendor. Model icons show the inbox
 * agent's avatar (`DEFAULT_INBOX_AVATAR`) for them instead of a vendor mark. None by default.
 */
export const BRANDING_MODEL_IDS: readonly string[] = [];

export const APPLE_APP_STORE_ID = '';

export const COPYRIGHT = `© ${new Date().getFullYear()} ${ORG_NAME}`;
export const COPYRIGHT_FULL = `${COPYRIGHT}. All rights reserved.`;
