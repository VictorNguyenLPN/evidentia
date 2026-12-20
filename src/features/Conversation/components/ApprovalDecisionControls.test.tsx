// @vitest-environment happy-dom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApprovalDecisionControls } from './ApprovalDecisionControls';

vi.mock('@/styles/density', () => ({ useDensity: () => ({ compact: true }) }));

afterEach(cleanup);

describe('shared approval controls', () => {
  it('selects by number, confirms within the focused card, and leaves preview details interactive', () => {
    const submit = vi.fn();
    const Demo = () => {
      const [choice, setChoice] = useState('once');
      return (
        <section data-pending-hotkey-scope>
          <details>
            <summary>Preview</summary>
            Search query
          </details>
          <ApprovalDecisionControls
            choice={choice}
            label="Choose permission"
            submitLabel={choice === 'skip' ? 'Continue' : 'Search'}
            choices={[
              { id: 'once', label: 'Allow once' },
              { id: 'chat', label: 'Allow in this chat' },
              { id: 'skip', label: 'Skip' },
            ]}
            onChoiceChange={setChoice}
            onSubmit={() => submit(choice)}
          />
        </section>
      );
    };
    const view = render(<Demo />);
    fireEvent.keyDown(view.getByText('Preview'), { key: 'Enter' });
    expect(submit).not.toHaveBeenCalled();

    const group = view.getByRole('radiogroup', { name: 'Choose permission' });
    fireEvent.keyDown(group, { key: '2' });
    expect(
      view.getByRole('radio', { name: 'Allow in this chat' }).getAttribute('aria-checked'),
    ).toBe('true');
    fireEvent.keyDown(group, { key: 'ArrowDown' });
    expect(view.getByRole('button', { name: 'Continue' })).toBeDefined();
    fireEvent.keyDown(group, { key: 'Enter' });
    expect(submit).toHaveBeenCalledExactlyOnceWith('skip');
  });

  it('prevents selection and submission of an unavailable action', () => {
    const onChoiceChange = vi.fn();
    const onSubmit = vi.fn();
    const view = render(
      <ApprovalDecisionControls
        choice="approve"
        label="Review action"
        submitLabel="Approve"
        choices={[
          { disabled: true, id: 'approve', label: 'Approve' },
          { id: 'reject', label: 'Reject' },
        ]}
        onChoiceChange={onChoiceChange}
        onSubmit={onSubmit}
      />,
    );
    const group = view.getByRole('radiogroup', { name: 'Review action' });
    fireEvent.click(view.getByRole('radio', { name: 'Approve' }));
    fireEvent.keyDown(group, { key: '1' });
    fireEvent.keyDown(group, { key: 'Enter' });
    expect(onChoiceChange).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.keyDown(group, { key: '2' });
    expect(onChoiceChange).toHaveBeenCalledExactlyOnceWith('reject');
  });
});
