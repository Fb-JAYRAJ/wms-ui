import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiClient,
  authApi,
  refreshAccessToken,
  setUnauthorizedHandler,
  shuttleApi,
} from '../client';
import { ApiError } from '../errors';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setAccessToken,
  setRefreshToken,
} from '../tokenStorage';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('tokenStorage', () => {
  beforeEach(() => {
    clearTokens();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearTokens();
  });

  it('keeps access token in memory and refresh token in sessionStorage', () => {
    setAccessToken('access-123');
    setRefreshToken('refresh-456');

    expect(getAccessToken()).toBe('access-123');
    expect(getRefreshToken()).toBe('refresh-456');
    expect(window.sessionStorage.getItem('wms_refresh_token')).toBe('refresh-456');
    expect(window.localStorage.length).toBe(0);
  });

  it('wraps sessionStorage access in try/catch without throwing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });

    expect(() => setRefreshToken('refresh-456')).not.toThrow();
    expect(getRefreshToken()).toBeNull();
    expect(() => clearTokens()).not.toThrow();
  });
});

describe('apiClient', () => {
  beforeEach(() => {
    clearTokens();
    window.sessionStorage.clear();
    setUnauthorizedHandler(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearTokens();
    setUnauthorizedHandler(null);
  });

  it('attaches bearer token and returns typed data on success', async () => {
    setAccessToken('valid-access');
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse(200, { id: 1, username: 'demo_admin', role: 'admin' }),
      );

    const user = await authApi.me();

    expect(user).toEqual({ id: 1, username: 'demo_admin', role: 'admin' });
    const [, init] = fetchSpy.mock.calls[0];
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      'Bearer valid-access',
    );
  });

  it('normalises contract errors into ApiError', async () => {
    setAccessToken('valid-access');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse(400, {
        detail: 'Invalid payload',
        code: 'validation_error',
        field_errors: { location: ['Invalid location code'] },
      }),
    );

    await expect(apiClient.post('/api/operations/load/', {})).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      detail: 'Invalid payload',
      code: 'validation_error',
      field_errors: { location: ['Invalid location code'] },
    });
  });

  it('refreshes once on 401 and retries the original request', async () => {
    setAccessToken('expired-access');
    setRefreshToken('valid-refresh');
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse(401, {
          detail: 'Token expired',
          code: 'token_not_valid',
          field_errors: {},
        }),
      )
      .mockResolvedValueOnce(jsonResponse(200, { access: 'fresh-access' }))
      .mockResolvedValueOnce(
        jsonResponse(200, { id: 2, username: 'demo_auditor', role: 'auditor' }),
      );

    const user = await authApi.me();

    expect(user.username).toBe('demo_auditor');
    expect(getAccessToken()).toBe('fresh-access');
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    const [, retryInit] = fetchSpy.mock.calls[2];
    expect((retryInit?.headers as Record<string, string>).Authorization).toBe(
      'Bearer fresh-access',
    );
  });

  it('deduplicates concurrent 401 refreshes into a single refresh request', async () => {
    setAccessToken('expired-access');
    setRefreshToken('valid-refresh');

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.endsWith('/api/auth/refresh/')) {
          return jsonResponse(200, { access: 'fresh-shared-access' });
        }
        const authHeader = (init?.headers as Record<string, string>)?.Authorization;
        if (authHeader === 'Bearer fresh-shared-access') {
          return jsonResponse(200, { ok: url });
        }
        return jsonResponse(401, {
          detail: 'Expired',
          code: 'token_not_valid',
          field_errors: {},
        });
      });

    const [a, b] = await Promise.all([
      apiClient.get<{ ok: string }>('/api/shuttle/'),
      apiClient.get<{ ok: string }>('/api/locations/'),
    ]);

    expect(a.ok).toContain('/api/shuttle/');
    expect(b.ok).toContain('/api/locations/');
    const refreshCalls = fetchSpy.mock.calls.filter(([url]) =>
      String(url).endsWith('/api/auth/refresh/'),
    );
    expect(refreshCalls).toHaveLength(1);
  });

  it('logs user out and clears tokens when refresh fails', async () => {
    setAccessToken('expired-access');
    setRefreshToken('bad-refresh');
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse(401, {
          detail: 'Token expired',
          code: 'token_not_valid',
          field_errors: {},
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(401, {
          detail: 'Token is invalid or expired',
          code: 'token_not_valid',
          field_errors: {},
        }),
      );

    await expect(authApi.me()).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  it('does not trigger refresh or logout on login 401', async () => {
    setRefreshToken('existing-refresh');
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse(401, {
        detail: 'No active account found with the given credentials',
        code: 'no_active_account',
        field_errors: {},
      }),
    );

    await expect(
      authApi.login({ username: 'wrong', password: 'wrong' }),
    ).rejects.toMatchObject({
      status: 401,
      code: 'no_active_account',
      detail: 'No active account found with the given credentials',
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('rethrows AbortError directly when a request is cancelled via AbortSignal', async () => {
    setAccessToken('valid-access');
    const controller = new AbortController();
    const abortError = new DOMException('Aborted', 'AbortError');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      controller.abort();
      throw abortError;
    });

    await expect(locationsPromise()).rejects.toThrow(abortError);

    function locationsPromise() {
      return apiClient.get('/api/locations/', { signal: controller.signal });
    }
  });

  it('logs out if refresh endpoint returns an empty access token', async () => {
    setRefreshToken('valid-refresh');
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse(200, {}));

    await expect(refreshAccessToken()).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(getRefreshToken()).toBeNull();
  });

  it('returns null from shuttleApi.getStatus on 404 not_found and throws on other errors', async () => {
    setAccessToken('valid-access');
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse(404, {
          detail: 'No shuttle record found.',
          code: 'not_found',
          field_errors: {},
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(500, {
          detail: 'Server failure',
          code: 'server_error',
          field_errors: {},
        }),
      );

    await expect(shuttleApi.getStatus()).resolves.toBeNull();
    await expect(shuttleApi.getStatus()).rejects.toMatchObject({
      status: 500,
      code: 'server_error',
    });
  });
});
