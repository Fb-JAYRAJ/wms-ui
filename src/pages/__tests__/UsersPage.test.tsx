import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { clearTokens, setRefreshToken } from '../../api/tokenStorage';
import type { UserRecord } from '../../api/types';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderUsersAsAdmin() {
  setRefreshToken('refresh-admin');
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <MantineProvider env="test">
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/users']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    </MantineProvider>,
  );
}

const BASE_USERS: UserRecord[] = [
  { id: 1, username: 'demo_admin', role: 'admin', is_active: true },
  { id: 2, username: 'demo_auditor', role: 'auditor', is_active: true },
  { id: 3, username: 'demo_technician', role: 'technician', is_active: false },
];

describe('UsersPage', () => {
  beforeEach(() => {
    clearTokens();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearTokens();
    window.sessionStorage.clear();
  });

  it('lists users with username, role, and active status and switches to cards on mobile', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query.includes('47.99em'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/refresh/')) {
        return jsonResponse(200, { access: 'access-admin' });
      }
      if (url.endsWith('/api/auth/me/')) {
        return jsonResponse(200, { id: 1, username: 'demo_admin', role: 'admin' });
      }
      if (url.endsWith('/api/users/')) {
        return jsonResponse(200, BASE_USERS);
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderUsersAsAdmin();

    expect(await screen.findByTestId('users-list')).toBeInTheDocument();
    expect(screen.queryByTestId('users-table')).not.toBeInTheDocument();
    expect(screen.getByTestId('user-row-demo_admin')).toHaveTextContent('Active');
    expect(screen.getByTestId('user-row-demo_technician')).toHaveTextContent('Inactive');
    expect(screen.getByTestId('deactivate-demo_auditor')).toBeInTheDocument();
    expect(screen.getByTestId('reactivate-demo_technician')).toBeInTheDocument();
    expect(screen.getByTestId('set-password-demo_auditor')).toBeInTheDocument();
  });

  it('displays create-user client validation, API field_errors, disables submit while submitting, and creates user', async () => {
    let users = [...BASE_USERS];
    let createCall = 0;
    let resolveCreate!: (res: Response) => void;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/auth/refresh/')) {
        return jsonResponse(200, { access: 'access-admin' });
      }
      if (url.endsWith('/api/auth/me/')) {
        return jsonResponse(200, { id: 1, username: 'demo_admin', role: 'admin' });
      }
      if (url.endsWith('/api/users/') && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, users);
      }
      if (url.endsWith('/api/users/') && init?.method === 'POST') {
        createCall += 1;
        if (createCall === 1) {
          return new Promise<Response>((resolve) => {
            resolveCreate = resolve;
          });
        }
        const body = JSON.parse(String(init.body)) as {
          username: string;
          role: 'auditor' | 'technician';
        };
        const created: UserRecord = {
          id: 9,
          username: body.username,
          role: body.role,
          is_active: true,
        };
        users = [...users, created];
        return jsonResponse(201, created);
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderUsersAsAdmin();

    expect(await screen.findByTestId('users-table')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('create-user-button'));

    const dialog = await screen.findByTestId('create-user-dialog');
    const roleSelect = within(dialog).getByTestId('create-user-role') as HTMLSelectElement;
    const roleValues = Array.from(roleSelect.options).map((o) => o.value);
    expect(roleValues).toEqual(['technician', 'auditor']);

    const submitButton = within(dialog).getByTestId('create-user-submit');
    fireEvent.click(submitButton);
    expect(await within(dialog).findByText('Username is required.')).toBeInTheDocument();
    expect(within(dialog).getByText('Password is required.')).toBeInTheDocument();

    fireEvent.change(within(dialog).getByTestId('create-user-username'), {
      target: { value: 'demo_admin' },
    });
    fireEvent.change(within(dialog).getByTestId('create-user-password'), {
      target: { value: 'short' },
    });
    fireEvent.change(roleSelect, { target: { value: 'auditor' } });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(submitButton).toBeDisabled();
    });

    resolveCreate(
      jsonResponse(400, {
        detail: 'User validation failed.',
        code: 'validation_error',
        field_errors: {
          username: ['A user with that username already exists.'],
          password: ['Password must be at least 12 characters long.'],
        },
      }),
    );

    expect(await within(dialog).findByTestId('create-user-error')).toHaveTextContent(
      'User validation failed.',
    );
    expect(
      within(dialog).getByText('A user with that username already exists.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('Password must be at least 12 characters long.'),
    ).toBeInTheDocument();
    expect(submitButton).not.toBeDisabled();

    fireEvent.change(within(dialog).getByTestId('create-user-username'), {
      target: { value: 'new_auditor' },
    });
    fireEvent.change(within(dialog).getByTestId('create-user-password'), {
      target: { value: 'Strong-Password-123' },
    });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.queryByTestId('create-user-dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByTestId('users-notification')).toHaveTextContent(
      'Created user new_auditor.',
    );
    expect(await screen.findByTestId('user-row-new_auditor')).toBeInTheDocument();
  });

  it('displays safeguard errors clearly for self-deactivation, self-role-change, and last-active-admin', async () => {
    const users: UserRecord[] = [
      { id: 1, username: 'demo_admin', role: 'admin', is_active: true },
      { id: 2, username: 'other_admin', role: 'admin', is_active: false },
      { id: 3, username: 'demo_auditor', role: 'auditor', is_active: true },
    ];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/auth/refresh/')) {
        return jsonResponse(200, { access: 'access-admin' });
      }
      if (url.endsWith('/api/auth/me/')) {
        return jsonResponse(200, { id: 1, username: 'demo_admin', role: 'admin' });
      }
      if (url.endsWith('/api/users/') && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, users);
      }
      if (url.endsWith('/api/users/1/') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as {
          is_active?: boolean;
          role?: string;
        };
        if (body.is_active === false) {
          return jsonResponse(400, {
            detail: 'You cannot deactivate your own account.',
            code: 'self_deactivation',
            field_errors: { is_active: ['You cannot deactivate your own account.'] },
          });
        }
        if (body.role) {
          return jsonResponse(400, {
            detail: 'You cannot change your own role.',
            code: 'self_role_change',
            field_errors: { role: ['You cannot change your own role.'] },
          });
        }
      }
      if (url.endsWith('/api/users/2/') && init?.method === 'PATCH') {
        return jsonResponse(409, {
          detail: 'Cannot remove the last active admin.',
          code: 'last_active_admin',
          field_errors: {},
        });
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderUsersAsAdmin();

    fireEvent.click(await screen.findByTestId('deactivate-demo_admin'));
    const confirmDialog = await screen.findByTestId('deactivate-dialog');
    fireEvent.click(within(confirmDialog).getByTestId('deactivate-confirm'));

    expect(await within(confirmDialog).findByTestId('deactivate-error')).toHaveTextContent(
      'You cannot deactivate your own account.',
    );
    expect(screen.getByTestId('users-error')).toHaveTextContent(
      'You cannot deactivate your own account.',
    );

    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByTestId('deactivate-dialog')).not.toBeInTheDocument();
    });

    fireEvent.change(screen.getByTestId('role-select-demo_admin'), {
      target: { value: 'auditor' },
    });
    expect(await screen.findByTestId('users-error')).toHaveTextContent(
      'You cannot change your own role.',
    );

    fireEvent.change(screen.getByTestId('role-select-other_admin'), {
      target: { value: 'technician' },
    });
    expect(await screen.findByTestId('users-error')).toHaveTextContent(
      'Cannot remove the last active admin.',
    );
  });

  it('supports deactivating with confirmation, reactivating, and setting a password', async () => {
    let users: UserRecord[] = [...BASE_USERS];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/auth/refresh/')) {
        return jsonResponse(200, { access: 'access-admin' });
      }
      if (url.endsWith('/api/auth/me/')) {
        return jsonResponse(200, { id: 1, username: 'demo_admin', role: 'admin' });
      }
      if (url.endsWith('/api/users/') && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, users);
      }
      if (url.endsWith('/api/users/2/') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as Partial<UserRecord>;
        users = users.map((u) => (u.id === 2 ? { ...u, ...body } : u));
        return jsonResponse(200, users.find((u) => u.id === 2));
      }
      if (url.endsWith('/api/users/3/') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as Partial<UserRecord>;
        users = users.map((u) => (u.id === 3 ? { ...u, ...body } : u));
        return jsonResponse(200, users.find((u) => u.id === 3));
      }
      if (url.endsWith('/api/users/2/set-password/') && init?.method === 'POST') {
        return jsonResponse(200, { detail: 'Password updated.' });
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderUsersAsAdmin();

    fireEvent.click(await screen.findByTestId('deactivate-demo_auditor'));
    const deactivateDialog = await screen.findByTestId('deactivate-dialog');
    fireEvent.click(within(deactivateDialog).getByTestId('deactivate-confirm'));

    await waitFor(() => {
      expect(screen.queryByTestId('deactivate-dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByTestId('reactivate-demo_auditor')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('reactivate-demo_technician'));
    expect(await screen.findByTestId('deactivate-demo_technician')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('set-password-demo_auditor'));
    const passwordDialog = await screen.findByTestId('set-password-dialog');
    fireEvent.change(within(passwordDialog).getByTestId('set-password-input'), {
      target: { value: 'Updated-Pass-1234' },
    });
    fireEvent.click(within(passwordDialog).getByTestId('set-password-submit'));

    await waitFor(() => {
      expect(screen.queryByTestId('set-password-dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByTestId('users-notification')).toHaveTextContent(
      'Updated password for demo_auditor.',
    );
  });
});
