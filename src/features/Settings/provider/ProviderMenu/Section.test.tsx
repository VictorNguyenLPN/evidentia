import { AccordionRoot } from '@lobehub/ui';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { ProviderSection } from './Section';

it('leaves right-click alone when the provider section has no menu actions', () => {
  render(
    <AccordionRoot defaultValue={['disabled']}>
      <ProviderSection title="Disabled" value="disabled">
        Anthropic
      </ProviderSection>
    </AccordionRoot>,
  );

  expect(fireEvent.contextMenu(screen.getByRole('button', { name: 'Disabled' }))).toBe(true);
  expect(screen.queryByRole('menu')).not.toBeInTheDocument();
});
