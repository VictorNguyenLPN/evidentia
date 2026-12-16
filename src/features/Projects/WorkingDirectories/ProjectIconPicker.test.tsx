import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ProjectDetail } from '@/store/project';

import { readProjectIconAppearance } from './projectIconAppearance';
import { ProjectIconPicker } from './ProjectIconPicker';
import { useProjectLogo } from './useProjectGeneralSettings';

const mocks = vi.hoisted(() => ({
  canManage: true,
  update: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/features/Projects/useCanManageProject', () => ({
  useCanManageProject: () => mocks.canManage,
}));
vi.mock('@/store/file', () => ({ useFileStore: () => vi.fn() }));
vi.mock('@/store/project', () => ({
  useProjectStore: (selector: (state: unknown) => unknown) =>
    selector({ updateProject: mocks.update }),
}));
vi.mock('@lobehub/ui', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  toast: { success: mocks.success, error: mocks.error },
  ColorPicker: ({
    value,
    disabled,
    onChange,
  }: {
    value: string;
    disabled?: boolean;
    onChange: (value: string) => void;
  }) => (
    <input
      aria-label="Icon color"
      disabled={disabled}
      type="color"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

const Picker = ({ project }: { project: ProjectDetail['project'] }) => {
  const { busy, onIconChange } = useProjectLogo(project);
  return <ProjectIconPicker avatar={project.avatar} busy={busy} onSave={onIconChange} />;
};
const project = { id: 'p1', name: 'Research', avatar: null } as ProjectDetail['project'];
beforeEach(() => {
  vi.clearAllMocks();
  mocks.canManage = true;
  mocks.update.mockResolvedValue(project);
});

describe('project icon picker', () => {
  it('saves a colored icon and restores the selection when reopened', async () => {
    const view = render(<Picker project={project} />);
    fireEvent.click(screen.getByRole('button', { name: 'settings.icons.scale' }));
    fireEvent.change(screen.getByLabelText('Icon color'), { target: { value: '#ef4444' } });
    fireEvent.click(screen.getByRole('button', { name: 'save' }));
    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
    const avatar = mocks.update.mock.calls[0][1].avatar;
    expect(mocks.update.mock.calls[0][0]).toBe('p1');
    expect(readProjectIconAppearance(avatar)).toEqual({ id: 'scale', color: '#ef4444' });
    view.unmount();
    render(<Picker project={{ ...project, avatar }} />);
    expect(screen.getByRole('button', { name: 'settings.icons.scale' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByLabelText('Icon color')).toHaveValue('#ef4444');
    expect(screen.getByRole('button', { name: 'save' })).toBeDisabled();
  });

  it('blocks icon and color changes while saving', async () => {
    let finishSave: (() => void) | undefined;
    mocks.update.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishSave = () => resolve(project);
        }),
    );
    render(<Picker project={project} />);
    fireEvent.click(screen.getByRole('button', { name: 'save' }));
    expect(screen.getByRole('button', { name: 'settings.icons.folder' })).toBeDisabled();
    expect(screen.getByLabelText('Icon color')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'save' })).toBeDisabled();
    await act(async () => finishSave?.());
    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
  });

  it('keeps the selection available for retry when saving fails', async () => {
    mocks.update.mockRejectedValueOnce(new Error('network'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<Picker project={project} />);
    fireEvent.click(screen.getByRole('button', { name: 'settings.icons.book' }));
    fireEvent.click(screen.getByRole('button', { name: 'save' }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith('settings.saveFailed'));
    expect(screen.getByRole('button', { name: 'settings.icons.book' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'save' })).toBeEnabled();
    expect(mocks.success).not.toHaveBeenCalled();
  });

  it('disables icon, color and save controls for viewers', () => {
    mocks.canManage = false;
    render(<Picker project={project} />);
    expect(screen.getByRole('button', { name: 'settings.icons.folder' })).toBeDisabled();
    expect(screen.getByLabelText('Icon color')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'save' })).toBeDisabled();
  });
});
