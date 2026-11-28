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
import type { LocationRecord, UserRole } from '../../api/types';

const GRID_COLS = ['A', 'B', 'C', 'D', 'E'] as const;
const GRID_ROWS = [1, 2, 3, 4, 5] as const;

function makeLocations(
  occupied: Record<string, Partial<NonNullable<LocationRecord['pallet']>>> = {},
): LocationRecord[] {
  const result: LocationRecord[] = [];
  for (const row of GRID_ROWS) {
    for (const col of GRID_COLS) {
      const code = `${col}${row}`;
      const isTransfer = code === 'A1';
      const override = occupied[code];
      result.push({
        code,
        row,
        col,
        is_transfer_point: isTransfer,
        pallet:
          !isTransfer && override
            ? {
                id: override.id ?? 1,
                pallet_number: override.pallet_number ?? 'PLT-0021',
                barcode: override.barcode ?? 'BC-2026-00021',
                item_name: override.item_name ?? 'Copper Wiring Spools',
                quantity: override.quantity ?? 70,
                location: code,
                status: 'stored',
                loaded_at: override.loaded_at ?? '2026-11-26T12:04:12Z',
                unloaded_at: null,
                loaded_by: override.loaded_by ?? {
                  id: 3,
                  username: 'demo_technician',
                },
                unloaded_by: null,
              }
            : null,
      });
    }
  }
  return result;
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderMapAs(role: UserRole) {
  setRefreshToken(`refresh-${role}`);
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  const view = render(
    <MantineProvider env="test">
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/map']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    </MantineProvider>,
  );

  return { ...view, queryClient };
}

describe('MapPage', () => {
  beforeEach(() => {
    clearTokens();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearTokens();
    window.sessionStorage.clear();
  });

  it('renders 5x5 grid with A1 transfer point, Free, and Occupied states plus legend', async () => {
    const locations = makeLocations({
      B1: { pallet_number: 'PLT-0021' },
    });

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
      if (url.endsWith('/api/locations/')) {
        return jsonResponse(200, locations);
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderMapAs('technician');

    const cellA1 = await screen.findByTestId('cell-A1');
    expect(cellA1.tagName).toBe('DIV');
    expect(cellA1).toHaveTextContent('A1');
    expect(cellA1).toHaveTextContent('Transfer point');

    fireEvent.click(cellA1);
    expect(screen.queryByTestId('load-dialog')).not.toBeInTheDocument();
    expect(screen.queryByTestId('details-dialog')).not.toBeInTheDocument();

    const cellE1 = screen.getByTestId('cell-E1');
    expect(cellE1).toHaveTextContent('E1');
    expect(cellE1).toHaveTextContent('Free');

    const cellB1 = screen.getByTestId('cell-B1');
    expect(cellB1).toHaveTextContent('B1');
    expect(cellB1).toHaveTextContent('Occupied');
    expect(cellB1).toHaveTextContent('PLT-0021');

    const legend = screen.getByLabelText('Warehouse map legend');
    expect(legend).toHaveTextContent('Free storage');
    expect(legend).toHaveTextContent('Occupied storage');
    expect(legend).toHaveTextContent('Transfer point (A1)');
    expect(screen.getByText('Occupied: 1 / 24 • Free: 23 / 24')).toBeInTheDocument();
  });

  it('hides load and unload controls from auditors while allowing pallet details inspection', async () => {
    const locations = makeLocations({
      B1: {
        pallet_number: 'PLT-0021',
        barcode: 'BC-2026-00021',
        item_name: 'Copper Wiring Spools',
        quantity: 70,
        loaded_at: '2026-11-26T12:04:12Z',
        loaded_by: { id: 3, username: 'demo_technician' },
      },
    });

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
      if (url.endsWith('/api/locations/')) {
        return jsonResponse(200, locations);
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderMapAs('auditor');

    await screen.findByTestId('cell-B1');
    expect(screen.queryByTestId('load-button')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('cell-E1'));
    expect(screen.queryByTestId('load-dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('cell-B1'));
    const dialog = await screen.findByTestId('details-dialog');
    expect(within(dialog).getByText('PLT-0021')).toBeInTheDocument();
    expect(within(dialog).getByText('BC-2026-00021')).toBeInTheDocument();
    expect(within(dialog).getByText('Copper Wiring Spools')).toBeInTheDocument();
    expect(within(dialog).getByText('70')).toBeInTheDocument();
    expect(within(dialog).getByText('demo_technician')).toBeInTheDocument();
    expect(within(dialog).getByText(/IST/)).toBeInTheDocument();
    expect(within(dialog).queryByTestId('unload-button')).not.toBeInTheDocument();
  });

  it('validates load inputs client-side and excludes A1 and occupied bays from destination select', async () => {
    const locations = makeLocations({
      B1: { pallet_number: 'PLT-0021' },
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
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
      if (url.endsWith('/api/locations/')) {
        return jsonResponse(200, locations);
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderMapAs('technician');

    const loadButton = await screen.findByTestId('load-button');
    fireEvent.click(loadButton);

    const dialog = await screen.findByTestId('load-dialog');
    const locationSelect = within(dialog).getByTestId('load-location') as HTMLSelectElement;
    const optionValues = Array.from(locationSelect.options).map((opt) => opt.value);
    expect(optionValues).not.toContain('A1');
    expect(optionValues).not.toContain('B1');
    expect(optionValues).toContain('E1');

    fireEvent.click(within(dialog).getByTestId('load-submit'));
    expect(await within(dialog).findByText('Pallet number is required.')).toBeInTheDocument();
    expect(within(dialog).getByText('Barcode is required.')).toBeInTheDocument();
    expect(within(dialog).getByText('Item name is required.')).toBeInTheDocument();
    expect(within(dialog).getByText('Quantity is required.')).toBeInTheDocument();
    expect(within(dialog).getByText('Destination location is required.')).toBeInTheDocument();

    fireEvent.change(within(dialog).getByTestId('load-pallet-number'), {
      target: { value: 'P'.repeat(51) },
    });
    fireEvent.change(within(dialog).getByTestId('load-barcode'), {
      target: { value: 'B'.repeat(51) },
    });
    fireEvent.change(within(dialog).getByTestId('load-item-name'), {
      target: { value: 'I'.repeat(121) },
    });
    fireEvent.change(within(dialog).getByTestId('load-quantity'), {
      target: { value: '1.5' },
    });
    fireEvent.change(locationSelect, { target: { value: 'E1' } });
    fireEvent.click(within(dialog).getByTestId('load-submit'));

    expect(
      await within(dialog).findByText('Pallet number must be at most 50 characters.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('Barcode must be at most 50 characters.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('Item name must be at most 120 characters.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('Quantity must be a whole number between 1 and 100000.'),
    ).toBeInTheDocument();

    fireEvent.change(within(dialog).getByTestId('load-quantity'), {
      target: { value: '100001' },
    });
    fireEvent.click(within(dialog).getByTestId('load-submit'));
    expect(
      await within(dialog).findByText('Quantity must be a whole number between 1 and 100000.'),
    ).toBeInTheDocument();

    const loadPostCalls = fetchSpy.mock.calls.filter(([url]) =>
      String(url).endsWith('/api/operations/load/'),
    );
    expect(loadPostCalls).toHaveLength(0);
  });

  it('displays 409 conflict and field_errors on load failure, disables submit during request, and loads on retry', async () => {
    let locations = makeLocations({
      B1: { pallet_number: 'PLT-0021' },
    });

    let resolveLoad!: (res: Response) => void;
    let loadAttempt = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/auth/refresh/')) {
        return jsonResponse(200, { access: 'access-admin' });
      }
      if (url.endsWith('/api/auth/me/')) {
        return jsonResponse(200, { id: 1, username: 'demo_admin', role: 'admin' });
      }
      if (url.endsWith('/api/locations/')) {
        return jsonResponse(200, locations);
      }
      if (url.endsWith('/api/operations/load/')) {
        loadAttempt += 1;
        if (loadAttempt === 1) {
          return new Promise<Response>((resolve) => {
            resolveLoad = resolve;
          });
        }
        const body = JSON.parse(String(init?.body)) as {
          pallet_number: string;
          location: string;
        };
        locations = makeLocations({
          B1: { pallet_number: 'PLT-0021' },
          [body.location]: { pallet_number: body.pallet_number },
        });
        return jsonResponse(201, {
          id: 99,
          pallet_number: body.pallet_number,
          location: body.location,
        });
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderMapAs('admin');

    const loadButton = await screen.findByTestId('load-button');
    fireEvent.click(loadButton);

    const dialog = await screen.findByTestId('load-dialog');
    fireEvent.change(within(dialog).getByTestId('load-pallet-number'), {
      target: { value: '  PLT-0021  ' },
    });
    fireEvent.change(within(dialog).getByTestId('load-barcode'), {
      target: { value: '  BC-NEW-1  ' },
    });
    fireEvent.change(within(dialog).getByTestId('load-item-name'), {
      target: { value: '  Steel Bolts  ' },
    });
    fireEvent.change(within(dialog).getByTestId('load-quantity'), {
      target: { value: '25' },
    });
    fireEvent.change(within(dialog).getByTestId('load-location'), {
      target: { value: 'E1' },
    });

    const submitButton = within(dialog).getByTestId('load-submit');
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(submitButton).toBeDisabled();
    });

    resolveLoad(
      jsonResponse(409, {
        detail: 'Pallet PLT-0021 is already stored.',
        code: 'duplicate_pallet',
        field_errors: {
          pallet_number: ['Pallet number already exists in storage.'],
        },
      }),
    );

    expect(await within(dialog).findByTestId('load-error')).toHaveTextContent(
      'Pallet PLT-0021 is already stored.',
    );
    expect(
      within(dialog).getByText('Pallet number already exists in storage.'),
    ).toBeInTheDocument();
    expect(submitButton).not.toBeDisabled();

    fireEvent.change(within(dialog).getByTestId('load-pallet-number'), {
      target: { value: '  PLT-0099  ' },
    });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.queryByTestId('load-dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByTestId('map-notification')).toHaveTextContent(
      'Loaded pallet PLT-0099 to E1.',
    );
    await waitFor(() => {
      expect(screen.getByTestId('cell-E1')).toHaveTextContent('PLT-0099');
    });
  });

  it('unloads with confirmation and handles 409 location_empty by showing error and refreshing map', async () => {
    let locations = makeLocations({
      B1: { pallet_number: 'PLT-0021' },
      C1: { pallet_number: 'PLT-0017' },
    });
    let unloadMode: 'conflict' | 'success' = 'conflict';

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
      if (url.endsWith('/api/locations/')) {
        return jsonResponse(200, locations);
      }
      if (url.endsWith('/api/operations/unload/')) {
        if (unloadMode === 'conflict') {
          locations = makeLocations({
            C1: { pallet_number: 'PLT-0017' },
          });
          return jsonResponse(409, {
            detail: 'Location B1 is empty.',
            code: 'location_empty',
            field_errors: {},
          });
        }
        locations = makeLocations({});
        return jsonResponse(200, { status: 'unloaded' });
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderMapAs('technician');

    fireEvent.click(await screen.findByTestId('cell-B1'));
    const dialog = await screen.findByTestId('details-dialog');
    fireEvent.click(within(dialog).getByTestId('unload-button'));
    fireEvent.click(within(dialog).getByTestId('unload-confirm'));

    expect(await within(dialog).findByTestId('unload-error')).toHaveTextContent(
      'Location B1 is empty.',
    );
    await waitFor(() => {
      expect(screen.getByTestId('cell-B1')).toHaveTextContent('Free');
    });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close pallet details dialog' }));
    await waitFor(() => {
      expect(screen.queryByTestId('details-dialog')).not.toBeInTheDocument();
    });

    unloadMode = 'success';
    fireEvent.click(screen.getByTestId('cell-C1'));
    const c1Dialog = await screen.findByTestId('details-dialog');
    fireEvent.click(within(c1Dialog).getByTestId('unload-button'));
    fireEvent.click(within(c1Dialog).getByTestId('unload-confirm'));

    await waitFor(() => {
      expect(screen.queryByTestId('details-dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByTestId('map-notification')).toHaveTextContent(
      'Unloaded pallet from C1 via A1.',
    );
    await waitFor(() => {
      expect(screen.getByTestId('cell-C1')).toHaveTextContent('Free');
    });
  });

  it('keeps the last good map visible when a refresh fails and shows an error banner', async () => {
    const locations = makeLocations({
      B1: { pallet_number: 'PLT-0021' },
    });
    let failLocations = false;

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
      if (url.endsWith('/api/locations/')) {
        if (failLocations) {
          return Promise.reject(new TypeError('Failed to fetch'));
        }
        return jsonResponse(200, locations);
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    const { queryClient } = renderMapAs('auditor');
    expect(await screen.findByTestId('cell-B1')).toHaveTextContent('PLT-0021');

    failLocations = true;
    await queryClient.refetchQueries({ queryKey: ['locations'] });

    expect(await screen.findByTestId('map-error')).toHaveTextContent(
      'Unable to reach the server. Please check your connection.',
    );
    expect(screen.getByTestId('cell-B1')).toHaveTextContent('PLT-0021');
  });

  it('returns focus to the trigger control when dialogs close', async () => {
    const locations = makeLocations({
      B1: { pallet_number: 'PLT-0021' },
    });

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
      if (url.endsWith('/api/locations/')) {
        return jsonResponse(200, locations);
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    renderMapAs('technician');

    const loadButton = await screen.findByTestId('load-button');
    loadButton.focus();
    fireEvent.click(loadButton);

    const loadDialog = await screen.findByTestId('load-dialog');
    fireEvent.click(within(loadDialog).getByRole('button', { name: 'Close load pallet dialog' }));
    await waitFor(() => {
      expect(screen.queryByTestId('load-dialog')).not.toBeInTheDocument();
      expect(loadButton).toHaveFocus();
    });

    const cellB1 = screen.getByTestId('cell-B1');
    cellB1.focus();
    fireEvent.click(cellB1);

    const detailsDialog = await screen.findByTestId('details-dialog');
    fireEvent.click(within(detailsDialog).getByRole('button', { name: 'Close pallet details dialog' }));
    await waitFor(() => {
      expect(screen.queryByTestId('details-dialog')).not.toBeInTheDocument();
      expect(cellB1).toHaveFocus();
    });
  });

  it('keeps preselected destination labelled and blocks submit if another session occupies it before submit', async () => {
    let locations = makeLocations({});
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
      if (url.endsWith('/api/locations/')) {
        return jsonResponse(200, locations);
      }
      return jsonResponse(404, { detail: 'Not found', code: 'not_found', field_errors: {} });
    });

    const { queryClient } = renderMapAs('technician');

    const cellE1 = await screen.findByTestId('cell-E1');
    fireEvent.click(cellE1);

    const dialog = await screen.findByTestId('load-dialog');
    const select = within(dialog).getByTestId('load-location') as HTMLSelectElement;
    expect(select.value).toBe('E1');

    locations = makeLocations({ E1: { pallet_number: 'PLT-TAKEN' } });
    await queryClient.refetchQueries({ queryKey: ['locations'] });

    await waitFor(() => {
      expect(select.value).toBe('E1');
      expect(select.selectedOptions[0]?.textContent).toBe('E1 (no longer free)');
    });

    fireEvent.change(within(dialog).getByTestId('load-pallet-number'), {
      target: { value: 'PLT-MINE' },
    });
    fireEvent.change(within(dialog).getByTestId('load-barcode'), {
      target: { value: 'BC-MINE' },
    });
    fireEvent.change(within(dialog).getByTestId('load-item-name'), {
      target: { value: 'Bolts' },
    });
    fireEvent.change(within(dialog).getByTestId('load-quantity'), {
      target: { value: '5' },
    });
    fireEvent.click(within(dialog).getByTestId('load-submit'));

    expect(
      await within(dialog).findByText('Selected location is not currently free.'),
    ).toBeInTheDocument();
  });
});
