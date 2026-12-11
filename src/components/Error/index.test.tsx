import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ErrorCapture } from './index';

describe('ErrorCapture', () => {
  it('shows the stack immediately in development', () => {
    const error = new Error('Route failed');
    error.stack = 'Error: Route failed\n    at brokenRoute';

    render(<ErrorCapture error={error} />);

    expect(screen.getByText('Error: Route failed at brokenRoute')).toBeVisible();
  });
});
