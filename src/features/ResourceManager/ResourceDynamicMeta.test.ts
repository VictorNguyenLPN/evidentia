import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useFileStore } from '@/store/file';
import { usePageStore } from '@/store/page';
import type { LobeDocument } from '@/types/document';
import type { FileListItem } from '@/types/files';

import { useDocsItemTitle } from './ResourceDynamicMeta';

const seedPage = (id: string, title: string) =>
  usePageStore.setState({ pageDetailMap: { [id]: { id, title } as LobeDocument } });

const seedDocument = (id: string, title: string) =>
  useFileStore.setState({ documentMap: { [id]: { document: { id, title } as LobeDocument } } });

describe('useDocsItemTitle', () => {
  afterEach(() => {
    usePageStore.setState({ pageDetailMap: {} });
    useFileStore.setState({ documentMap: {}, fileDetailMap: {} });
  });

  it('titles /resource/page/:id after the page, resolving the short id', () => {
    seedPage('docs_abc', 'Replacing a UI Library Without a Freeze');

    const { result } = renderHook(() => useDocsItemTitle({ id: 'abc' }));

    expect(result.current).toBe('Replacing a UI Library Without a Freeze');
  });

  it('prefers the document replica over the sidebar row', () => {
    seedPage('docs_abc', 'Old title');
    seedDocument('docs_abc', 'Renamed title');

    const { result } = renderHook(() => useDocsItemTitle({ id: 'abc' }));

    expect(result.current).toBe('Renamed title');
  });

  it('titles /resource/file/:id after the file name', () => {
    useFileStore.setState({
      fileDetailMap: { file_1: { file: { id: 'file_1', name: 'report.pdf' } as FileListItem } },
    });

    const { result } = renderHook(() => useDocsItemTitle({ id: 'file_1' }));

    expect(result.current).toBe('report.pdf');
  });

  it('has no title before the item loads', () => {
    const { result } = renderHook(() => useDocsItemTitle({ id: 'abc' }));

    expect(result.current).toBeUndefined();
  });
});
