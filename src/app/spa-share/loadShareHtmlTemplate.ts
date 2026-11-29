export const loadShareHtmlTemplate = async (): Promise<string> => {
  if (process.env.DISABLE_SHARE_SPA === '1') {
    throw new Error('Share SPA is disabled');
  }

  const { shareHtmlTemplate } = await import('./shareHtmlTemplate');

  return shareHtmlTemplate;
};
