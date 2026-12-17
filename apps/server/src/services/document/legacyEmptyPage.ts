import { CUSTOM_DOCUMENT_FILE_TYPE } from '@lobechat/const';
import { isRecord } from '@lobechat/utils';

interface PageContent {
  content?: string | null;
  editorData?: unknown;
  fileType?: string | null;
  metadata?: unknown;
}

// Exact placeholders written into the body by the old Spaces template.
const placeholderHeadings = new Set(['Untitled', 'Chưa có tiêu đề', '无标题']);

export const normalizeLegacyEmptyPage = <T extends PageContent>(page: T): T => {
  if (
    page.fileType !== CUSTOM_DOCUMENT_FILE_TYPE ||
    !isRecord(page.metadata) ||
    typeof page.metadata.createdAt !== 'number' ||
    !page.content?.startsWith('# ') ||
    !placeholderHeadings.has(page.content.slice(2))
  )
    return page;

  const editor = page.editorData;
  if (!isRecord(editor) || !isRecord(editor.root)) return page;
  const headings = editor.root.children;
  if (!Array.isArray(headings) || headings.length !== 1) return page;
  const [heading] = headings;
  if (
    !isRecord(heading) ||
    heading.type !== 'heading' ||
    heading.tag !== 'h1' ||
    !Array.isArray(heading.children) ||
    heading.children.length !== 1
  )
    return page;
  const [text] = heading.children;
  if (
    !isRecord(text) ||
    text.type !== 'text' ||
    text.text !== page.content.slice(2) ||
    text.format !== 0 ||
    text.detail !== 0 ||
    text.mode !== 'normal' ||
    text.style !== ''
  )
    return page;

  return { ...page, content: '', editorData: null };
};
