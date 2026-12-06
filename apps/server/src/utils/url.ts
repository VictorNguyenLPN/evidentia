import urlJoin from 'url-join';

import { appEnv } from '@/envs/app';

export const getCanonicalUrl = (...paths: string[]) => urlJoin(appEnv.APP_URL, ...paths);
