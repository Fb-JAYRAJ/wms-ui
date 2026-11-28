import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setRefreshToken,
} from '../../api/tokenStorage';
import type { UserRole } from '../../api/types';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderApp(initialPath: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  const view = render(
    <MantineProvider env="test">
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialPath]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    </MantineProvider>,
  );

  return { ...view, queryClient };
}

function mockAuthenticatedApi(role: UserRole, username = `demo_${role}`) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith('/api/auth/refresh/')) {
      return jsonResponse(200, { access: `access-${role}` });
    }
    if (url.endsWith('/api/auth/me/')) {
      return jsonResponse(200, { id: 1, username, role });
    }
    if (url.endsWith('/api/locations/')) {
      return jsonResponse(200, []);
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
    if (url.endsWith('/api/dashboard/')) {
      return jsonResponse(200, {
        capacity: 24,
        occupied: 4,
        free: 20,
        history: [{ date: '2026-11-28', occupied: 4, free: 20 }],
        recent_movements: [],
        pallets_summary: {},
      });
    }
    if (url.endsWith('/api/users/')) {
      return jsonResponse(200, [
        { id: 1, username, role, is_active: true },
      ]);
    }
    return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
  });
}

describe('Auth routing, navigation, and shell', () => {
  beforeEach(() => {
    clearTokens();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearTokens();
    window.sessionStorage.clear();
  });

  it('redirects unauthenticated visitors to login and sets page title', async () => {
    renderApp('/users');
    expect(await screen.findByRole('heading', { name: 'Warehouse Management' })).toBeInTheDocument();
    expect(document.title).toBe('Sign in | WMS');
  });

  it('validates missing username and password before calling login API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse(200, { status: 'ok' }),
    );
    renderApp('/login');

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Username is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();
    const loginCalls = fetchSpy.mock.calls.filter(([url]) =>
      String(url).includes('/api/auth/login/'),
    );
    expect(loginCalls).toHaveLength(0);
  });

  it('clears QueryClient cache and tokens on logout so a subsequent user fetches fresh data', async () => {
    let activeShuttleId = 'SHUTTLE-FIRST';
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/auth/login/')) {
        const body = JSON.parse(String(init?.body)) as { username: string };
        if (body.username === 'demo_technician') {
          activeShuttleId = 'SHUTTLE-TECH';
          return jsonResponse(200, {
            access: 'tech-access',
            refresh: 'tech-refresh',
            user: { id: 3, username: 'demo_technician', role: 'technician' },
          });
        }
        activeShuttleId = 'SHUTTLE-AUDITOR';
        return jsonResponse(200, {
          access: 'auditor-access',
          refresh: 'auditor-refresh',
          user: { id: 2, username: 'demo_auditor', role: 'auditor' },
        });
      }
      if (url.endsWith('/api/locations/')) {
        return jsonResponse(200, []);
      }
      if (url.endsWith('/api/shuttle/')) {
        return jsonResponse(200, {
          id: 1,
          identifier: activeShuttleId,
          status: 'idle',
          battery_percent: 80,
          updated_at: '2026-11-28T06:00:22Z',
        });
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    const { queryClient } = renderApp('/login');

    fireEvent.change(screen.getByLabelText(/^username/i), {
      target: { value: 'demo_technician' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: 'secret-pass' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Warehouse Map' })).toBeInTheDocument();
    expect(document.title).toBe('Warehouse Map | WMS');
    expect(screen.getByTestId('header-username')).toHaveTextContent('demo_technician');
    expect(screen.getByTestId('header-role')).toHaveTextContent('technician');

    const burger = screen.getByRole('button', { name: 'Toggle navigation' });
    fireEvent.click(burger);
    fireEvent.click(screen.getByRole('link', { name: 'Shuttle Status' }));
    expect(await screen.findByText('SHUTTLE-TECH')).toBeInTheDocument();
    expect(queryClient.getQueryCache().getAll().length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Logout' }));
    expect(await screen.findByRole('heading', { name: 'Warehouse Management' })).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(screen.queryByTestId('session-expired-message')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^username/i), {
      target: { value: 'demo_auditor' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: 'secret-pass' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByTestId('header-username')).toHaveTextContent('demo_auditor');
    fireEvent.click(screen.getByRole('link', { name: 'Shuttle Status' }));
    expect(await screen.findByText('SHUTTLE-AUDITOR')).toBeInTheDocument();
  });

  it('redirects to login with a short message if refresh fails or account is deactivated mid-session', async () => {
    setRefreshToken('refresh-tech');
    let failSession = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/refresh/')) {
        if (failSession) {
          return jsonResponse(401, {
            detail: 'User account is inactive.',
            code: 'user_inactive',
            field_errors: {},
          });
        }
        return jsonResponse(200, { access: 'tech-access' });
      }
      if (url.endsWith('/api/auth/me/')) {
        return jsonResponse(200, { id: 3, username: 'demo_technician', role: 'technician' });
      }
      if (url.endsWith('/api/locations/')) {
        if (failSession) {
          return jsonResponse(401, {
            detail: 'Token invalid.',
            code: 'token_not_valid',
            field_errors: {},
          });
        }
        return jsonResponse(200, []);
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    const { queryClient } = renderApp('/map');
    expect(await screen.findByRole('heading', { name: 'Warehouse Map' })).toBeInTheDocument();

    failSession = true;
    await queryClient.refetchQueries({ queryKey: ['locations'] });

    expect(await screen.findByRole('heading', { name: 'Warehouse Management' })).toBeInTheDocument();
    expect(screen.getByTestId('session-expired-message')).toHaveTextContent(
      'User account is inactive.',
    );
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  it('shows API login errors on invalid credentials', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (String(input).endsWith('/health/')) {
        return jsonResponse(200, { status: 'ok' });
      }
      return jsonResponse(401, {
        detail: 'No active account found with the given credentials',
        code: 'no_active_account',
        field_errors: {},
      });
    });

    renderApp('/login');
    fireEvent.change(screen.getByLabelText(/^username/i), {
      target: { value: 'bad_user' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: 'bad_pass' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No active account found with the given credentials',
    );
  });

  it('redirects technician directly visiting /users to /map without fetching /api/users/', async () => {
    setRefreshToken('refresh-tech');
    const fetchSpy = mockAuthenticatedApi('technician');

    renderApp('/users');

    expect(await screen.findByRole('heading', { name: 'Warehouse Map' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Warehouse Map' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Shuttle Status' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();

    const usersCalls = fetchSpy.mock.calls.filter(([url]) =>
      String(url).includes('/api/users/'),
    );
    expect(usersCalls).toHaveLength(0);
  });

  it('redirects technician directly visiting /dashboard to /map without fetching /api/dashboard/', async () => {
    setRefreshToken('refresh-tech');
    const fetchSpy = mockAuthenticatedApi('technician');

    renderApp('/dashboard');

    expect(await screen.findByRole('heading', { name: 'Warehouse Map' })).toBeInTheDocument();
    const dashboardCalls = fetchSpy.mock.calls.filter(([url]) =>
      String(url).includes('/api/dashboard/'),
    );
    expect(dashboardCalls).toHaveLength(0);
  });

  it('allows auditor to access dashboard and redirects /users to /map without fetching /api/users/', async () => {
    setRefreshToken('refresh-auditor');
    const fetchSpy = mockAuthenticatedApi('auditor');

    renderApp('/dashboard');

    expect(await screen.findByRole('heading', { name: 'Auditor Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Total Capacity')).toBeInTheDocument();
    });

    const usersCalls = fetchSpy.mock.calls.filter(([url]) =>
      String(url).includes('/api/users/'),
    );
    expect(usersCalls).toHaveLength(0);
  });

  it('redirects auditor directly visiting /users to /map without fetching /api/users/', async () => {
    setRefreshToken('refresh-auditor');
    const fetchSpy = mockAuthenticatedApi('auditor');

    renderApp('/users');

    expect(await screen.findByRole('heading', { name: 'Warehouse Map' })).toBeInTheDocument();
    const usersCalls = fetchSpy.mock.calls.filter(([url]) =>
      String(url).includes('/api/users/'),
    );
    expect(usersCalls).toHaveLength(0);
  });

  it('allows admin to see all nav items and visit /users', async () => {
    setRefreshToken('refresh-admin');
    mockAuthenticatedApi('admin');

    renderApp('/users');

    expect(await screen.findByRole('heading', { name: 'User Administration' })).toBeInTheDocument();
    expect(document.title).toBe('User Administration | WMS');
    expect(screen.getByRole('link', { name: 'Warehouse Map' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Shuttle Status' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Users' })).toBeInTheDocument();
  });

  it('redirects to /map directly when unauthenticated /users attempt logs in as technician', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health/')) {
        return jsonResponse(200, { status: 'ok' });
      }
      if (url.endsWith('/api/auth/login/')) {
        return jsonResponse(200, {
          access: 'tech-access',
          refresh: 'tech-refresh',
          user: { id: 3, username: 'demo_technician', role: 'technician' },
        });
      }
      if (url.endsWith('/api/locations/')) {
        return jsonResponse(200, []);
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderApp('/users');
    expect(
      await screen.findByRole('heading', { name: 'Warehouse Management' }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^username/i), {
      target: { value: 'demo_technician' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: 'secret-pass' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Warehouse Map' })).toBeInTheDocument();
    const usersCalls = fetchSpy.mock.calls.filter(([url]) =>
      String(url).includes('/api/users/'),
    );
    expect(usersCalls).toHaveLength(0);
  });

  it('renders a friendly not-found page for unknown authenticated routes', async () => {
    setRefreshToken('refresh-auditor');
    mockAuthenticatedApi('auditor');

    renderApp('/does-not-exist');

    expect(await screen.findByTestId('not-found-page')).toBeInTheDocument();
    expect(document.title).toBe('Page Not Found | WMS');
    expect(screen.getByRole('link', { name: 'Back to Warehouse Map' })).toHaveAttribute(
      'href',
      '/map',
    );
  });
});
