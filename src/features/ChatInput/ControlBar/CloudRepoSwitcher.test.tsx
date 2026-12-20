import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { CloudRepoSwitcher } from './CloudRepoSwitcher';

const { toggleRepo } = vi.hoisted(() => ({ toggleRepo: vi.fn() }));

vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({ allowed: true }) }));
vi.mock('@/store/agent', () => ({
  useAgentStore: (selector: (s: object) => unknown) => selector({}),
}));
vi.mock('@/store/agent/selectors', () => ({
  agentByIdSelectors: {
    getAgencyConfigById: () => () => ({
      heterogeneousProvider: { env: { GITHUB_REPOS: '["https://github.com/example/repo"]' } },
    }),
  },
}));
vi.mock('./useTopicRepoSelection', () => ({
  useTopicRepoSelection: () => ({ displayRepos: [], toggleRepo }),
}));

describe('CloudRepoSwitcher', () => {
  it('opens with Enter and toggles a named repository button with Space', async () => {
    const user = userEvent.setup();
    render(<CloudRepoSwitcher agentId="agent" />);

    const trigger = screen.getByRole('button');
    trigger.focus();
    await user.keyboard('{Enter}');

    const repo = await screen.findByRole('button', { name: 'https://github.com/example/repo' });
    expect(repo).toHaveAttribute('aria-pressed', 'false');
    repo.focus();
    await user.keyboard(' ');
    expect(toggleRepo).toHaveBeenCalledExactlyOnceWith('https://github.com/example/repo');
  });
});
