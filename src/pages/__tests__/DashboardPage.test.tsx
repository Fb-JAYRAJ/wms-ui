import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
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

function renderDashboardAsAuditor() {
  setRefreshToken('refresh-auditor');
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <MantineProvider env="test">
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    </MantineProvider>,
  );
}

describe('DashboardPage', () => {
  beforeEach(() => {
    clearTokens();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearTokens();
    window.sessionStorage.clear();
  });

  it('renders occupancy cards, accessible 7-day chart summary, pallets summary, and recent movements', async () => {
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
      if (url.endsWith('/api/dashboard/')) {
        return jsonResponse(200, {
          capacity: 24,
          occupied: 10,
          free: 14,
          history: [
            { date: '2026-11-22', occupied: 4, free: 20 },
            { date: '2026-11-23', occupied: 5, free: 19 },
            { date: '2026-11-24', occupied: 6, free: 18 },
            { date: '2026-11-25', occupied: 9, free: 15 },
            { date: '2026-11-26', occupied: 11, free: 13 },
            { date: '2026-11-27', occupied: 11, free: 13 },
            { date: '2026-11-28', occupied: 10, free: 14 },
          ],
          recent_movements: [
            {
              id: 44,
              pallet: 27,
              type: 'load',
              location_code: 'E1',
              user: { id: 3, username: 'demo_technician' },
              created_at: '2026-11-28T13:39:16Z',
              pallet_number: 'PLT-0044',
            },
          ],
          pallets_summary: {
            total_stored_units: 528,
            distinct_items: 7,
            oldest_stored_pallet: {
              id: 11,
              pallet_number: 'PLT-0011',
              barcode: 'BC-2026-00011',
              item_name: 'Thermal Label Rolls',
              quantity: 100,
              location: 'D2',
              status: 'stored',
              loaded_at: '2026-11-24T05:10:50Z',
              unloaded_at: null,
              loaded_by: { id: 1, username: 'demo_admin' },
              unloaded_by: null,
            },
          },
        });
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderDashboardAsAuditor();

    expect(await screen.findByTestId('dashboard-capacity')).toHaveTextContent('24');
    expect(screen.getByTestId('dashboard-occupied')).toHaveTextContent('10');
    expect(screen.getByTestId('dashboard-free')).toHaveTextContent('14');

    const chartRegion = screen.getByTestId('dashboard-chart');
    expect(chartRegion).toHaveAttribute(
      'aria-label',
      expect.stringContaining('22 Nov: 4 occupied, 20 free'),
    );
    expect(chartRegion).toHaveAttribute(
      'aria-label',
      expect.stringContaining('28 Nov: 10 occupied, 14 free'),
    );
    const accessibleTable = within(chartRegion).getByRole('table');
    expect(accessibleTable).toHaveTextContent('22 Nov');
    expect(
      screen.getByText(
        /Each past day shows end-of-day \(23:59:59 IST, Asia\/Kolkata\) occupancy; today reflects live/i,
      ),
    ).toBeInTheDocument();

    const summary = screen.getByTestId('dashboard-pallets-summary');
    expect(summary).toHaveTextContent('528');
    expect(summary).toHaveTextContent('7');
    expect(summary).toHaveTextContent('PLT-0011 (D2)');
    expect(summary).toHaveTextContent('Thermal Label Rolls');

    const movements = screen.getByTestId('dashboard-movements');
    expect(movements).toHaveTextContent('Load');
    expect(movements).toHaveTextContent('E1');
    expect(movements).toHaveTextContent('PLT-0044');
    expect(movements).toHaveTextContent('demo_technician');
  });

  it('shows dashboard-error banner when dashboard request fails', async () => {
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
      if (url.endsWith('/api/dashboard/')) {
        return jsonResponse(500, {
          detail: 'Dashboard service unavailable.',
          code: 'server_error',
          field_errors: {},
        });
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderDashboardAsAuditor();

    expect(await screen.findByTestId('dashboard-error')).toHaveTextContent(
      'Dashboard service unavailable.',
    );
  });
});
