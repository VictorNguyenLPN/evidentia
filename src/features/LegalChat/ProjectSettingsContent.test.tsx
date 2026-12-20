import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ProjectSettingsContent } from './ProjectSettingsContent';

const fixture = vi.hoisted(() => ({
  canManage: true,
  detail: undefined as { project: { id: string; name: string } } | undefined,
  error: undefined as unknown,
  retry: vi.fn(),
}));

vi.mock('@/store/project', () => ({
  useCurrentProjectDetail: () => fixture.detail,
  useProjectStore: (selector: (state: unknown) => unknown) =>
    selector({
      useFetchProjectDetail: () => ({ error: fixture.error, revalidate: fixture.retry }),
    }),
}));
vi.mock('@/features/Projects/useCanManageProject', () => ({
  useCanManageProject: () => fixture.canManage,
}));
vi.mock('@/features/Projects/WorkingDirectories/GeneralSettings', () => ({
  ProjectProfileSettings: ({ project }: { project: { name: string } }) => (
    <input aria-label="Project name" defaultValue={project.name} />
  ),
}));
vi.mock('@/components/AsyncError', () => ({
  AsyncError: ({ onRetry }: { onRetry: () => void }) => <button onClick={onRetry}>Retry</button>,
}));

beforeEach(() => {
  vi.clearAllMocks();
  fixture.canManage = true;
  fixture.detail = { project: { id: 'a', name: 'Research' } };
  fixture.error = undefined;
});

describe('project settings modal', () => {
  it('shows the saved project fields and follows store updates', () => {
    const view = render(<ProjectSettingsContent projectId="a" />);
    expect(screen.getByRole('textbox')).toHaveValue('Research');
    fixture.detail = { project: { id: 'b', name: 'Other project' } };
    view.rerender(<ProjectSettingsContent projectId="b" />);
    expect(screen.getByRole('textbox')).toHaveValue('Other project');
  });

  it('disables editing for viewers', () => {
    fixture.canManage = false;
    render(<ProjectSettingsContent projectId="a" />);
    expect(screen.getByRole('textbox')).toBeDisabled();
  });

  it('offers retry when the detail request fails', () => {
    fixture.detail = undefined;
    fixture.error = new Error('network');
    render(<ProjectSettingsContent projectId="a" />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(fixture.retry).toHaveBeenCalledOnce();
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
