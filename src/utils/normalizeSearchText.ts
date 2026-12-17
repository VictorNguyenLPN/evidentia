export const normalizeSearchText = (value: string) =>
  value
    .normalize('NFD')
    .replaceAll(/\p{M}/gu, '')
    .replaceAll(/[đĐ]/g, 'd')
    .toLocaleLowerCase('vi')
    .replaceAll(/\s+/g, ' ')
    .trim();
