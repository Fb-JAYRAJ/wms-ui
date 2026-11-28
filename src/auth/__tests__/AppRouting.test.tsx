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

  return render(
    <MantineProvider env="test">
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialPath]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    </MantineProvider>,
  );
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

  it('redirects unauthenticated visitors to login', async () => {
    renderApp('/users');
    expect(await screen.findByRole('heading', { name: 'Warehouse Management' })).toBeInTheDocument();
  });

  it('validates missing username and password before calling login API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderApp('/login');

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Username is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('signs in via the login form, renders header identity, toggles nav, and logs out', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse(200, {
        access: 'tech-access',
        refresh: 'tech-refresh',
        user: { id: 3, username: 'demo_technician', role: 'technician' },
      }),
    );

    renderApp('/login');

    fireEvent.change(screen.getByLabelText(/^username/i), {
      target: { value: 'demo_technician' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: 'secret-pass' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Warehouse Map' })).toBeInTheDocument();
    expect(screen.getByTestId('header-username')).toHaveTextContent('demo_technician');
    expect(screen.getByTestId('header-role')).toHaveTextContent('technician');
    expect(getAccessToken()).toBe('tech-access');
    expect(getRefreshToken()).toBe('tech-refresh');

    const burger = screen.getByRole('button', { name: 'Toggle navigation' });
    fireEvent.click(burger);
    fireEvent.click(screen.getByRole('link', { name: 'Shuttle Status' }));
    expect(await screen.findByRole('heading', { name: 'Shuttle Status' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Logout' }));
    expect(await screen.findByRole('heading', { name: 'Warehouse Management' })).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  it('shows API login errors on invalid credentials', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse(401, {
        detail: 'No active account found with the given credentials',
        code: 'no_active_account',
        field_errors: {},
      }),
    );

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

  it('shows only map and shuttle nav links for technician and redirects forbidden routes to map', async () => {
    setRefreshToken('refresh-tech');
    mockAuthenticatedApi('technician');

    renderApp('/users');

    expect(await screen.findByRole('heading', { name: 'Warehouse Map' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Warehouse Map' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Shuttle Status' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
  });

  it('redirects technician directly visiting /dashboard to /map', async () => {
    setRefreshToken('refresh-tech');
    mockAuthenticatedApi('technician');

    renderApp('/dashboard');

    expect(await screen.findByRole('heading', { name: 'Warehouse Map' })).toBeInTheDocument();
  });

  it('allows auditor to access dashboard and redirects /users to /map', async () => {
    setRefreshToken('refresh-auditor');
    mockAuthenticatedApi('auditor');

    renderApp('/dashboard');

    expect(await screen.findByRole('heading', { name: 'Auditor Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Total Capacity')).toBeInTheDocument();
    });
  });

  it('redirects auditor directly visiting /users to /map', async () => {
    setRefreshToken('refresh-auditor');
    mockAuthenticatedApi('auditor');

    renderApp('/users');

    expect(await screen.findByRole('heading', { name: 'Warehouse Map' })).toBeInTheDocument();
  });

  it('allows admin to see all nav items and visit /users', async () => {
    setRefreshToken('refresh-admin');
    mockAuthenticatedApi('admin');

    renderApp('/users');

    expect(await screen.findByRole('heading', { name: 'User Administration' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Warehouse Map' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Shuttle Status' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Users' })).toBeInTheDocument();
  });
});
