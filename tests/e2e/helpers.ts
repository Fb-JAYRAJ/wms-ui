import { expect, type APIRequestContext, type Page } from '@playwright/test';

export type E2ERole = 'admin' | 'auditor' | 'technician';

export interface RoleCredentials {
  username: string;
  password: string;
}

export interface ApiLocation {
  code: string;
  row: number;
  col: string;
  is_transfer_point: boolean;
  pallet: {
    id: number;
    pallet_number: string;
    barcode: string;
    item_name: string;
    quantity: number;
    location: string;
    loaded_at: string;
    loaded_by: { id: number; username: string } | string | null;
  } | null;
}

export interface ApiLoginResult {
  access: string;
  refresh: string;
  user: {
    id: number;
    username: string;
    role: E2ERole;
  };
}

const REQUIRED_ENV_VARS = [
  'EVAL_ADMIN_USERNAME',
  'EVAL_ADMIN_PASSWORD',
  'EVAL_AUDITOR_USERNAME',
  'EVAL_AUDITOR_PASSWORD',
  'EVAL_TECHNICIAN_USERNAME',
  'EVAL_TECHNICIAN_PASSWORD',
] as const;

export function getApiBaseUrl(): string {
  const raw = process.env.API_BASE_URL?.trim() || 'http://127.0.0.1:8000';
  return raw.replace(/\/+$/, '');
}

export function getCredentials(): Record<E2ERole, RoleCredentials> {
  const missing = REQUIRED_ENV_VARS.filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(
      `Missing required evaluation environment variable(s): ${missing.join(', ')}`,
    );
  }

  return {
    admin: {
      username: process.env.EVAL_ADMIN_USERNAME!.trim(),
      password: process.env.EVAL_ADMIN_PASSWORD!,
    },
    auditor: {
      username: process.env.EVAL_AUDITOR_USERNAME!.trim(),
      password: process.env.EVAL_AUDITOR_PASSWORD!,
    },
    technician: {
      username: process.env.EVAL_TECHNICIAN_USERNAME!.trim(),
      password: process.env.EVAL_TECHNICIAN_PASSWORD!,
    },
  };
}

export function uniqueToken(prefix: string): string {
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${prefix}-${stamp}-${rand}`;
}

export function buildTempPassword(): string {
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  return `E2eTemp!${stamp}-${rand}`;
}

export async function apiLogin(
  request: APIRequestContext,
  role: E2ERole,
): Promise<ApiLoginResult> {
  const creds = getCredentials()[role];
  return apiLoginWithCredentials(request, creds.username, creds.password);
}

export async function apiLoginWithCredentials(
  request: APIRequestContext,
  username: string,
  password: string,
): Promise<ApiLoginResult> {
  const res = await request.post(`${getApiBaseUrl()}/api/auth/login/`, {
    data: { username, password },
  });
  if (!res.ok()) {
    throw new Error(
      `API login failed for ${username} with status ${res.status()}`,
    );
  }
  return (await res.json()) as ApiLoginResult;
}

export async function apiGetLocations(
  request: APIRequestContext,
  accessToken: string,
): Promise<ApiLocation[]> {
  const res = await request.get(`${getApiBaseUrl()}/api/locations/`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  expect(res.ok()).toBeTruthy();
  return (await res.json()) as ApiLocation[];
}

export async function findFreeLocations(
  request: APIRequestContext,
  accessToken: string,
  count = 1,
): Promise<string[]> {
  const locations = await apiGetLocations(request, accessToken);
  const free = locations
    .filter((loc) => !loc.is_transfer_point && loc.code !== 'A1' && loc.pallet === null)
    .map((loc) => loc.code);

  if (free.length < count) {
    throw new Error(
      `Expected at least ${count} free storage location(s), found ${free.length}`,
    );
  }
  return free.slice(0, count);
}

export async function apiLoadPallet(
  request: APIRequestContext,
  accessToken: string,
  payload: {
    pallet_number: string;
    barcode: string;
    item_name: string;
    quantity: number;
    location: string;
  },
): Promise<void> {
  const res = await request.post(`${getApiBaseUrl()}/api/operations/load/`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: payload,
  });
  if (!res.ok()) {
    throw new Error(
      `API load failed for ${payload.location} with status ${res.status()}: ${await res.text()}`,
    );
  }
}

export async function apiUnloadLocation(
  request: APIRequestContext,
  accessToken: string,
  location: string,
): Promise<void> {
  const res = await request.post(`${getApiBaseUrl()}/api/operations/unload/`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: { location },
  });
  if (!res.ok() && res.status() !== 409) {
    throw new Error(
      `API cleanup unload failed for ${location} with status ${res.status()}: ${await res.text()}`,
    );
  }
}

export async function loginWithForm(
  page: Page,
  username: string,
  password: string,
  expectedRole?: E2ERole,
): Promise<void> {
  await page.goto('/login');
  await page.getByTestId('login-username').fill(username);
  await page.getByTestId('login-password').fill(password);
  await page.getByTestId('login-submit').click();

  await expect(page.getByTestId('header-username')).toHaveText(username);
  if (expectedRole) {
    await expect(page.getByTestId('header-role')).toHaveText(
      new RegExp(`^${expectedRole}$`, 'i'),
    );
  }
}

export async function loginAsRole(page: Page, role: E2ERole): Promise<void> {
  const creds = getCredentials()[role];
  await loginWithForm(page, creds.username, creds.password, role);
}
