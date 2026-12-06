import { render } from '@testing-library/react';
import { expect, it } from 'vitest';

import { ActionToolbar } from './index';

it('omits platform tool configuration in the legal composer', () => {
  const { container } = render(<ActionToolbar />);
  expect(container).toBeEmptyDOMElement();
});
