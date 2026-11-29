import { fetchViteDevTemplate } from '@/libs/spaHtml';

const isDev = process.env.NODE_ENV === 'development';

export const loadWorkbenchHtmlTemplate = async (): Promise<string> => {
  if (process.env.DISABLE_WORKBENCH_SPA === '1') {
    throw new Error('Workbench SPA is disabled');
  }

  if (isDev) return fetchViteDevTemplate('/index.workbench.html');

  const { workbenchHtmlTemplate } = await import('./workbenchHtmlTemplate');

  return workbenchHtmlTemplate;
};
