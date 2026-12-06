import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BlockCommentMarker } from './BlockCommentMarker';

const state = vi.hoisted(() => ({
  bodyElement: null as HTMLElement | null,
  setPendingCommentAnchor: vi.fn(),
}));
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({ allowed: true }) }));
vi.mock('../store', () => ({
  usePageEditorStore: (selector: (s: unknown) => unknown) => selector(state),
}));
vi.mock('./anchor/context', () => ({ useCommentAnchors: () => state }));
vi.mock('./context', () => ({ useDocumentComments: () => ({ documentId: 'doc-1' }) }));
vi.mock('./anchor/textAnchor', () => ({
  captureRangeAnchor: (_: unknown, range: Range) => ({ quote: range.toString() }),
}));

afterEach(() => {
  vi.restoreAllMocks();
  state.bodyElement = null;
  state.setPendingCommentAnchor.mockClear();
});

describe('BlockCommentMarker lifecycle', () => {
  it('keeps the marker after hover updates and comments on the latest line', () => {
    const host = document.createElement('div');
    const body = document.createElement('div');
    body.innerHTML = '<p>First line</p><p>Second line</p>';
    host.append(body);
    document.body.append(host);
    state.bodyElement = body;
    vi.spyOn(Range.prototype, 'getClientRects').mockReturnValue([] as unknown as DOMRectList);
    vi.spyOn(Range.prototype, 'getBoundingClientRect').mockReturnValue({ top: 20 } as DOMRect);
    const { unmount } = render(<BlockCommentMarker hostRef={{ current: host }} />, {
      container: host.appendChild(document.createElement('div')),
    });
    fireEvent.pointerMove(body.children[0], { clientY: 20 });
    expect(screen.getByRole('button')).toBeTruthy();
    fireEvent.pointerMove(body.children[1], { clientY: 40 });
    fireEvent.click(screen.getByRole('button'));
    expect(state.setPendingCommentAnchor).toHaveBeenCalledWith({
      anchor: { quote: 'Second line' },
      documentId: 'doc-1',
    });
    expect(screen.queryByRole('button')).toBeNull();
    fireEvent.pointerMove(body.children[0]);
    expect(screen.getByRole('button')).toBeTruthy();
    fireEvent.pointerLeave(host);
    expect(screen.queryByRole('button')).toBeNull();
    unmount();
    host.remove();
  });
});
