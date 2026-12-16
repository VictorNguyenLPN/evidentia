import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CreateLegalProjectContent } from './CreateProjectModal';

const mocks = vi.hoisted(() => ({
  createProject: vi.fn(),
  navigate: vi.fn(),
  close: vi.fn(),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@lobehub/ui', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useModalContext: () => ({ close: mocks.close }),
}));
vi.mock('@/features/Workspace/useWorkspaceAwareNavigate', () => ({
  useWorkspaceAwareNavigate: () => mocks.navigate,
}));
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({ allowed: true }) }));
vi.mock('@/store/agent', () => ({ useAgentStore: () => 'legal-agent' }));
vi.mock('@/store/project', () => ({
  useProjectStore: (selector: (state: unknown) => unknown) =>
    selector({ createProject: mocks.createProject }),
}));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.createProject.mockResolvedValue({ id: 'project-a' });
});

describe('legal project creation', () => {
  it('uses the existing Legal Agent and opens the new project', async () => {
    render(<CreateLegalProjectContent />);
    expect(screen.getByText('create.nameLabel')).toBeVisible();
    fireEvent.change(screen.getByRole('textbox', { name: 'create.nameLabel' }), {
      target: { value: '  Research  ' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'settings.description' }), {
      target: { value: '  Case notes  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'create.action' }));
    await waitFor(() =>
      expect(mocks.createProject).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Research',
          description: 'Case notes',
          coordinatorAgentId: 'legal-agent',
        }),
      ),
    );
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/?project=project-a'));
    expect(mocks.close).toHaveBeenCalledOnce();
  });
  it('does not navigate or close the form after a failed project write', async () => {
    mocks.createProject.mockRejectedValue(new Error('network'));
    render(<CreateLegalProjectContent />);
    fireEvent.change(screen.getByRole('textbox', { name: 'create.nameLabel' }), {
      target: { value: 'Research' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'create.action' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'create.action' })).not.toBeDisabled(),
    );
    expect(mocks.close).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
});
