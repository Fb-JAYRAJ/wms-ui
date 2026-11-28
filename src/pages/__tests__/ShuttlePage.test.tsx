import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { clearTokens, setRefreshToken } from '../../api/tokenStorage';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderShuttlePage() {
  setRefreshToken('refresh-auditor');
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return {
    queryClient,
    ...render(
      <MantineProvider env="test">
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/shuttle']}>
            <App />
          </MemoryRouter>
        </QueryClientProvider>
      </MantineProvider>,
    ),
  };
}

describe('ShuttlePage', () => {
  beforeEach(() => {
    clearTokens();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearTokens();
    window.sessionStorage.clear();
  });

  it('renders shuttle identifier, status text badge, and battery progress + percent', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/refresh/')) {
        return jsonResponse(200, { access: 'access-auditor' });
      }
      if (url.endsWith('/api/auth/me/')) {
        return jsonResponse(200, {
          id: 2,
          username: 'demo_auditor',
          role: 'auditor',
        });
      }
      if (url.endsWith('/api/shuttle/')) {
        return jsonResponse(200, {
          id: 1,
          identifier: 'SHUTTLE-01',
          status: 'idle',
          battery_percent: 87,
          updated_at: '2026-11-28T06:00:22Z',
        });
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderShuttlePage();

    expect(await screen.findByText('SHUTTLE-01')).toBeInTheDocument();
    expect(screen.getByTestId('shuttle-status')).toHaveTextContent('Status: Idle');
    const battery = screen.getByTestId('shuttle-battery');
    expect(battery).toHaveTextContent('87%');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '87');
    expect(screen.getByText(/IST/)).toBeInTheDocument();
  });

  it('renders empty state when no shuttle record exists', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/refresh/')) {
        return jsonResponse(200, { access: 'access-tech' });
      }
      if (url.endsWith('/api/auth/me/')) {
        return jsonResponse(200, {
          id: 3,
          username: 'demo_technician',
          role: 'technician',
        });
      }
      if (url.endsWith('/api/shuttle/')) {
        return jsonResponse(200, null);
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderShuttlePage();

    expect(await screen.findByTestId('shuttle-empty')).toHaveTextContent(
      'No shuttle telemetry is currently available.',
    );
  });

  it('treats 404 not_found from GET /api/shuttle/ as empty state', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/refresh/')) {
        return jsonResponse(200, { access: 'access-tech' });
      }
      if (url.endsWith('/api/auth/me/')) {
        return jsonResponse(200, {
          id: 3,
          username: 'demo_technician',
          role: 'technician',
        });
      }
      if (url.endsWith('/api/shuttle/')) {
        return jsonResponse(404, {
          detail: 'No shuttle record found.',
          code: 'not_found',
          field_errors: {},
        });
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderShuttlePage();

    expect(await screen.findByTestId('shuttle-empty')).toHaveTextContent(
      'No shuttle telemetry is currently available.',
    );
    expect(screen.queryByTestId('shuttle-error')).not.toBeInTheDocument();
  });

  it('shows shuttle-error banner if shuttle endpoint fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/refresh/')) {
        return jsonResponse(200, { access: 'access-tech' });
      }
      if (url.endsWith('/api/auth/me/')) {
        return jsonResponse(200, {
          id: 3,
          username: 'demo_technician',
          role: 'technician',
        });
      }
      if (url.endsWith('/api/shuttle/')) {
        return Promise.reject(new TypeError('Failed to fetch'));
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderShuttlePage();

    expect(await screen.findByTestId('shuttle-error')).toHaveTextContent(
      'Unable to reach the server. Please check your connection.',
    );
  });
});
