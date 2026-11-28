import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../ErrorBoundary';

function ThrowingComponent(): never {
  throw new Error('Unexpected render failure');
}

describe('ErrorBoundary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders a recoverable fallback UI without leaking internal error details', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <MantineProvider env="test">
        <ErrorBoundary>
          <ThrowingComponent />
        </ErrorBoundary>
      </MantineProvider>,
    );

    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'An unexpected error occurred while rendering this view.',
    );
    expect(screen.queryByText('Unexpected render failure')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Return to Warehouse Map' })).toBeInTheDocument();
  });
});
