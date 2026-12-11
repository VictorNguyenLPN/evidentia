export const mimeTypeMap: Record<string, string> = {
  csv: '#43aa55',
  doc: '#2b56b1',
  docx: '#2b56b1',
  pdf: '#de2429',
  ppt: '#c43e1b',
  pptx: '#c43e1b',
  text: '#607180',
  txt: '#607180',
  xls: '#2f6d3f',
  xlsx: '#2f6d3f',
};

// These badges render their extension label in white in both themes.
const markdownColor = '#1b6c9f';
const fileTypeBadgeColors = new Map([
  ...Object.entries(mimeTypeMap),
  ['csv', mimeTypeMap.xlsx],
  ['epub', '#526f25'],
  ['markdown', markdownColor],
  ['md', markdownColor],
  ['mdx', markdownColor],
]);

const mediaTypeBadgeColors = new Map([
  ['audio', '#a53054'],
  ['image', '#13766e'],
  ['video', '#94500d'],
]);

export const getFileTypeBadgeColor = (extension: string | undefined, fileType: string) =>
  fileTypeBadgeColors.get(extension ?? '') ??
  mediaTypeBadgeColors.get(fileType.split('/', 1)[0]) ??
  mimeTypeMap.txt;
