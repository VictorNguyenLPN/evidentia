import { expect, it } from 'vitest';

import { normalizeLegacyEmptyPage } from './legacyEmptyPage';

const page = {
  content: '# Chưa có tiêu đề',
  editorData: {
    root: {
      children: [
        {
          children: [
            {
              detail: 0,
              format: 0,
              mode: 'normal',
              style: '',
              text: 'Chưa có tiêu đề',
              type: 'text',
            },
          ],
          tag: 'h1',
          type: 'heading',
        },
      ],
    },
  },
  fileType: 'custom/document',
  metadata: { createdAt: 1 },
  title: 'New page title',
};

it('hides the untouched old template body from a renamed page', () => {
  expect(normalizeLegacyEmptyPage(page)).toMatchObject({
    content: '',
    editorData: null,
    title: 'New page title',
  });
});

it('keeps edited content or a document from outside the Spaces template', () => {
  const edited = { ...page, content: '# Chưa có tiêu đề\n\nResearch notes' };
  const imported = { ...page, metadata: {} };
  expect(normalizeLegacyEmptyPage(edited)).toBe(edited);
  expect(normalizeLegacyEmptyPage(imported)).toBe(imported);
});
