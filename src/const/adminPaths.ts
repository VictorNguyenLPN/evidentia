export const ADMIN_DEV_ORIGIN = 'http://localhost:3014';

// Also used by the Vite document proxy, which receives the query string.
export const ADMIN_PAGE_PATTERN =
  /\/(?:users\/?|provider(?:\/[^/?#]+)?\/?|service-model\/?|database\/?|operations\/?|audit-log\/?)?/
    .source;
const adminPage = new RegExp(`^${ADMIN_PAGE_PATTERN}$`);

export const isAdminPagePath = (path: string) => adminPage.test(path);
