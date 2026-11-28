import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { clearTokens } from '../../api/tokenStorage';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderLoginPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <MantineProvider env="test">
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/login']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    </MantineProvider>,
  );
}

describe('LoginPage cold-start wakeup and error handling', () => {
  beforeEach(() => {
    clearTokens();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    clearTokens();
    window.sessionStorage.clear();
  });

  it('fires a silent GET /health/ without auth on mount and ignores failures', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));

    renderLoginPage();

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toMatch(/\/health\/$/);
    expect((init?.headers as Record<string, string>)?.Authorization).toBeUndefined();
    expect(screen.queryByTestId('login-error')).not.toBeInTheDocument();
  });

  it('shows the aria-live polite waking notice after 4 seconds and hides it when login resolves', async () => {
    vi.useFakeTimers();

    let resolveLogin!: (res: Response) => void;
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith('/health/')) {
        return Promise.resolve(jsonResponse(200, { status: 'ok' }));
      }
      if (url.endsWith('/api/auth/login/')) {
        return new Promise<Response>((resolve) => {
          resolveLogin = resolve;
        });
      }
      return Promise.resolve(jsonResponse(200, []));
    });

    renderLoginPage();

    fireEvent.change(screen.getByTestId('login-username'), {
      target: { value: 'demo_technician' },
    });
    fireEvent.change(screen.getByTestId('login-password'), {
      target: { value: 'secret-password' },
    });
    fireEvent.click(screen.getByTestId('login-submit'));

    expect(screen.getByTestId('login-submit')).toBeDisabled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3999);
    });
    expect(screen.queryByTestId('login-waking-notice')).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    const notice = screen.getByTestId('login-waking-notice');
    expect(notice).toHaveAttribute('aria-live', 'polite');
    expect(notice).toHaveTextContent(
      'The server is waking up (free hosting can take up to a minute). Please keep this page open.',
    );
    expect(screen.getByTestId('login-submit')).toBeDisabled();

    await act(async () => {
      resolveLogin(
        jsonResponse(200, {
          access: 'tech-access',
          refresh: 'tech-refresh',
          user: { id: 3, username: 'demo_technician', role: 'technician' },
        }),
      );
      await Promise.resolve();
    });

    expect(screen.queryByTestId('login-waking-notice')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Warehouse Map' })).toBeInTheDocument();
  });

  it('hides the waking notice and re-enables submit when a slow login fails with network error', async () => {
    vi.useFakeTimers();

    let rejectLogin!: (err: unknown) => void;
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith('/health/')) {
        return Promise.resolve(jsonResponse(200, { status: 'ok' }));
      }
      return new Promise<Response>((_, reject) => {
        rejectLogin = reject;
      });
    });

    renderLoginPage();

    fireEvent.change(screen.getByTestId('login-username'), {
      target: { value: 'demo_technician' },
    });
    fireEvent.change(screen.getByTestId('login-password'), {
      target: { value: 'secret-password' },
    });
    fireEvent.click(screen.getByTestId('login-submit'));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4500);
    });
    expect(screen.getByTestId('login-waking-notice')).toBeInTheDocument();

    await act(async () => {
      rejectLogin(new TypeError('Failed to fetch'));
      await Promise.resolve();
    });

    expect(screen.queryByTestId('login-waking-notice')).not.toBeInTheDocument();
    expect(screen.getByTestId('login-submit')).not.toBeDisabled();
    expect(screen.getByTestId('login-error')).toHaveTextContent(
      'Unable to reach the server or it is still waking up. Please retry in a moment.',
    );
  });

  it('shows distinct retry messages for network/5xx errors versus invalid credentials', async () => {
    let mode: '503' | '401' = '503';
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (String(input).endsWith('/health/')) {
        return jsonResponse(200, { status: 'ok' });
      }
      if (mode === '503') {
        return jsonResponse(503, { detail: 'Service unavailable' });
      }
      return jsonResponse(401, {
        detail: 'No active account found with the given credentials',
        code: 'no_active_account',
        field_errors: {},
      });
    });

    renderLoginPage();

    fireEvent.change(screen.getByTestId('login-username'), {
      target: { value: 'demo_admin' },
    });
    fireEvent.change(screen.getByTestId('login-password'), {
      target: { value: 'wrong-pass' },
    });
    fireEvent.click(screen.getByTestId('login-submit'));

    expect(await screen.findByTestId('login-error')).toHaveTextContent(
      'Unable to reach the server or it is still waking up. Please retry in a moment.',
    );

    mode = '401';
    fireEvent.click(screen.getByTestId('login-submit'));

    expect(await screen.findByTestId('login-error')).toHaveTextContent(
      'No active account found with the given credentials',
    );
  });
});
